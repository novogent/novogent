import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { budgetRule, COMPANY_BUDGET } from "@novogent/db/schema/budget";
import { memoryModel as memoryModelTable } from "@novogent/db/schema/memory";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesApiError, type HermesApiRequest } from "@novogent/hermes";
import { HONCHO_DIMENSIONS } from "@novogent/installer/honcho";

import { recordPause } from "../company/pause";
import {
  ensureModelRow,
  handleMemoryModelCall,
  MEMORY_CHAT_ROUTE,
  MEMORY_EMBEDDINGS_ROUTE,
  memoryUsageOver,
  tryEmbeddingModel,
} from "./model";

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

/** The plugin's chat route as the API host answers it, keeping each call. */
function fakeHermes() {
  const calls: { path: string; body: unknown }[] = [];
  const api = {
    async request<T>(_method: string, path: string, request: HermesApiRequest<T>): Promise<T> {
      calls.push({ path, body: request.body });
      return request.schema.parse({
        completion: {
          id: "chatcmpl-1",
          object: "chat.completion",
          created: 1,
          model: "gpt-test",
          choices: [
            {
              index: 0,
              finish_reason: "stop",
              message: { role: "assistant", content: '{"facts":[]}' },
            },
          ],
          usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 },
        },
        usage: {
          input_tokens: 120,
          output_tokens: 30,
          cache_read_tokens: 0,
          reasoning_tokens: 0,
          cost_usd: 0.002,
        },
      });
    },
  };
  return { calls, hermes: async () => ({ api }) };
}

const call = (key: string | null, headers: Record<string, string> = {}) =>
  new Request(`http://127.0.0.1:5731${MEMORY_CHAT_ROUTE}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(key ? { authorization: `Bearer ${key}` } : {}),
      ...headers,
    },
    body: JSON.stringify({
      model: "gpt-5.4-mini",
      messages: [{ role: "user", content: "What did they say?" }],
      stream: true,
      stream_options: { include_usage: true },
    }),
  });

test("Honcho's chat call runs on the picked model, comes back as the stream it asked for and is counted", async () => {
  const row = await ensureModelRow(store.db);
  await store.db
    .update(memoryModelTable)
    .set({ chatService: "openai-codex", chatModel: "gpt-test" });
  const fake = fakeHermes();

  const answer = await handleMemoryModelCall(call(row.key), {
    kind: "chat",
    remote: "127.0.0.1",
    db: store.db,
    hermes: fake.hermes,
  });

  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get("content-type"), "text/event-stream");
  const text = await answer.text();
  assert.match(text, /"content":"\{\\"facts\\":\[\]\}"/);
  assert.match(text, /"usage":\{"prompt_tokens":120/);
  assert.ok(text.endsWith("data: [DONE]\n\n"));
  const sent = fake.calls[0]?.body as { provider: string; model: string; request: object };
  assert.equal(sent.provider, "openai-codex");
  assert.equal(sent.model, "gpt-test");
  assert.ok(!("stream" in sent.request));
  const [used] = await memoryUsageOver(store.db, 7);
  assert.equal(used?.line.calls, 1);
  assert.equal(used?.line.tokens.input, 120);
  assert.equal(used?.line.cost, 0.002);
});

test("a call without the key, one relayed by a proxy and one with no model picked are refused", async () => {
  const row = await ensureModelRow(store.db);
  const fake = fakeHermes();
  const options = { kind: "chat" as const, remote: "127.0.0.1", db: store.db, hermes: fake.hermes };

  assert.equal((await handleMemoryModelCall(call("not-the-key"), options)).status, 401);
  assert.equal(
    (await handleMemoryModelCall(call(row.key, { "cf-connecting-ip": "203.0.113.9" }), options))
      .status,
    403,
  );
  assert.equal(
    (await handleMemoryModelCall(call(row.key), { ...options, remote: "192.168.1.20" })).status,
    403,
  );
  assert.equal((await handleMemoryModelCall(call(row.key), options)).status, 503);
  assert.equal(fake.calls.length, 0);
});

test("memory checks the company pause and company limit before making a model call", async () => {
  const { db } = store;
  const row = await ensureModelRow(db);
  await db.update(memoryModelTable).set({ chatService: "custom", chatModel: "gpt-test" });
  const fake = fakeHermes();
  const ask = () =>
    handleMemoryModelCall(call(row.key), {
      kind: "chat",
      remote: "127.0.0.1",
      db,
      hermes: fake.hermes,
    });
  const system = { kind: "system", id: null } as const;
  await recordPause(db, system, true, Date.now());
  assert.equal((await ask()).status, 503);
  assert.equal(fake.calls.length, 0);
  await recordPause(db, system, false, Date.now());
  await db.insert(budgetRule).values({ id: COMPANY_BUDGET, limitCents: 1, warnPercent: 80 });
  for (let i = 0; i < 3; i++) assert.equal((await ask()).status, 200);
  assert.equal((await ask()).status, 429);
  assert.equal(fake.calls.length, 3);
});

test("a search model is kept only when it answers at Honcho's vector size", async () => {
  const route = { service: "openrouter", model: "qwen/qwen3-embedding-8b" };
  const answering = (size: number | null) => ({
    async request<T>(_method: string, _path: string, request: HermesApiRequest<T>): Promise<T> {
      if (size === null) throw new HermesApiError("refused", 502);
      assert.deepEqual(request.body, {
        provider: route.service,
        model: route.model,
        input: "Novogent memory",
        dimensions: HONCHO_DIMENSIONS,
        encoding_format: "float",
      });
      return request.schema.parse({
        embeddings: { data: [{ index: 0, embedding: Array.from({ length: size }, () => 0.1) }] },
        usage: {
          input_tokens: 2,
          output_tokens: 0,
          cache_read_tokens: 0,
          reasoning_tokens: 0,
          cost_usd: 0,
        },
      });
    },
  });

  assert.equal(await tryEmbeddingModel(store.db, answering(HONCHO_DIMENSIONS), route), "works");
  assert.equal(await tryEmbeddingModel(store.db, answering(768), route), "wrongSize");
  assert.equal(await tryEmbeddingModel(store.db, answering(null), route), "refused");
  const [used] = await memoryUsageOver(store.db, 7);
  assert.equal(used?.line.calls, 2, "the two answered trials show as Memory on Usage");
});

test("repeated embeddings share a call and its usage only within one workspace", async (t) => {
  const sibling = createTestDatabase();
  t.after(() => sibling.close());
  const configure = async ({ db }: TestDatabase, port: number) => {
    const { key } = await ensureModelRow(db);
    await db
      .update(memoryModelTable)
      .set({ embeddingService: "openrouter", embeddingModel: "qwen/qwen3-embedding-8b" });
    return { db, key, port };
  };
  const first = await configure(store, 5731);
  const second = await configure(sibling, 5741);
  const calls: unknown[] = [];
  const api = {
    async request<T>(_method: string, _path: string, request: HermesApiRequest<T>): Promise<T> {
      calls.push(request.body);
      return request.schema.parse({
        embeddings: { data: [{ index: 0, embedding: [0.1, 0.2] }] },
        usage: {
          input_tokens: 9,
          output_tokens: 0,
          cache_read_tokens: 0,
          reasoning_tokens: 0,
          cost_usd: 0.0001,
        },
      });
    },
  };
  const embed = (input: string, { db, key, port } = first) =>
    handleMemoryModelCall(
      new Request(`http://127.0.0.1:${port}${MEMORY_EMBEDDINGS_ROUTE}`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: "x", input, dimensions: 2 }),
      }),
      { kind: "embedding", remote: "127.0.0.1", db, hermes: async () => ({ api }) },
    );

  // A recall reads several memories at once, and Honcho embeds the message for each.
  const answers = await Promise.all([embed("who ships on Fridays"), embed("who ships on Fridays")]);
  const again = await embed("who ships on Fridays");
  const other = await embed("something else");

  assert.deepEqual(
    answers.map((answer) => answer.status),
    [200, 200],
  );
  assert.equal(calls.length, 2, "one call for the repeated text, one for the other");
  const repeated = (await again.json()) as { data: { embedding: number[] }[]; usage: object };
  assert.deepEqual(repeated.data[0]?.embedding, [0.1, 0.2]);
  assert.deepEqual(repeated.usage, { prompt_tokens: 0, total_tokens: 0 });
  assert.equal(other.status, 200);
  const separate = await embed("who ships on Fridays", second);
  assert.equal(separate.status, 200);
  assert.equal(calls.length, 3);
  assert.partialDeepStrictEqual(await separate.json(), { usage: { prompt_tokens: 9 } });
  const [siblingUsage] = await memoryUsageOver(sibling.db, 7);
  assert.equal(siblingUsage?.line.calls, 1);
  const [used] = await memoryUsageOver(store.db, 7);
  assert.equal(used?.line.calls, 2);
});

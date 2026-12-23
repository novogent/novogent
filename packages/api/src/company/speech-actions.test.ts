import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";

import { HermesApiError, type HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { voiceRouter } from "../routers/voice";
import { BindingError } from "./bindings";
import { enrollmentFixture } from "./enrollment.fixtures";
import { executeSpeech, speechAction, speechResult, type SpeechAction } from "./speech-actions";

function voiceOn(hub: HermesHub) {
  const state = { valid: true, checks: 0, writes: 0, reloads: 0, fail: false };
  hub.bot("default").call = async (method, _params, schema) => {
    assert.equal(method, "reload.env");
    state.reloads++;
    return schema.parse({});
  };
  hub.api.request = async (method, path, input) => {
    if (path === "/api/providers/validate") {
      state.checks++;
      return input.schema.parse({ ok: state.valid, reachable: true });
    }
    assert.equal(input.profile, "default");
    if (method === "PUT") {
      state.writes++;
      if (state.fail) throw new Error("Unreachable");
      return input.schema.parse({ ok: true });
    }
    if (path.endsWith("/config")) return input.schema.parse({ providers: [] });
    return input.schema.parse({});
  };
  return state;
}

test("the selected profile's command providers report readiness without returning commands", async (t) => {
  const { second } = await enrollmentFixture(t);
  const marker = randomUUID();
  const registry = {
    provider: "custom",
    providers: { custom: { type: "command", command: marker } },
  };
  second.api.request = async (_method, path, input) => {
    if (path === "/api/config")
      return input.schema.parse({
        stt: { ...registry, enabled: input.profile === "ada" },
        tts: registry,
      });
    if (path.endsWith("/config")) return input.schema.parse({ providers: [] });
    return input.schema.parse({});
  };
  for (const profile of ["ada", "bora"]) {
    const reply = await executeSpeech(second, profile, { op: "status" });
    assert.ok(reply.op === "status");
    assert.equal(reply.status.hears, profile === "ada");
    assert.equal(reply.status.speaks, true);
    assert.ok(!JSON.stringify(reply).includes(marker));
  }
});

test("a voice key stays on the selected namesake unless the owner includes every Bot", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const local = voiceOn(await installations.resolve());
  const remote = voiceOn(second);
  const link = connect();
  await installations.attachRemote(link);
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  const context = {
    db,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
    session: owner,
  };
  const input = { botId: b.id, choice: "openai", key: randomUUID() } as const;
  assert.deepEqual(await call(voiceRouter.choose, input, { context }), { ok: true });
  assert.deepEqual([remote.checks, remote.writes, remote.reloads], [1, 3, 1]);
  assert.deepEqual([local.checks, local.writes, local.reloads], [0, 0, 0]);

  const all = { ...input, everyBot: true };
  local.valid = false;
  await assert.rejects(
    call(voiceRouter.choose, all, { context }),
    (error: unknown) => error instanceof ORPCError && error.code === "KEY_REJECTED",
  );
  assert.deepEqual([remote.writes, local.writes], [3, 0]);
  local.valid = true;
  local.fail = true;
  assert.deepEqual(await call(voiceRouter.choose, all, { context }), { ok: false });
  assert.deepEqual([remote.writes, local.writes], [6, 1]);
  assert.deepEqual([remote.reloads, local.reloads], [2, 1]);
  link.close();
  await assert.rejects(call(voiceRouter.choose, { ...all, botId: a.id }, { context }));
  assert.equal(local.writes, 1);
});

test("only the signed-in session can release its own vendor call, once, on its original Bot", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  await installations.attachRemote(connect());
  const [a, b] = await roster();
  assert.ok(a && b);
  const vendor = randomUUID();
  let releases = 0;
  let grants = 0;
  second.api.request = async (_method, path, input) => {
    assert.equal(input.profile, "default");
    if (path.endsWith("/session")) {
      grants++;
      return input.schema.parse({ engine: "gpt-live", release_id: vendor });
    }
    assert.ok(path.endsWith("/release"));
    assert.deepEqual(input.body, { engine: "gpt-live", release_id: vendor });
    releases++;
    return input.schema.parse({});
  };
  const context = {
    db,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
    session: owner,
  };
  const bot = {
    context: { ...context, session: null, bot: { profile: a.id, person: owner.user } },
  };
  const request = { botId: b.id, engine: "gpt-live", sdp: "offer" } as const;
  await assert.rejects(call(voiceRouter.live.grant, request, bot));
  assert.equal(grants, 0);
  const grant = await call(voiceRouter.live.grant, request, { context });
  assert.ok(grant.release_id && grant.release_id !== vendor);
  const release = { botId: b.id, engine: request.engine, releaseId: grant.release_id };
  const other = { ...owner, session: { ...owner.session, id: randomUUID() } };
  await assert.rejects(call(voiceRouter.live.release, release, bot));
  assert.deepEqual(
    await call(voiceRouter.live.release, release, { context: { ...context, session: other } }),
    { ok: false },
  );
  for (const mismatch of [
    { botId: a.id },
    { engine: "gemini-live" },
    { releaseId: vendor },
  ] as const)
    assert.deepEqual(
      await call(voiceRouter.live.release, { ...release, ...mismatch }, { context }),
      { ok: false },
    );
  assert.equal(releases, 0);
  assert.deepEqual(await call(voiceRouter.live.release, release, { context }), { ok: true });
  assert.deepEqual(await call(voiceRouter.live.release, release, { context }), { ok: false });
  assert.equal(releases, 1);
});

test("a lost peer closes late grants and a new connection cannot reuse a handle", async (t) => {
  const { second } = await enrollmentFixture(t);
  const lifetime = new AbortController();
  const replacement = new AbortController();
  const action = {
    op: "grant",
    owner: randomBytes(32).toString("hex"),
    engine: "gpt-live",
    body: { sdp: "offer" },
  } as const;
  let late = false;
  let closed = 0;
  second.api.request = async (_method, path, input) => {
    if (path.endsWith("/session")) {
      if (late) replacement.abort();
      return input.schema.parse({ engine: "gpt-live", release_id: randomUUID() });
    }
    assert.ok(path.endsWith("/release"));
    closed++;
    return input.schema.parse({});
  };
  const result = await executeSpeech(second, "ada", action, lifetime.signal);
  assert.ok(result.op === "grant" && result.result.ok && result.result.grant.release_id);
  const release = {
    op: "release",
    engine: action.engine,
    owner: action.owner,
    releaseId: result.result.grant.release_id,
  } as const;
  assert.deepEqual(await executeSpeech(second, "ada", release, replacement.signal), {
    op: "release",
    ok: false,
  });
  assert.deepEqual(await executeSpeech(second, "bora", release, lifetime.signal), {
    op: "release",
    ok: false,
  });
  assert.equal(closed, 0);
  lifetime.abort();
  assert.equal(closed, 1);
  late = true;
  await assert.rejects(executeSpeech(second, "ada", action, replacement.signal), BindingError);
  assert.equal(closed, 2);
});

test("recordings are scoped and malformed audio and vendor exceptions stay out of responses", async (t) => {
  const { second } = await enrollmentFixture(t);
  const marker = randomUUID();
  const data = Buffer.from(marker).toString("base64");
  const action = {
    op: "transcribe",
    mime: "audio/webm",
    data,
    language: "tr",
    words: [],
  } satisfies SpeechAction;
  assert.equal(speechAction.safeParse({ ...action, mime: "text/plain" }).success, false);
  assert.equal(speechAction.safeParse({ ...action, data: "****" }).success, false);
  assert.equal(speechAction.safeParse({ ...action, profile: "bora" }).success, false);
  second.api.request = async (_method, path, input) => {
    assert.equal(input.profile, "ada");
    assert.ok(path.endsWith("/audio/transcribe"));
    assert.deepEqual(input.body, {
      data_url: "data:audio/webm;base64," + data,
      mime_type: action.mime,
      language: "tr",
      prompt: null,
    });
    return input.schema.parse({ transcript: "Words", data });
  };
  const result = await executeSpeech(second, "ada", action);
  assert.deepEqual(speechResult.parse(result), {
    op: "transcribe",
    result: { ok: true, text: "Words" },
  });
  assert.equal(speechResult.safeParse({ ...result, data }).success, false);
  second.api.request = async () => {
    throw new HermesApiError(marker, 413);
  };
  assert.deepEqual(await executeSpeech(second, "ada", action), {
    op: "transcribe",
    result: { ok: false, reason: "RECORDING_TOO_LARGE" },
  });
  second.api.request = async () => {
    throw new Error(marker);
  };
  await assert.rejects(
    executeSpeech(second, "ada", { op: "checkKey", key: marker }),
    (error: unknown) =>
      error instanceof BindingError && !error.message.includes(marker) && !error.cause,
  );
});

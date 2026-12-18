import assert from "node:assert/strict";
import { test } from "node:test";

import { callModel, defaultModel, endpoint, maxTokens } from "../src/model-call.mjs";

const reply =
  (payload, ok = true) =>
  async () => ({
    ok,
    status: ok ? 200 : 529,
    text: async () => "overloaded",
    json: async () => payload,
  });

test("sends one user prompt under the system prompt and returns the text blocks", async () => {
  let request;
  const text = await callModel({
    model: defaultModel,
    system: "system text",
    prompt: "case prompt",
    apiKey: "test-key",
    fetchImpl: async (url, init) => {
      request = { url, ...init, body: JSON.parse(init.body) };
      return {
        ok: true,
        json: async () => ({
          stop_reason: "end_turn",
          content: [
            { type: "thinking", thinking: "" },
            { type: "text", text: ' {"select": [] } ' },
          ],
        }),
      };
    },
  });
  assert.equal(text, '{"select": [] }');
  assert.equal(request.url, endpoint);
  assert.equal(request.headers["x-api-key"], "test-key");
  assert.deepEqual(request.body, {
    model: "claude-sonnet-5-5",
    max_tokens: maxTokens,
    system: "system text",
    messages: [{ role: "user", content: "case prompt" }],
  });
});

test("turns a refusal, a truncated answer and an HTTP error into errors", async () => {
  const call = (fetchImpl) =>
    callModel({ model: defaultModel, system: "s", prompt: "p", apiKey: "k", fetchImpl });
  await assert.rejects(
    call(reply({ stop_reason: "refusal", stop_details: { category: "cyber" }, content: [] })),
    /refused the case \(cyber\)/,
  );
  await assert.rejects(call(reply({ stop_reason: "max_tokens", content: [] })), /hit max_tokens/);
  await assert.rejects(call(reply({}, false)), /Messages API 529: overloaded/);
});

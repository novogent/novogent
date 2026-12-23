import assert from "node:assert/strict";
import { test } from "node:test";

import { turnFailure } from "./turn-failure";

test("a failed turn's cause is read from Hermes's descriptor, and its end of a limit in milliseconds", () => {
  assert.deepEqual(
    turnFailure({
      layer: "provider",
      code: "rate_limit",
      retryable: true,
      provider: "openai-codex",
      provider_label: "OpenAI Codex",
      resets_at: 1_800_000_000.5,
    }),
    {
      layer: "provider",
      code: "rate_limit",
      service: "OpenAI Codex",
      resetsAt: 1_800_000_000_500,
    },
  );
  assert.equal(
    turnFailure({ layer: "auth", code: "auth", retryable: false, auth_kind: "api_key" })?.signsIn,
    false,
  );
});

test("a turn without the descriptor, or with one of another shape, names no cause", () => {
  assert.equal(turnFailure(undefined), null);
  assert.equal(turnFailure({ message: "invalid api key" }), null);
});

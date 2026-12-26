import assert from "node:assert/strict";
import { test } from "node:test";

import { failureFix } from "./turn-failure.ts";

test("a failed reply's cause names what helps, and a rejected key is not a sign-in", () => {
  const fix = (code: string, signsIn?: boolean) => failureFix({ layer: "provider", code, signsIn });
  assert.equal(fix("auth", true), "signIn");
  assert.equal(fix("auth_permanent", false), "changeKey");
  assert.equal(fix("rate_limit"), "limit");
  // A plan's window is used up, which Hermes files under billing though no credit is missing.
  assert.equal(fix("usage_window"), "limit");
  assert.equal(fix("model_not_found"), "model");
  assert.equal(fix("context_overflow"), "summarize");
});

test("an unknown cause, or none, offers nothing beyond sending again", () => {
  assert.equal(failureFix(undefined), null);
  assert.equal(failureFix({ layer: "provider", code: "a_later_cause" }), null);
  assert.equal(failureFix({ layer: "provider", code: "constructor" }), null);
});

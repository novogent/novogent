import assert from "node:assert/strict";
import { test } from "node:test";

import type { ConnectionOperation, ConnectionTarget } from "@novogent/api/schemas/connections";

import { isConnecting, isOperationDone, newerOperation, rowNeed } from "./connection.ts";

const target = (overrides: Partial<ConnectionTarget>): ConnectionTarget => ({
  name: "notion",
  kind: "connection",
  action: "sign-in",
  state: "waiting",
  resolved: false,
  signInUrl: null,
  fields: [],
  title: "Notion",
  description: "",
  ...overrides,
});
const operation = (targets: ConnectionTarget[], seq = 1): ConnectionOperation => ({
  id: "op",
  seq,
  deadlineAt: 0,
  settled: false,
  targets,
  suggested: [],
});

test("a connection's in-chat sign-in goes to the Connections page unless the page runs on the server itself", () => {
  const signIn = target({ state: "started", signInUrl: "http://example.com/authorize" });
  assert.equal(rowNeed(signIn, false), "connections-page");
  assert.equal(rowNeed(signIn, true), "sign-in");
});

test("a partner service opens its own sign-in, and an install that asks for values asks for them", () => {
  assert.equal(
    rowNeed(target({ kind: "partner", action: "connect", signInUrl: "https://x.example" }), false),
    "sign-in",
  );
  assert.equal(
    rowNeed(
      target({
        action: "add",
        fields: [{ key: "API_KEY", prompt: "Key", required: true, secret: true }],
      }),
      false,
    ),
    "values",
  );
  assert.equal(rowNeed(target({ action: "turn-on" }), false), "approve");
});

test("settled rows say how they ended", () => {
  assert.equal(rowNeed(target({ state: "connected" }), false), "done");
  assert.equal(rowNeed(target({ state: "skipped" }), false), "skipped");
  assert.equal(rowNeed(target({ state: "expired" }), false), "failed");
  assert.equal(
    isOperationDone(operation([target({ state: "connected" }), target({ state: "skipped" })])),
    true,
  );
  assert.equal(isOperationDone(operation([target({ state: "waiting" })])), false);
  for (const state of ["failed", "expired"] as const) {
    const ended = target({ state });
    assert.equal(isOperationDone(operation([ended])), false, "the Bot still waits for the row");
    assert.equal(isOperationDone(operation([{ ...ended, resolved: true }])), true);
    assert.equal(isOperationDone({ ...operation([ended]), settled: true }), true);
  }
});

test("a row the person answered is connecting until it ends, so the card is not finished under it", () => {
  const fields = [{ key: "API_KEY", prompt: "Key", required: true, secret: true }];
  const answered = target({ action: "add", fields, state: "started" });
  assert.equal(isConnecting(operation([answered, target({ action: "add", fields })])), true);
  assert.equal(isConnecting(operation([{ ...answered, state: "connected" }])), false);
  assert.equal(isConnecting(operation([{ ...answered, state: "failed" }])), false);
  assert.equal(isConnecting(operation([target({ action: "add", fields })])), false, "unanswered");
  assert.equal(isConnecting({ ...operation([answered]), settled: true }), false);
  const signingIn = target({ state: "started", signInUrl: "http://example.com/authorize" });
  assert.equal(isConnecting(operation([signingIn])), false, "a sign-in waits on the person");
});

test("an older frame never moves the card back", () => {
  const newer = operation([target({ state: "connected" })], 5);
  const older = operation([target({ state: "waiting" })], 3);
  assert.equal(newerOperation(newer, older), newer);
  assert.equal(newerOperation(older, newer), newer);
});

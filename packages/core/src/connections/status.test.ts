import assert from "node:assert/strict";
import { test } from "node:test";

import {
  connectionRowStatus,
  connectionsTileNote,
  isSecureReturn,
  passwordsTileNote,
  signInFailureKey,
} from "./status.ts";

test("the Connections tile says connecting before a count, and off when nothing is on", () => {
  assert.deepEqual(connectionsTileNote({ available: true, on: 3, connecting: 1 }), {
    key: "connections.tile.connecting",
  });
  assert.deepEqual(connectionsTileNote({ available: true, on: 3, connecting: 0 }), {
    key: "connections.tile.on",
    count: 3,
  });
  assert.deepEqual(connectionsTileNote({ available: true, on: 0, connecting: 0 }), {
    key: "connections.tile.off",
  });
  assert.deepEqual(connectionsTileNote({ available: false }), {
    key: "connections.tile.unavailable",
  });
});

test("the Passwords tile counts saved items", () => {
  assert.deepEqual(passwordsTileNote({ available: true, saved: 2 }), {
    key: "passwords.tile.saved",
    count: 2,
  });
  assert.deepEqual(passwordsTileNote({ available: true, saved: 0 }), {
    key: "passwords.tile.none",
  });
});

test("a row shows the most pressing state: signing in, then a failed check, then on or off", () => {
  const on = { enabled: true, managed: false };
  assert.equal(connectionRowStatus(on, "down", true), "signing-in");
  assert.equal(connectionRowStatus(on, "signin", false), "signin");
  assert.equal(connectionRowStatus(on, "checking", false), "checking");
  assert.equal(connectionRowStatus(on, "ok", false), "ok");
  assert.equal(connectionRowStatus({ enabled: false, managed: false }, "down", false), "off");
  assert.equal(connectionRowStatus({ enabled: true, managed: true }, undefined, false), "managed");
  // What Hermes met the last time stands until a check says otherwise.
  assert.equal(connectionRowStatus({ ...on, out: "signin" }, undefined, false), "signin");
  assert.equal(connectionRowStatus({ ...on, out: "signin" }, "ok", false), "ok");
});

test("an address refusal tells a page on plain http to use https, and others that the service refused", () => {
  assert.equal(signInFailureKey("insecure_return", false), "connections.failure.insecure");
  assert.equal(signInFailureKey("insecure_return", true), "connections.failure.returnRefused");
  assert.equal(signInFailureKey("expired", true), "connections.failure.expired");
});

test("https and this computer count as secure return addresses; a LAN address does not", () => {
  assert.equal(isSecureReturn({ protocol: "https:", hostname: "novogent.example" }), true);
  assert.equal(isSecureReturn({ protocol: "http:", hostname: "localhost" }), true);
  assert.equal(isSecureReturn({ protocol: "http:", hostname: "127.0.0.1" }), true);
  assert.equal(isSecureReturn({ protocol: "http:", hostname: "192.168.1.20" }), false);
});

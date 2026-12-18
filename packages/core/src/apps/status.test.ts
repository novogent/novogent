import assert from "node:assert/strict";
import { test } from "node:test";

import {
  appRowStatus,
  appsTileNote,
  isSecureReturn,
  passwordsTileNote,
  signInFailureKey,
} from "./status.ts";

test("the Apps tile says connecting before a count, and off when nothing is on", () => {
  assert.deepEqual(appsTileNote({ available: true, on: 3, connecting: 1 }), {
    key: "apps.tile.connecting",
  });
  assert.deepEqual(appsTileNote({ available: true, on: 3, connecting: 0 }), {
    key: "apps.tile.on",
    count: 3,
  });
  assert.deepEqual(appsTileNote({ available: true, on: 0, connecting: 0 }), {
    key: "apps.tile.off",
  });
  assert.deepEqual(appsTileNote({ available: false }), { key: "apps.tile.unavailable" });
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
  assert.equal(appRowStatus(on, "down", true), "signing-in");
  assert.equal(appRowStatus(on, "signin", false), "signin");
  assert.equal(appRowStatus(on, "checking", false), "checking");
  assert.equal(appRowStatus(on, "ok", false), "ok");
  assert.equal(appRowStatus({ enabled: false, managed: false }, "down", false), "off");
  assert.equal(appRowStatus({ enabled: true, managed: true }, undefined, false), "managed");
});

test("an address refusal tells a page on plain http to use https, and others that the app refused", () => {
  assert.equal(signInFailureKey("insecure_return", false), "apps.failure.insecure");
  assert.equal(signInFailureKey("insecure_return", true), "apps.failure.returnRefused");
  assert.equal(signInFailureKey("expired", true), "apps.failure.expired");
});

test("https and this computer count as secure return addresses; a LAN address does not", () => {
  assert.equal(isSecureReturn({ protocol: "https:", hostname: "novogent.example" }), true);
  assert.equal(isSecureReturn({ protocol: "http:", hostname: "localhost" }), true);
  assert.equal(isSecureReturn({ protocol: "http:", hostname: "127.0.0.1" }), true);
  assert.equal(isSecureReturn({ protocol: "http:", hostname: "192.168.1.20" }), false);
});

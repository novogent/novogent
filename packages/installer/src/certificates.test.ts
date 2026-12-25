import assert from "node:assert/strict";
import { test } from "node:test";

import { trustSystemCertificates, type CertificateStore } from "./certificates.ts";

function fakeStore(system: () => string[]) {
  const set: unknown[] = [];
  const store: CertificateStore = {
    getCACertificates: (type) => (type === "system" ? system() : ["node", "both"]),
    setDefaultCACertificates: (certificates) => void set.push(certificates),
  };
  return { store, set };
}

test("the system's certificates join Node's own, for this process and its Node children", () => {
  const { store, set } = fakeStore(() => ["both", "office"]);
  const env: NodeJS.ProcessEnv = {};
  trustSystemCertificates(env, store, assert.fail);
  assert.deepEqual(set, [["node", "both", "office"]]);
  assert.equal(env.NODE_USE_SYSTEM_CA, "1");
});

test("a list that cannot be read changes nothing and is logged in one line", () => {
  const { store, set } = fakeStore(() => {
    throw new Error("no store");
  });
  const env: NodeJS.ProcessEnv = {};
  const lines: string[] = [];
  trustSystemCertificates(env, store, (line) => lines.push(line));
  assert.deepEqual(set, []);
  assert.deepEqual(env, {});
  assert.equal(lines.length, 1);
});

test("a switch set to 0 by hand wins", () => {
  const { store, set } = fakeStore(() => ["office"]);
  const env: NodeJS.ProcessEnv = { NODE_USE_SYSTEM_CA: "0" };
  trustSystemCertificates(env, store, assert.fail);
  assert.deepEqual(set, []);
  assert.equal(env.NODE_USE_SYSTEM_CA, "0");
});

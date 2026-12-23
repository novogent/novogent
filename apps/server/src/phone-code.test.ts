import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";

import { Hono } from "hono";

import { servePhoneCode } from "./phone-code";

const asks = (system: string, native: string) => ({
  headers: {
    "expo-platform": system,
    "expo-runtime-version": native,
    "expo-protocol-version": "1",
  },
});

test("an app gets the signed code of its system and native version, byte for byte", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "novogent-phone-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const name = "ab".repeat(32);
  mkdirSync(join(root, "2"));
  mkdirSync(join(root, "assets"));
  writeFileSync(join(root, "2", "ios.json"), '{"id":"one"}');
  writeFileSync(join(root, "2", "ios.sig"), 'sig="c2ln", keyid="novogent"');
  writeFileSync(join(root, "assets", name), gzipSync("code"));
  const app = new Hono();
  servePhoneCode(app, root);

  const code = await app.request("/phone/code", asks("ios", "2"));
  assert.equal(code.status, 200);
  assert.equal(code.headers.get("expo-protocol-version"), "1");
  assert.equal(code.headers.get("expo-signature"), 'sig="c2ln", keyid="novogent"');
  assert.match(code.headers.get("content-type") ?? "", /^application\/expo\+json/);
  assert.equal(await code.text(), '{"id":"one"}');

  const file = await app.request(`/phone/assets/${name}`);
  assert.equal(file.headers.get("content-encoding"), "gzip");
  assert.equal(gunzipSync(Buffer.from(await file.arrayBuffer())).toString(), "code");
  assert.equal(file.headers.get("cache-control"), "no-store");

  // Another native part, or a system the release has nothing for, has no newer code.
  assert.equal((await app.request("/phone/code", asks("ios", "3"))).status, 204);
  assert.equal((await app.request("/phone/code", asks("android", "2"))).status, 204);
  assert.equal((await app.request("/phone/code", asks("ios", "../2"))).status, 400);
  assert.equal((await app.request("/phone/code")).status, 400);
  assert.equal((await app.request("/phone/assets/..%2F2%2Fios.json")).status, 404);
  assert.equal((await app.request(`/phone/assets/${"cd".repeat(32)}`)).status, 404);
});

test("a server without the phone's code says there is none", async () => {
  const app = new Hono();
  servePhoneCode(app, undefined);
  assert.equal((await app.request("/phone/code", asks("ios", "2"))).status, 204);
});

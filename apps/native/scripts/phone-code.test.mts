import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, verify } from "node:crypto";
import { test } from "node:test";

import { signedCode } from "./phone-code.mts";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const exported = {
  bundle: "_expo/static/js/ios/entry-1f.hbc",
  assets: [{ path: "assets/0a1b", ext: "png" }],
};
const release = {
  nativeVersion: 3,
  version: "1.2.3",
  createdAt: new Date(0),
  config: { scheme: "novogent" },
};
const code = (text: string) =>
  signedCode(exported, (path) => Buffer.from(`${text} ${path}`), release, privateKey);

test("the signature proves the manifest, and the manifest every file", () => {
  const { manifest, signature, files } = code("one");
  const proof = /^sig="([^"]+)", keyid="novogent"$/.exec(signature)?.[1] ?? "";
  const holds = (text: string) =>
    verify("RSA-SHA256", Buffer.from(text), publicKey, Buffer.from(proof, "base64"));
  assert.ok(holds(manifest));
  assert.ok(!holds(manifest.replace("1.2.3", "1.2.4")));

  const told = JSON.parse(manifest) as {
    runtimeVersion: string;
    launchAsset: { url: string; hash: string };
    assets: { url: string; hash: string; key: string; fileExtension: string }[];
  };
  assert.equal(told.runtimeVersion, "3");
  assert.equal(told.assets[0]?.key, "0a1b");
  assert.equal(told.assets[0]?.fileExtension, ".png");
  for (const { url, hash } of [told.launchAsset, ...told.assets]) {
    const content = files.get(url.replace("assets/", ""));
    assert.ok(content);
    assert.equal(createHash("sha256").update(content).digest("base64url"), hash);
  }
});

test("other code has another id, and the same code the same one", () => {
  const id = (text: string) => (JSON.parse(code(text).manifest) as { id: string }).id;
  assert.match(id("one"), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(id("one"), id("one"));
  assert.notEqual(id("one"), id("two"));
});

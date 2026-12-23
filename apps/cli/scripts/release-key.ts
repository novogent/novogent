/**
 * `pnpm release:key <path>`: makes the Ed25519 key pair that signs Novogent's releases. The private
 * key goes only into the new file at `path`, readable by its owner alone and outside this
 * repository; the public half is printed for `packages/installer/src/release/keys.ts`. Whoever has
 * the private key can run code on every installation, so it belongs on no server and in no secret
 * store GitHub can read.
 */
import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { keyLine } from "@novogent/installer/release";

const repository = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), "../../.."));
const asked = process.argv.slice(2).filter((arg) => arg !== "--");

if (asked.length !== 1 || !asked[0] || !isAbsolute(asked[0])) {
  console.error("release:key: give one absolute path for the private key, outside the repository");
  process.exit(2);
}
const folder = dirname(asked[0]);
mkdirSync(folder, { recursive: true, mode: 0o700 });
const file = join(realpathSync(folder), basename(asked[0]));
const inside = relative(repository, file);
if (!inside.startsWith("..") && !isAbsolute(inside)) {
  console.error("release:key: the private key cannot be kept inside the repository");
  process.exit(2);
}

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
// `wx` never replaces a key: releases signed with the old one would lose the means to follow it.
writeFileSync(file, privateKey.export({ format: "pem", type: "pkcs8" }), {
  flag: "wx",
  mode: 0o600,
});
console.log(`The private key is in ${file}. Keep a copy offline; nobody can make it again.`);
console.log("Add this public key to RELEASE_KEYS in packages/installer/src/release/keys.ts:");
console.log(keyLine(publicKey));

/**
 * `tsx scripts/builder.ts [electron-builder arguments]`: runs electron-builder with the signature
 * this machine can give a macOS build, so `package`, `dist`, `pnpm desktop:release` and the hosted
 * release workflow never ship an unsigned app ([release-plan.ts](./release-plan.ts),
 * `macSignatureArgs`).
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { macSignatureArgs } from "./release-plan.ts";

const args = process.argv.slice(2);
if (process.platform === "darwin") {
  const found = spawnSync("security", ["find-identity", "-v", "-p", "codesigning"], {
    encoding: "utf8",
  });
  const signature = macSignatureArgs({ env: process.env, identities: found.stdout ?? "" });
  if (signature.length > 0)
    console.log("builder: no certificate to sign with, so the macOS app is signed ad hoc");
  args.push(...signature);
}
const cli = fileURLToPath(import.meta.resolve("electron-builder/cli.js"));
const result = spawnSync(process.execPath, [cli, ...args], { stdio: "inherit" });
process.exit(result.status ?? 1);

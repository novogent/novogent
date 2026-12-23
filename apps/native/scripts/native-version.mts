/**
 * The version of the app's native part, in `native-version.json` with the fingerprint it stands for:
 *
 *   node scripts/native-version.mts check   refuses a native part that changed without a new version
 *   node scripts/native-version.mts raise   gives the changed native part the next version
 *
 * An app takes code from a server only for its own native version (ADR-033). A raised version
 * therefore ends updates for every installed app until its person installs a new build.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { fingerprint, SYSTEMS, type System } from "./fingerprint.mts";

export interface NativeVersion {
  version: number;
  fingerprints: Record<System, string>;
}

/** The systems whose native part is not the one the version stands for. */
export const changedSystems = (known: NativeVersion, now: Record<System, string>): System[] =>
  SYSTEMS.filter((system) => known.fingerprints[system] !== now[system]);

/** The next version for what changed, or the known one when nothing did. */
export const raised = (known: NativeVersion, now: Record<System, string>): NativeVersion =>
  changedSystems(known, now).length === 0
    ? known
    : { version: known.version + 1, fingerprints: now };

async function main(action: string | undefined): Promise<void> {
  if (action !== "check" && action !== "raise")
    throw new Error("Usage: native-version.mts check|raise");
  // A test's certificate is no part of the app people get.
  if (process.env.NOVOGENT_PHONE_CERTIFICATE)
    throw new Error("Run this without NOVOGENT_PHONE_CERTIFICATE.");
  const file = fileURLToPath(new URL("../native-version.json", import.meta.url));
  const known = JSON.parse(readFileSync(file, "utf8")) as NativeVersion;
  const now = { ios: await fingerprint("ios"), android: await fingerprint("android") };
  const changed = changedSystems(known, now);
  if (action === "raise") {
    const next = raised(known, now);
    writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
    console.log(`Native version ${next.version}${changed.length === 0 ? ", unchanged" : ""}.`);
    return;
  }
  if (changed.length > 0)
    throw new Error(
      `The native part of the phone app changed for ${changed.join(" and ")}: a module, a permission, a plugin, an icon or a version of one of them. Installed apps cannot take it from a server and need a new build. Take the change back if TypeScript can do the job; otherwise run \`pnpm native:raise\` and commit native-version.json with it.`,
    );
  console.log(`Valid: native version ${known.version} is the phone app's native part.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  await main(process.argv[2]).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });

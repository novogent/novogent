import { compatibility, type HermesHub } from "@novogent/hermes";
import { HERMES_TESTED_VERSION } from "@novogent/hermes/install";
import { compareVersions } from "@novogent/installer";

import type { HermesUpdateInfo } from "./schemas/settings";

/** Whether this Novogent was tested with that Hermes; a version nobody names was not. */
export const isTested = (version: string | null | undefined): boolean =>
  Boolean(version) && compareVersions(version ?? "", HERMES_TESTED_VERSION) <= 0;

// A Hermes serves the same calls until it is updated, so each connection checks a version once.
const checks = new WeakMap<
  HermesHub,
  { version: string; found: Promise<compatibility.Compatibility> }
>();

/**
 * What the Hermes at `version` breaks in Novogent when it is newer than any this Novogent was tested
 * with (it can be updated outside Novogent), else null.
 */
export async function untestedHermes(
  hub: HermesHub,
  version: string | null | undefined,
): Promise<HermesUpdateInfo["untested"]> {
  if (!version || isTested(version)) return null;
  let check = checks.get(hub);
  if (check?.version !== version) {
    check = { version, found: compatibility.checkCompatibility(hub) };
    checks.set(hub, check);
  }
  const found = await check.found;
  if (!found.checked) {
    // Hermes may only have been starting; the next reader asks again.
    checks.delete(hub);
    return { checked: false, affected: [] };
  }
  return {
    checked: true,
    affected: (Object.keys(found.missing) as compatibility.HermesPart[]).map((part) => ({
      part,
      calls: found.missing[part] ?? [],
    })),
  };
}

/** Checks a newly connected Hermes and writes what it found to the server's log, for support. */
export async function logUntested(hub: HermesHub): Promise<void> {
  const { version } = hub.install;
  const found = await untestedHermes(hub, version).catch(() => null);
  if (!found) return;
  const affected = found.affected.map(({ part, calls }) => `${part} (${calls.join(", ")})`);
  // @allow-console
  console.warn(
    `Hermes ${version} is newer than ${HERMES_TESTED_VERSION}, the newest this Novogent was tested with: ${
      affected.length
        ? `it no longer serves ${affected.join("; ")}`
        : found.checked
          ? "it serves every call Novogent makes"
          : "what it serves could not be read"
    }.`,
  );
}

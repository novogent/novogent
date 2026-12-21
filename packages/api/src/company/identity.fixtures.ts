import type { Database } from "@novogent/db";
import type { HermesHub } from "@novogent/hermes";

import { bindPrimary } from "./identity";

/** Tests replace gateway discovery. The real directory assigns and validates every company ID. */
export async function bindTestProfiles(
  db: Database,
  hub: HermesHub,
  names: string[],
): Promise<void> {
  hub.discover = async () => ({
    identity: "a".repeat(32),
    profiles: names.map((name) => ({
      profile: { name, is_default: name === "default" },
      previousNames: [],
      proof: `1:2:${Array.from(name, (character) => String(character.charCodeAt(0)).padStart(3, "0")).join("")}`,
    })),
  });
  await bindPrimary(db, hub);
}

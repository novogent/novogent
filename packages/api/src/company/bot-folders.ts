import { existsSync } from "node:fs";
import { join } from "node:path";

import type { HermesHub } from "@novogent/hermes";

import { BOTS_FOLDER, botFolder } from "../schemas/files";
import { runRoutineAction } from "./ability-dispatch";
import type { BoundProfile } from "./bindings";
import type { CompanySource } from "./installations";
import { changeInstructions } from "./instructions";
import { runProfile } from "./profile-dispatch";

type Member = Pick<BoundProfile, "botId" | "profile">;

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * `text` with every folder in `moved` (a profile's name to its Bot ID) named as it is now, written
 * from the working folder's root or relative to it. A web address or another folder's `bots` stays.
 */
export function namingFolders(
  text: string,
  root: string,
  moved: ReadonlyMap<string, string>,
): string {
  if (moved.size === 0) return text;
  const names = [...moved.keys()].map(escaped).join("|");
  const path = new RegExp(
    `(${escaped(root)}/|(?<![\\w~./-])(?:\\./)?)${BOTS_FOLDER}/(${names})(?![\\w~-])`,
    "g",
  );
  return text.replace(
    path,
    (_whole, before: string, name: string) => `${before}${botFolder(moved.get(name) ?? name)}`,
  );
}

/**
 * Rewrites the routines and instructions that still name a Bot's folder by its profile. The move to
 * company Bot IDs renamed the folders and left every text as it was, so such a routine finds no
 * file. A name counts only while its own folder is gone and the Bot's present one is there.
 */
export async function keepBotFolders(
  source: CompanySource,
  hub: HermesHub,
  members: readonly Member[],
): Promise<void> {
  const root = hub.workspace;
  if (!root) return;
  const moved = new Map(
    members
      .filter(
        ({ profile, botId }) =>
          !existsSync(join(root, BOTS_FOLDER, profile.name)) &&
          existsSync(join(root, botFolder(botId))),
      )
      .map(({ profile, botId }) => [profile.name, botId]),
  );
  if (moved.size === 0) return;
  for (const { botId } of members) {
    const listed = await runRoutineAction(source, botId, { op: "list" });
    if (listed.op === "list")
      for (const { job } of listed.value.jobs) {
        const instruction = namingFolders(job.prompt ?? "", root, moved);
        if (instruction !== (job.prompt ?? ""))
          await runRoutineAction(source, botId, { op: "update", routineId: job.id, instruction });
      }
    const { result } = await runProfile(source, botId, { op: "details" });
    if (result.op !== "details") continue;
    const { soul } = result.details;
    const renamed = namingFolders(soul, root, moved);
    if (renamed !== soul)
      await changeInstructions(source, { kind: "system", id: null }, botId, { soul: renamed });
  }
}

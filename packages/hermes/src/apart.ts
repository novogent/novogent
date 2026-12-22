import { mkdir, readdir, readFile, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { HermesApi } from "./api";
import type { HermesHub } from "./hub";
import { profileFolder } from "./install";
import { MEMORY_ENTRY_DELIMITER } from "./memory";
import { assertProfileName } from "./profile-name";
import { refreshPrompts } from "./profiles";

/**
 * A profile whose conversations are kept apart. Hermes has one memory, one session search and one
 * background review per profile, none of which knows the person writing, so they are off for a Bot
 * several people work with. Novogent's plugin refuses the two tools (`hermes-plugin/apart.py`) as
 * soon as the mark below is there; the memory files leave the prompt here. The plugin goes on telling
 * the notes to the one person they come from (`hermes-plugin/own_notes.py`).
 */

/** `preparing` until every step is done, so that an interrupted change is finished and not trusted. */
const markSchema = z.enum(["preparing", "on"]).nullish().catch(null);

const configSchema = z.object({
  memory: z
    .object({ memory_enabled: z.unknown(), user_profile_enabled: z.unknown() })
    .partial()
    .nullish(),
  auxiliary: z
    .object({ background_review: z.object({ enabled: z.unknown() }).partial().nullish() })
    .partial()
    .nullish(),
  plugins: z
    .object({
      entries: z
        .object({
          novogent: z
            .object({ settings: z.object({ kept_apart: markSchema }).partial().nullish() })
            .nullish(),
        })
        .nullish(),
    })
    .nullish(),
});

/** Whether the profile is set to keep its conversations apart, with every step done. */
export async function isKeptApart(
  api: Pick<HermesApi, "request">,
  profile: string,
): Promise<boolean> {
  assertProfileName(profile);
  const { memory, auxiliary, plugins } = await api.request("GET", "/api/config", {
    profile,
    schema: configSchema,
  });
  return (
    memory?.memory_enabled === false &&
    memory.user_profile_enabled === false &&
    auxiliary?.background_review?.enabled === false &&
    plugins?.entries?.novogent?.settings?.kept_apart === "on"
  );
}

const save = (api: Pick<HermesApi, "request">, profile: string, config: Record<string, unknown>) =>
  api.request("PUT", "/api/config", {
    profile,
    body: { config },
    schema: z.object({ ok: z.literal(true) }),
  });

const mark = (kept_apart: "preparing" | "on") => ({
  plugins: { entries: { novogent: { settings: { kept_apart } } } },
});

const FILES = ["MEMORY.md", "USER.md"];

const ASIDE = "set-aside";
const NOTES = /^[0-9a-f]{32}$/;

/** The value, or null when the file or folder is not there. */
const present = <T>(read: Promise<T>): Promise<T | null> =>
  read.catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  });

/** Moves the memory files of one folder to another, after what that one already holds. */
async function moveNotes(from: string, to: string): Promise<void> {
  for (const file of FILES) {
    const notes = await present(readFile(join(from, file), "utf8"));
    if (notes === null) continue;
    await mkdir(to, { recursive: true, mode: 0o700 });
    const held = await present(readFile(join(to, file), "utf8"));
    if (held?.trim()) {
      const joined = join(to, `.${file}.joined`);
      await writeFile(joined, [notes.trim(), held.trim()].join(MEMORY_ENTRY_DELIMITER));
      await rename(joined, join(to, file));
      await rm(join(from, file));
    } else await rename(join(from, file), join(to, file));
  }
}

/** Gives a person the notes an earlier change set aside. */
async function bringBack(memories: string, own: string): Promise<void> {
  for (const day of (await present(readdir(join(memories, ASIDE)))) ?? []) {
    await moveNotes(join(memories, ASIDE, day), own);
    // A folder that holds anything else stays.
    await rmdir(join(memories, ASIDE, day)).catch(() => {});
  }
}

/**
 * Turns off what would carry one person's words into another's conversation, and has every running
 * chat drop the notes it holds. Throws when a step fails; the profile then does not read as kept
 * apart, and the next call starts over. Nothing turns this back by itself: the sessions of everyone
 * who worked with the Bot are still there.
 *
 * `notes` names the folder of the person who was alone with the Bot until now. What it noted is
 * theirs and goes on being told to them. Null when nobody is known to have been: the notes may then
 * hold several people's words and are set aside for good.
 */
export async function keepApart(
  hub: HermesHub,
  profile: string,
  notes: string | null,
): Promise<void> {
  assertProfileName(profile);
  if (notes !== null && !NOTES.test(notes)) throw new Error("Not a folder of a person's notes");
  const memories = join(profileFolder(hub.install, profile), "memories");
  const own = notes && join(memories, "people", notes);
  if (await isKeptApart(hub.api, profile)) {
    if (own) await bringBack(memories, own);
    return;
  }
  await save(hub.api, profile, {
    memory: { memory_enabled: false, user_profile_enabled: false },
    auxiliary: { background_review: { enabled: false } },
    ...mark("preparing"),
  });
  await moveNotes(
    memories,
    own ?? join(memories, ASIDE, new Date().toISOString().replace(/[:.]/g, "-")),
  );
  if (own) await bringBack(memories, own);
  await refreshPrompts(hub, profile);
  await save(hub.api, profile, mark("on"));
  if (!(await isKeptApart(hub.api, profile)))
    throw new Error("Hermes did not keep the memory settings.");
}

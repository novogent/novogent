import { access, mkdir, rename } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { HermesApi } from "./api";
import type { HermesHub } from "./hub";
import { profileFolder } from "./install";
import { assertProfileName } from "./profile-name";
import { refreshPrompts } from "./profiles";

/**
 * A profile whose conversations are kept apart. Hermes has one memory, one session search and one
 * background review per profile, none of which knows the person writing, so they are off for a Bot
 * several people work with. Novogent's plugin refuses the two tools (`hermes-plugin/apart.py`) as
 * soon as the mark below is there; the memory files leave the prompt here.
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

/** Moves the memory files where Hermes does not read them; an owner can still open them there. */
async function setAside(folder: string): Promise<void> {
  const aside = join(folder, "set-aside", new Date().toISOString().replace(/[:.]/g, "-"));
  for (const file of FILES) {
    try {
      await access(join(folder, file));
      await mkdir(aside, { recursive: true });
      await rename(join(folder, file), join(aside, file));
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
    }
  }
}

/**
 * Turns off what would carry one person's words into another's conversation, and has every running
 * chat drop the notes it holds. Throws when a step fails; the profile then does not read as kept
 * apart, and the next call starts over. Nothing turns this back by itself: the sessions of everyone
 * who worked with the Bot are still there.
 */
export async function keepApart(hub: HermesHub, profile: string): Promise<void> {
  assertProfileName(profile);
  if (await isKeptApart(hub.api, profile)) return;
  await save(hub.api, profile, {
    memory: { memory_enabled: false, user_profile_enabled: false },
    auxiliary: { background_review: { enabled: false } },
    ...mark("preparing"),
  });
  await setAside(join(profileFolder(hub.install, profile), "memories"));
  await refreshPrompts(hub, profile);
  await save(hub.api, profile, mark("on"));
  if (!(await isKeptApart(hub.api, profile)))
    throw new Error("Hermes did not keep the memory settings.");
}

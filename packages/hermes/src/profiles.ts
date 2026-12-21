import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { promisify } from "node:util";

import { create as packTar, extract as unpackTar } from "tar";
import { z } from "zod";

import { ProfileWriteConflict } from "./activity";
import {
  readAnswerStyle,
  sameStoredStyle,
  saveAnswerStyle,
  type StoredAnswerStyle,
} from "./answer-style";
import { HermesApiError, type HermesApi } from "./api";
import { unseatMember } from "./groups";
import type { HermesHub } from "./hub";
import { hermesProcessEnv } from "./install";
import { assertProfileName } from "./profile-name";
import { hermesProfileSchema } from "./schemas";

// Making, shaping and removing a Bot's profile. The gateway's `profiles.*` methods are answered by
// an older handler on the shared gateway at the installed version (developer-guide/
// programmatic-integration.md), so each call falls back to the HTTP API's /api/profiles paths when
// the gateway answers -32601. The HTTP API has no ui_meta write: without the gateway, a Bot's name
// and colour cannot be kept, and callers learn that from `look: "unavailable"`.

const NOT_SERVED = -32601;
const LONG_MS = 120_000;

const notServed = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === NOT_SERVED;

/** Hermes refused to make or bring in a profile: the name is taken, or the file is not a profile. */
export class ProfileRefused extends Error {
  override name = "ProfileRefused";
}

const refusal = (error: unknown): string | null => {
  if (error instanceof HermesApiError && (error.status === 400 || error.status === 409)) {
    return error.message;
  }
  // `profiles.create` answers a refused create with 4062.
  if (typeof error === "object" && error !== null && "code" in error && error.code === 4062) {
    return error instanceof Error ? error.message : "refused";
  }
  return null;
};

const rowSchema = hermesProfileSchema.extend({
  ui_meta_revisions: z.record(z.string(), z.number()).nullish(),
});
/** A profile's row of `profiles.list` with its ui_meta and the revision of each ui_meta record. */
export type ProfileRow = z.infer<typeof rowSchema>;

/** The profile's own row of `profiles.list`, read on its own connection; null when Hermes does not list it. */
export async function readProfileRow(hub: HermesHub, name: string): Promise<ProfileRow | null> {
  assertProfileName(name);
  const { profiles } = await hub
    .bot(name)
    .call("profiles.list", { include_sessions: false }, z.object({ profiles: z.array(rowSchema) }));
  return profiles.find((row) => row.name === name) ?? null;
}

const createdSchema = z.object({ ok: z.boolean().nullish(), name: z.string().nullish() });

/**
 * Creates a fresh profile that starts on the main Bot's model and shares its model accounts, as
 * Bot Mode does (`share_auth`, `mirror_credentials`). With `cloneFrom` it copies that profile's
 * config, SOUL, installed skills and identity files instead (Hermes's `clone_from`); its memory,
 * sessions and messaging channels stay with the original.
 */
export async function createProfile(
  hub: HermesHub,
  input: { name: string; description: string } & (
    | { soul: string; cloneFrom?: undefined }
    | { soul?: undefined; cloneFrom: string }
  ),
): Promise<void> {
  assertProfileName(input.name);
  if (input.cloneFrom !== undefined) assertProfileName(input.cloneFrom);
  const params = {
    name: input.name,
    description: input.description,
    ...(input.cloneFrom !== undefined ? { clone_from: input.cloneFrom } : { soul: input.soul }),
    share_auth: true,
    mirror_credentials: true,
  };
  try {
    await hub.bot("default").call("profiles.create", params, createdSchema);
  } catch (error) {
    if (!notServed(error)) {
      const reason = refusal(error);
      throw reason ? new ProfileRefused(reason, { cause: error }) : error;
    }
    await hub.api
      .request("POST", "/api/profiles", { body: params, schema: createdSchema, timeoutMs: LONG_MS })
      .catch((httpError: unknown) => {
        const reason = refusal(httpError);
        throw reason ? new ProfileRefused(reason, { cause: httpError }) : httpError;
      });
  }
}

export interface ProfileChanges {
  /** The ui_meta records to write, built from the profile as Hermes holds it at that moment. */
  uiMeta?: (row: ProfileRow | null) => Record<string, unknown>;
  soul?: string;
  description?: string;
  answerStyle?: StoredAnswerStyle;
}

const configuredSchema = z.object({
  applied: z.object({
    ui_meta: z.boolean().nullish(),
    ui_meta_conflicts: z.record(z.string(), z.unknown()).nullish(),
    soul: z.boolean().nullish(),
    description: z.boolean().nullish(),
  }),
});

const okSchema = z.object({ ok: z.boolean().nullish() });
const WRITE_TRIES = 3;

/**
 * Saves a profile's ui_meta records, SOUL, description and way of answering. The ui_meta write is a
 * compare-and-swap on each record's revision; on a conflict the profile is read again and `uiMeta`
 * builds on the newer value. A SOUL or a way of answering that changed reaches the Bot's continuing
 * chats on their next turn. Returns whether the name and colour (ui_meta) were kept.
 */
export async function configureProfile(
  hub: HermesHub,
  name: string,
  changes: ProfileChanges,
): Promise<{ look: "saved" | "unavailable" }> {
  assertProfileName(name);
  // Each refresh costs every continuing session one prompt-cache miss, so unchanged texts skip it.
  const { soul, answerStyle } = changes;
  const [soulChanged, styleChanged] = await Promise.all([
    soul !== undefined && describeProfile(hub, name).then((held) => held.soul !== soul),
    answerStyle !== undefined &&
      readAnswerStyle(hub.api, name).then((held) => !sameStoredStyle(held, answerStyle)),
  ]);
  if (styleChanged && answerStyle) await saveAnswerStyle(hub.api, name, answerStyle);
  const saved = await writeProfile(hub, name, changes);
  if (soulChanged || styleChanged) await refreshPrompts(hub, name);
  return saved;
}

const run = promisify(execFile);
const refreshedSchema = z.object({ epoch: z.number(), sessions: z.number() });

/**
 * Asks every continuing session of the profile to rebuild its system prompt from the current SOUL,
 * memory, skills and context files on its next turn; a continuing session otherwise replays the
 * prompt it stored at its start. No gateway method asks this at 0.23.4, and the CLI works with the
 * gateway up.
 */
export async function refreshPrompts(hub: HermesHub, name: string): Promise<void> {
  assertProfileName(name);
  const { stdout } = await run(
    hub.install.bin,
    ["-p", name, "sessions", "refresh-prompts", "--json"],
    { env: hermesProcessEnv(hub.install), timeout: 60_000, maxBuffer: 1 << 20 },
  );
  refreshedSchema.parse(JSON.parse(stdout));
}

/**
 * `refreshPrompts` after a change that is already saved: a refused ask leaves the change for the
 * Bot's next new session rather than failing the save, which a retry could not repeat cleanly.
 */
export async function refreshPromptsAfterSave(hub: HermesHub, name: string): Promise<void> {
  await refreshPrompts(hub, name).catch(() => undefined);
}

async function writeProfile(
  hub: HermesHub,
  name: string,
  changes: ProfileChanges,
): Promise<{ look: "saved" | "unavailable" }> {
  const bot = hub.bot(name);
  for (let attempt = 1; ; attempt += 1) {
    const row = changes.uiMeta ? await readProfileRow(hub, name) : null;
    const records = changes.uiMeta?.(row);
    const first = attempt === 1;
    const params = {
      name,
      ...(records
        ? {
            ui_meta: records,
            ui_meta_expected_revisions: Object.fromEntries(
              Object.keys(records).map((key) => [key, row?.ui_meta_revisions?.[key] ?? 0]),
            ),
          }
        : {}),
      ...(first && changes.soul !== undefined ? { soul: changes.soul } : {}),
      ...(first && changes.description !== undefined ? { description: changes.description } : {}),
    };
    let result: z.infer<typeof configuredSchema>;
    try {
      result = await bot.call("profiles.configure", params, configuredSchema);
    } catch (error) {
      if (!notServed(error)) throw error;
      await writeOverHttp(hub, name, changes);
      return { look: records ? "unavailable" : "saved" };
    }
    if (first && (result.applied.soul === false || result.applied.description === false)) {
      throw new Error(`Hermes did not save the instructions or purpose of ${name}`);
    }
    if (!records || result.applied.ui_meta !== false) return { look: "saved" };
    if (!result.applied.ui_meta_conflicts || attempt >= WRITE_TRIES) {
      throw new ProfileWriteConflict(`Hermes did not keep the look of ${name}`);
    }
  }
}

async function writeOverHttp(hub: HermesHub, name: string, changes: ProfileChanges) {
  const path = `/api/profiles/${name}`;
  if (changes.soul !== undefined) {
    await hub.api.request("PUT", `${path}/soul`, {
      body: { content: changes.soul },
      schema: okSchema,
    });
  }
  if (changes.description !== undefined) {
    await hub.api.request("PUT", `${path}/description`, {
      body: { description: changes.description },
      schema: okSchema,
    });
  }
}

/** What the editor and the Bot page read beyond the roster row. */
export interface ProfileDescription {
  description: string;
  soul: string;
  provider: string | null;
  model: string | null;
  skills: number;
}

const describedSchema = z.object({
  description: z.string().nullish(),
  soul: z.string().nullish(),
  model: z.object({ provider: z.string().nullish(), default: z.string().nullish() }).nullish(),
  skills: z.array(z.object({ name: z.string(), enabled: z.boolean().nullish() })).nullish(),
});

const httpProfilesSchema = z.object({
  profiles: z.array(
    z.object({
      name: z.string(),
      description: z.string().nullish(),
      model: z.string().nullish(),
      provider: z.string().nullish(),
      skill_count: z.number().nullish(),
    }),
  ),
});

/** A profile's purpose, SOUL, model and skill count (`profiles.describe`, else the HTTP API). */
export async function describeProfile(hub: HermesHub, name: string): Promise<ProfileDescription> {
  assertProfileName(name);
  try {
    const described = await hub.bot("default").call("profiles.describe", { name }, describedSchema);
    return {
      description: described.description ?? "",
      soul: described.soul ?? "",
      provider: described.model?.provider || null,
      model: described.model?.default || null,
      skills: described.skills?.filter((skill) => skill.enabled !== false).length ?? 0,
    };
  } catch (error) {
    if (!notServed(error)) throw error;
  }
  const [{ profiles }, soul] = await Promise.all([
    hub.api.request("GET", "/api/profiles", { schema: httpProfilesSchema }),
    hub.api.request("GET", `/api/profiles/${name}/soul`, {
      schema: z.object({ content: z.string().nullish() }),
    }),
  ]);
  const row = profiles.find((profile) => profile.name === name);
  if (!row) throw new HermesApiError(`No profile named ${name}`, 404);
  return {
    description: row.description ?? "",
    soul: soul.content ?? "",
    provider: row.provider || null,
    model: row.model || null,
    skills: row.skill_count ?? 0,
  };
}

// A Bot's picture is the profile's avatar asset (`assets/avatar.<ext>`), the one Hermes's own apps
// show; `profiles.list` marks a profile that has one with `has_avatar`. Hermes reads the format from
// the bytes and keeps PNG, JPEG and WebP up to 2 MB. The HTTP API has no asset route, so a gateway
// that does not serve these methods leaves a Bot without a picture.

/** Hermes refused a picture: too large, or not a PNG, JPEG or WebP image. */
export class ProfileImageRefused extends Error {
  override name = "ProfileImageRefused";
}

/** `profiles.set_asset` codes for a picture Hermes will not keep (bad base64, size, format). */
const IMAGE_REFUSALS = new Set([4068, 4069, 4070]);
const PROFILE_MISSING = 4064;

const codeOf = (error: unknown): number | undefined =>
  typeof error === "object" && error !== null && "code" in error && typeof error.code === "number"
    ? error.code
    : undefined;

const assetSetSchema = z.object({ ok: z.boolean().nullish(), size: z.number().nullish() });

/**
 * Keeps `image`, a PNG, JPEG or WebP data URL, as the profile's picture, or removes the picture for
 * null. "unavailable" when the gateway does not serve the method; a picture Hermes will not keep
 * throws ProfileImageRefused.
 */
export async function setProfileImage(
  hub: HermesHub,
  name: string,
  image: string | null,
): Promise<"saved" | "unavailable"> {
  assertProfileName(name);
  const params = image
    ? { name, asset: "avatar", data: image }
    : { name, asset: "avatar", clear: true };
  try {
    await hub.bot("default").call("profiles.set_asset", params, assetSetSchema);
    return "saved";
  } catch (error) {
    if (notServed(error)) return "unavailable";
    const code = codeOf(error);
    if (code !== undefined && IMAGE_REFUSALS.has(code)) {
      throw new ProfileImageRefused(error instanceof Error ? error.message : "refused", {
        cause: error,
      });
    }
    throw error;
  }
}

const IMAGE_DATA = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
const assetGetSchema = z.object({ found: z.boolean(), data: z.string().nullish() });

/**
 * The profile's picture as Hermes gives it (a data URL) and decoded, or null when it has none or
 * Hermes cannot say.
 */
export async function readProfileImage(
  hub: HermesHub,
  name: string,
): Promise<{ data: string; type: string; bytes: Uint8Array<ArrayBuffer> } | null> {
  assertProfileName(name);
  let asset: z.infer<typeof assetGetSchema>;
  try {
    asset = await hub
      .bot("default")
      .call("profiles.get_asset", { name, asset: "avatar" }, assetGetSchema);
  } catch (error) {
    if (notServed(error) || codeOf(error) === PROFILE_MISSING) return null;
    throw error;
  }
  const parts = asset.found && asset.data ? IMAGE_DATA.exec(asset.data) : null;
  if (!parts?.[1] || !parts[2]) return null;
  return {
    data: parts[0],
    type: parts[1],
    bytes: new Uint8Array(Buffer.from(parts[2], "base64")),
  };
}

/**
 * What a message sent while the Bot writes a reply does: change the reply's course at once
 * (`redirect`), join the work at its next step (`steer`) or wait to run as its own turn (`queue`).
 */
export type BusyInput = "redirect" | "steer" | "queue";

// Hermes names these in `display.busy_input_mode`; its `interrupt` is what its own clients send as
// `session.redirect`, and an unset value means `interrupt` on every surface but its terminal UI.
const FROM_HERMES = { interrupt: "redirect", steer: "steer", queue: "queue" } as const;
const TO_HERMES = { redirect: "interrupt", steer: "steer", queue: "queue" } as const;

const busyConfigSchema = z.object({
  display: z.object({ busy_input_mode: z.string().nullish() }).partial().nullish(),
});

/** The Bot's choice for messages sent while it writes a reply (`display.busy_input_mode`). */
export async function readBusyInput(hub: HermesHub, name: string): Promise<BusyInput> {
  assertProfileName(name);
  const config = await hub.api.request("GET", "/api/config", {
    profile: name,
    schema: busyConfigSchema,
  });
  const mode = config.display?.busy_input_mode;
  return mode && mode in FROM_HERMES ? FROM_HERMES[mode as keyof typeof FROM_HERMES] : "redirect";
}

/** Saves the Bot's choice; Hermes deep-merges the body into the profile's config. */
export async function setBusyInput(hub: HermesHub, name: string, mode: BusyInput): Promise<void> {
  assertProfileName(name);
  await hub.api.request("PUT", "/api/config", {
    profile: name,
    body: { config: { display: { busy_input_mode: TO_HERMES[mode] } } },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/**
 * Deletes a profile with its chats, memory, skills and routines. Irreversible; the main profile
 * (`default`) is the Hermes home itself and is refused here before Hermes is asked.
 */
export async function deleteProfile(hub: HermesHub, name: string): Promise<void> {
  assertProfileName(name);
  if (name === "default") throw new ProfileRefused("The main Bot cannot be deleted");
  // A seat left in the owner's config would list the deleted Bot again; a lost seat is retaken.
  await unseatMember(hub, name);
  // Hermes waits up to 10 s for the profile's own gateway to stop before it removes the folder.
  await hub.api.request("DELETE", `/api/profiles/${name}`, {
    schema: okSchema,
    timeoutMs: LONG_MS,
  });
  hub.retire(name);
}

/**
 * Runs `run` in a fresh folder under the system's temporary folder, removed afterwards: Hermes
 * reads and writes profile archives and distributions by path on this machine.
 */
export async function withScratch<T>(run: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "novogent-bot-"));
  try {
    return await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const inside = (dir: string, path: string) => {
  const rel = relative(dir, path);
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
};

/** What Hermes's import extracts (`hermes_cli/archive_safe.py`); any other entry fails the import. */
const IMPORTABLE = new Set(["File", "OldFile", "ContiguousFile", "Directory"]);
// Named profiles can include a live SQLite store bound to the source profile. As in Hermes's
// default-profile export, never open another Bot's session database under a new identity.
const LOCAL_HISTORY = new Set([
  "sessions",
  "backups",
  "checkpoints",
  "state-snapshots",
  "logs",
  "gateway.lock",
  "gateway.pid",
  "gateway_state.json",
  "processes.json",
  "install_id",
]);
function importable(path: string, entry: object) {
  if (!("type" in entry) || !IMPORTABLE.has(String(entry.type))) return false;
  const root = path.split("/")[1];
  return (
    !root ||
    (!LOCAL_HISTORY.has(root) && !/^(?:state|hermes_state|response_store)\.db(?:$|[.-])/.test(root))
  );
}

/**
 * The profile as a `.tar.gz` archive. Hermes leaves out its keys, sign-ins and other credentials
 * (`hermes_cli/profiles.py` export exclusions), so the file can be shared. Its export keeps a link
 * as a link, which its own import refuses and which may point anywhere on this machine, so links
 * are left out; the plugin link every Bot has is made again when the file is brought in.
 */
export async function exportProfile(
  hub: { api: Pick<HermesApi, "request"> },
  name: string,
): Promise<Uint8Array<ArrayBuffer>> {
  assertProfileName(name);
  return withScratch(async (dir) => {
    const { archive } = await hub.api.request("POST", `/api/profiles/${name}/export`, {
      body: { output: join(dir, `${name}.tar.gz`) },
      schema: z.object({ archive: z.string() }),
      timeoutMs: LONG_MS,
    });
    if (!inside(dir, archive)) throw new Error("Hermes wrote the export outside its folder");
    // Unpacked and packed again: node-tar never settles when it copies a large Hermes export
    // straight from one archive into another (`@archive`).
    const tree = join(dir, "tree");
    await mkdir(tree);
    await unpackTar({ file: archive, cwd: tree, filter: importable });
    const portable = join(dir, `${name}.bot.tar.gz`);
    await packTar({ gzip: true, portable: true, file: portable, cwd: tree }, await readdir(tree));
    return new Uint8Array(await readFile(portable));
  });
}

/** Brings in a profile archive (exported from Novogent or Hermes) as the profile `name`. */
export async function importProfile(
  hub: HermesHub,
  archive: Uint8Array,
  name: string,
): Promise<string> {
  assertProfileName(name);
  return withScratch(async (dir) => {
    const path = join(dir, "bot.tar.gz");
    await writeFile(path, archive);
    const imported = await hub.api
      .request("POST", "/api/profiles/import", {
        body: { archive: path, name },
        schema: z.object({ name: z.string() }),
        timeoutMs: LONG_MS,
      })
      .catch((error: unknown) => {
        const reason = refusal(error);
        throw reason ? new ProfileRefused(reason, { cause: error }) : error;
      });
    assertProfileName(imported.name);
    return imported.name;
  });
}

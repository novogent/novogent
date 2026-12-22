import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";
import { promisify } from "node:util";

import { create as packTar, extract as unpackTar } from "tar";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { z } from "zod";

import { ProfileWriteConflict } from "./activity";
import {
  readAnswerStyle,
  sameStoredStyle,
  saveAnswerStyle,
  storedAnswerStyleSchema,
  type StoredAnswerStyle,
} from "./answer-style";
import { HermesApiError, type HermesApi } from "./api";
import { unseatMember } from "./groups";
import type { HermesHub } from "./hub";
import { hermesProcessEnv } from "./install";
import { assertProfileName } from "./profile-name";
import { pausedStore } from "./routine-store";
import { hermesProfileSchema } from "./schemas";
import {
  FILE_MAX_BYTES,
  READ_ONLY_FORMAT,
  readText,
  runsCommands,
  skillFacts,
  skillFolders,
} from "./skill-files";

// Making, shaping and removing a Bot's profile. The gateway's `profiles.*` methods are answered by
// an older handler on the shared gateway at the installed version (developer-guide/
// programmatic-integration.md), so each call falls back to the HTTP API's /api/profiles paths when
// the gateway answers -32601. The HTTP API has no ui_meta write: without the gateway, a Bot's name
// and colour cannot be kept, and callers learn that from `look: "unavailable"`.

const NOT_SERVED = -32601;
const LONG_MS = 120_000;
/** Hermes installs a new profile's default plugins before it answers, waiting 120 seconds at most. */
const CREATE_MS = 150_000;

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

/** A new Bot starts with the receiving installation's main model accounts. */
export async function createProfile(
  hub: HermesHub,
  input: { name: string; description: string; soul: string },
): Promise<void> {
  assertProfileName(input.name);
  const params = {
    ...input,
    share_auth: true,
    mirror_credentials: true,
  };
  try {
    await hub.bot("default").call("profiles.create", params, createdSchema, CREATE_MS);
  } catch (error) {
    if (!notServed(error)) {
      const reason = refusal(error);
      throw reason ? new ProfileRefused(reason, { cause: error }) : error;
    }
    await hub.api
      .request("POST", "/api/profiles", {
        body: params,
        schema: createdSchema,
        timeoutMs: CREATE_MS,
      })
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
 * Moves a Bot to another profile name with its chats, memory, skills and routines. Hermes stops
 * serving the old name first and puts it back when the move fails. The Bot must be at rest.
 */
export async function renameProfile(hub: HermesHub, name: string, to: string): Promise<void> {
  assertProfileName(name);
  assertProfileName(to);
  if (name === "default") throw new ProfileRefused("The main Bot's profile keeps its name");
  await hub.rename(name, to, async () => {
    await hub.api
      .request("PATCH", `/api/profiles/${name}`, {
        body: { new_name: to },
        schema: okSchema,
        timeoutMs: LONG_MS,
      })
      .catch((error: unknown) => {
        const reason = refusal(error);
        throw reason ? new ProfileRefused(reason, { cause: error }) : error;
      });
  });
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

type ImportMode = "import" | "duplicate";
/** `export` writes a Bot file here; `visitor` is a copy another machine sends of its own Bot. */
type ArchiveMode = ImportMode | "export" | "visitor";

// Keep the portable parts of Hermes's default-profile export (hermes_cli/profiles.py) for named
// profiles too. An uploaded file may never have passed through Hermes's export exclusions.
const IMPORTABLE = new Set(["File", "OldFile", "ContiguousFile", "Directory"]);
const PERSONA = new Set([
  "SOUL.md",
  "AGENTS.md",
  "CLAUDE.md",
  "system_prompt.md",
  ".cursorrules",
  "profile.yaml",
  "config.yaml",
]);
const MEMORY = new Set(["MEMORY.md", "USER.md", "todo.json"]);
// Credential stores may be nested inside a skill, even when the profile itself has no sign-in.
const PRIVATE_FILE =
  /^(?:\.|_netrc$|npmrc$|id_(?:rsa|dsa|ecdsa|ed25519))|(?:\.(?:pem|key|p12|pfx)|_history)$/i;
const PRIVATE_STORE =
  /(?:^|[-_.])(?:auth|oauth|credentials?|secrets?|tokens?|api[-_]?key|vault|pairing)(?:$|\.(?:json|ya?ml|env|ini|txt)(?:\.|$))/i;
const LOCAL_STATE =
  /^(?:config\.ya?ml|bot-desktop|browser[-_]profiles?|gateway-connections?|install_id|authority\.json|server\.json)(?:\.|$)|\.(?:sqlite3?|db)(?:$|-)/i;

function portableEntry(parts: string[], directory: boolean, mode: ArchiveMode): boolean {
  const [root, child] = parts;
  const whole = mode === "import" || mode === "export";
  if (!root) return directory;
  if (PERSONA.has(root)) return parts.length === 1 && !directory;
  if (root === "plugins") return parts.length === 1 && directory;
  if (root === "assets")
    return parts.length === 2 && !directory && /^avatar\.(png|jpe?g|webp)$/.test(child ?? "");
  if (whole) {
    if (MEMORY.has(root)) return parts.length === 1 && !directory;
    if (root === "memories") return parts.length === 2 && MEMORY.has(child ?? "") && !directory;
    if (root === "cron") return parts.length === 2 && child === "jobs.json" && !directory;
  }
  // Hermes runs what lies in `scripts/` on the server, outside a Bot's command place and approvals.
  const ownScripts = mode === "export" || mode === "duplicate";
  if (
    root !== "skills" &&
    root !== "preferences" &&
    !(root === "scripts" && ownScripts) &&
    !(root === "knowledge" && whole)
  )
    return false;
  return !parts.some(
    (part) => PRIVATE_FILE.test(part) || PRIVATE_STORE.test(part) || LOCAL_STATE.test(part),
  );
}

// A provider, channel or plugin can keep credentials alongside ordinary settings. Transfer only
// the settings that belong to the Bot, leaving connections and permissions to the receiving home.
const fields = <T extends z.core.$ZodShape>(shape: T) => z.object(shape).partial().nullish();
const names = z.array(z.string());
const portableConfig = fields({
  model: z.union([z.string(), describedSchema.shape.model]),
  toolsets: names,
  agent: fields({
    max_turns: z.number().nullable(),
    reasoning_effort: z.string().nullable(),
    temperature: z.number().nullable(),
    disabled_toolsets: names,
  }),
  skills: fields({ auto_load: names, disabled: names, write_approval: z.boolean() }),
  memory: fields({ write_approval: z.boolean() }),
  display: fields({ busy_input_mode: z.string(), language: z.string(), theme: z.string() }),
  voice: fields({ voice_chat_mode: z.string() }),
  plugins: fields({
    entries: fields({
      novogent: fields({ settings: fields({ answer_style: storedAnswerStyleSchema }) }),
    }),
  }),
});
const portableProfile = fields({
  display_name: z.string(),
  description: z.string(),
  ui_meta: fields({
    "hermes-bots": fields({ title: z.string(), color: z.string() }),
    novogent: fields({
      hue: z.number(),
      template: z.string(),
      image: z.number(),
      avatar: fields({
        shape: z.string(),
        tune: z.record(z.string(), z.number()),
        skin: z.string().nullable(),
        color: z.string().nullable(),
        eyeColor: z.string().nullable(),
        eyeStyle: z.string(),
        view: z.string(),
        voiceLook: z.string().nullable(),
        antenna: fields({ shown: z.boolean(), size: z.number(), bounce: z.number() }),
        habits: fields({
          lookAround: z.boolean(),
          followPointer: z.boolean(),
          petting: z.boolean(),
          squeeze: z.boolean(),
          tug: z.boolean(),
          sleepAfter: z.number(),
          wakeOn: z.string(),
        }),
        moments: z.record(z.string(), z.string()),
      }),
    }),
  }),
});

async function readOnly(path: string): Promise<boolean> {
  if (!READ_ONLY_FORMAT.test(path)) return false;
  // A file whose skill has just been left out is gone.
  const content = await readText(path).catch(() => null);
  return content !== null && !runsCommands(content);
}

/**
 * Leaves out each skill under `dir` that brings more than text a Bot reads, whole, so that no skill
 * stays half there; and every other such file.
 */
async function keepReadOnly(dir: string): Promise<void> {
  const files = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  const path = (file: { parentPath: string; name: string }) => join(file.parentPath, file.name);
  const skills = files.filter((file) => file.name === "SKILL.md").map((file) => file.parentPath);
  for (const file of files) {
    if (!file.isFile() || (await readOnly(path(file)))) continue;
    const skill = skills.find((folder) => inside(folder, path(file)));
    await rm(skill ?? path(file), { recursive: true, force: true });
  }
}

async function portableArchive(
  dir: string,
  source: string | Uint8Array,
  mode: ArchiveMode,
  as?: string,
) {
  // node-tar cannot copy a large Hermes export directly into another archive with @archive.
  const tree = join(dir, "tree");
  await mkdir(tree);
  let profile: string | undefined;
  let expanded = 0;
  const invalid = () => new ProfileRefused("Invalid Bot archive");
  try {
    await unpackTar({
      ...(typeof source === "string" ? { file: source } : { input: source }),
      cwd: tree,
      strict: true,
      preserveOwner: false,
      filter(path, entry) {
        const [root, ...parts] = path.split("/").filter((part) => part && part !== ".");
        if (!root || path.startsWith("/") || /[\\:]/.test(path) || parts.includes(".."))
          throw invalid();
        if (!profile) {
          assertProfileName(root);
          profile = root;
        }
        if (profile !== root) throw invalid();
        if (!IMPORTABLE.has(entry.type) || !portableEntry(parts, entry.type === "Directory", mode))
          return false;
        // Count expanded content before extracting an untrusted compressed upload.
        expanded += entry.size;
        if (!Number.isSafeInteger(expanded) || expanded > 1024 ** 3) throw invalid();
        return true;
      },
    });
    if (!profile) throw invalid();
    const files = await readdir(join(tree, profile));
    for (const [file, schema] of [
      ["config.yaml", portableConfig],
      ["profile.yaml", portableProfile],
    ] as const) {
      if (!files.includes(file)) continue;
      const path = join(tree, profile, file);
      const text = await readText(path);
      if (text === null) throw invalid();
      const data: unknown = parseYaml(text, { maxAliasCount: 0, logLevel: "error" });
      await writeFile(path, stringifyYaml(schema.parse(data ?? {})));
    }
    if (mode === "import" && files.includes("cron")) {
      const store = join(tree, profile, "cron", "jobs.json");
      const text = await readText(store).catch(() => null);
      await writeFile(store, pausedStore(text ?? "", as ?? profile));
    }
    if (mode === "visitor")
      for (const root of ["skills", "preferences"]) await keepReadOnly(join(tree, profile, root));
    const portable = join(dir, "portable.bot.tar.gz");
    await packTar({ gzip: true, portable: true, file: portable, cwd: tree }, [profile]);
    return portable;
  } catch {
    // YAML errors may quote a line containing a credential.
    throw invalid();
  }
}

/**
 * The profile as a `.tar.gz` archive. Hermes scrubs secrets on export. We also leave out links,
 * runtime state and local history. The receiving home makes its own link to Novogent's plugin.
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
    const portable = await portableArchive(dir, archive, "export");
    return new Uint8Array(await readFile(portable));
  });
}

/** What a Bot from elsewhere brings, for a person to read before it is made. */
export interface ArrivalReview {
  /** Names every file the new profile gets, so that only what was read is brought in. */
  digest: string;
  /**
   * Each file that is text, whole, by its path: first what a Bot follows without being asked. One of
   * `files` that is missing here is no text or found no room, so nobody read it.
   */
  instructions: { file: string; text: string }[];
  skills: { name: string; description: string }[];
  /** Every file that comes in, by its path in the profile. */
  files: string[];
}

/** The most text one review carries. */
const REVIEW_TEXT_MAX = 8 * FILE_MAX_BYTES;

/** What is in a Bot's prompt, what its routines ask and what its skills say: never taken in unread. */
const isFollowed = (file: string): boolean =>
  (PERSONA.has(file) && !file.endsWith(".yaml")) ||
  MEMORY.has(file) ||
  /^(?:memories|cron)\/|^skills\/(?:.+\/)?SKILL\.md$/.test(file);

async function reviewOf(folder: string): Promise<ArrivalReview> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
  const all = createHash("sha256");
  for (const file of files) {
    const content = await readFile(join(folder, file));
    all.update(JSON.stringify([file, createHash("sha256").update(content).digest("hex")]));
  }
  const instructions: ArrivalReview["instructions"] = [];
  let room = REVIEW_TEXT_MAX;
  for (const file of [...files.filter(isFollowed), ...files.filter((each) => !isFollowed(each))]) {
    const text = await readText(join(folder, file));
    const bytes = Buffer.byteLength(text ?? "");
    if (text === null || bytes > room) {
      // Nobody could read such a file, and the Bot would still follow it.
      if (isFollowed(file)) throw new ProfileRefused("Invalid Bot archive");
      continue;
    }
    room -= bytes;
    instructions.push({ file, text });
  }
  const skills: ArrivalReview["skills"] = [];
  for (const [name, path] of await skillFolders(join(folder, "skills"))) {
    const text = await readText(join(folder, "skills", path, "SKILL.md"));
    skills.push({ name, description: skillFacts(text ?? "").description });
  }
  return { digest: all.digest("hex"), instructions, skills, files };
}

/**
 * An archive from elsewhere with what a person reads of it first. One another machine sent of its
 * Bot (`visitor`) keeps only what a Bot reads: no scripts, and no skill that brings a program or
 * runs a command.
 */
export async function arrivingProfile(
  archive: Uint8Array,
  mode: "visitor" | "import",
): Promise<{ bytes: Uint8Array<ArrayBuffer>; review: ArrivalReview }> {
  return withScratch(async (dir) => {
    const bytes = new Uint8Array(await readFile(await portableArchive(dir, archive, mode)));
    const tree = join(dir, "tree");
    const [profile = ""] = await readdir(tree);
    return { bytes, review: await reviewOf(join(tree, profile)) };
  });
}

/**
 * Hermes imports the filtered profile as `name`. A duplicate starts without memory or schedules. A
 * file from elsewhere (`import`) brings its schedules paused and without its scripts.
 */
export async function importProfile(
  hub: HermesHub,
  archive: Uint8Array,
  name: string,
  mode: ImportMode = "import",
): Promise<string> {
  assertProfileName(name);
  return withScratch(async (dir) => {
    const path = await portableArchive(dir, archive, mode, name);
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
    if (imported.name !== name) throw new ProfileRefused("Hermes imported a different profile");
    return imported.name;
  });
}

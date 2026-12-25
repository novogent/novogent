import { grantMaker } from "@novogent/auth/bot-access";
import { defaultAvatar } from "@novogent/avatar";
import { profiles, type provision } from "@novogent/hermes";
import type { Database } from "@novogent/db";
import { trash } from "@novogent/db/schema/trash";
import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";
import type { z } from "zod";

import type { Access } from "../access/access";
import { unseen, type MakeStepper } from "../bot-making";
import type { Context } from "../context";
import { botStarters } from "../bot-record";
import { SETUP_SOUL } from "../bot-setup";
import { digest } from "../files/attachments";
import { rosterWatch } from "../live/roster";
import {
  BOT_FILE_MAX_BYTES,
  botDraftSchema,
  newProfileNameSchema,
  type BotDraftInput,
  type BotMakeStep,
  type BotSaved,
} from "../schemas/bots";
import { BindingError, type BoundProfile } from "./bindings";
import { joinCompany } from "./bots";
import { callerPlaceAway, containedPlace, placeAway } from "./command-place";
import { discoverBots, installationOf } from "./identity";
import { selectedHome, type CompanySource } from "./installations";
import { beginProfile, type editDraft } from "./profile-actions";
import { locateProfile, profileChanged, runProfile, showProfile } from "./profile-dispatch";
import { limitSendersOf } from "./sender-limits";
import { requireNoOtherComputer, requireOwnPlace } from "./work-place";

/** The company and the call that makes the Bot, whose person receives every right on it. */
export type Maker = CompanySource & Pick<Context, "session" | "bot"> & { access: Access };
type Destination = { home: string; profileName: string };
type Progress = { resumeId: string | undefined; created: (id: string) => Promise<void> };
type Creation =
  | { mode: "editor"; draft: BotDraftInput }
  | { mode: "chat"; draft: { name: string; hue: number } }
  /** `reviewed` is the digest `reviewArrival` gave with the text the owner read. */
  | {
      mode: "duplicate";
      draft: { botId: string; name: string; hue: number };
      reviewed?: string | undefined;
    }
  | { mode: "import"; bytes: Uint8Array; reviewed?: string | undefined };
export const MAKE_STEPS: readonly BotMakeStep[] = ["profile", "look", "model", "company", "finish"];
export const CHAT_MAKE_STEPS: readonly BotMakeStep[] = [
  "profile",
  "company",
  "look",
  "model",
  "finish",
];

export async function exportBot(source: CompanySource, id: string, signal?: AbortSignal) {
  const target = await locateProfile(source, id);
  const { name } = target.bot.profile;
  const file =
    target.kind === "remote"
      ? await target.home.download(target.bot, { door: "archive" }, signal)
      : { kind: "archive" as const, bytes: await profiles.exportProfile(target.hub, name) };
  if (file.kind !== "archive") throw new BindingError("mismatch");
  if (file.bytes.length > BOT_FILE_MAX_BYTES) throw new ORPCError("PAYLOAD_TOO_LARGE");
  await target.verify();
  return { name, bytes: file.bytes, original: target.bot };
}

export function makeBot(
  source: Maker,
  input: BotDraftInput & Destination,
  at: MakeStepper = unseen,
  progress?: Progress,
) {
  const { home, profileName, ...draft } = input;
  return provisionBot(
    source,
    { home, profileName },
    { mode: "editor", draft: botDraftSchema.parse(draft) },
    at,
    progress,
  );
}

async function arriving(bytes: Uint8Array, mode: "visitor" | "import") {
  return profiles.arrivingProfile(bytes, mode).catch((error: unknown) => {
    if (error instanceof profiles.ProfileRefused)
      throw new ORPCError("CONFLICT", { message: "This is no readable Bot." });
    throw error;
  });
}

/** A Bot from elsewhere, refused unless it is the one a person read (`reviewed`). */
async function readArrival(
  bytes: Uint8Array,
  mode: "visitor" | "import",
  reviewed: string | undefined,
) {
  if (reviewed === undefined)
    throw new ORPCError("CONFLICT", {
      message:
        "This Bot comes from elsewhere, so an owner reads what it brings in Novogent first and brings it in there.",
    });
  const arrived = await arriving(bytes, mode);
  if (arrived.review.digest !== reviewed)
    throw new ORPCError("CONFLICT", {
      message: "The Bot changed after it was read. Read it again before you bring it in.",
    });
  return arrived;
}

/** What a copy of another machine's Bot, or a Bot file, brings: the text a person reads first. */
export async function reviewArrival(
  source: CompanySource,
  from: { botId: string } | { bytes: Uint8Array },
  signal?: AbortSignal,
) {
  if ("bytes" in from) return (await arriving(from.bytes, "import")).review;
  return (await arriving((await exportBot(source, from.botId, signal)).bytes, "visitor")).review;
}

const creating = new WeakMap<object, Set<string>>();

/** Serialize by destination. A retry uses only the proof the destination saved, never a name match. */
export async function provisionBot(
  source: Maker,
  destination: Destination,
  creation: Creation,
  at: MakeStepper = unseen,
  progress?: Progress,
): Promise<BotSaved> {
  const busy = creating.get(source.db) ?? new Set<string>();
  const slot = JSON.stringify([destination.home, destination.profileName]);
  if (busy.has(slot)) throw new ORPCError("CONFLICT");
  creating.set(source.db, busy);
  busy.add(slot);
  try {
    return await create(source, destination, creation, at, progress);
  } finally {
    busy.delete(slot);
  }
}

/**
 * The profile name, or a numbered one while a deleted Bot that can still be restored has it: nobody
 * sees that Bot, so the caller cannot know the name is taken. A retry gets the same one.
 */
async function apartFromDeleted(db: Database, installationId: string, name: string) {
  const rows = await db
    .select({ id: trash.id, profile: trash.profile })
    .from(trash)
    .where(and(eq(trash.kind, "bot"), eq(trash.installationId, installationId)));
  const deleted = new Map(rows.map((row) => [row.profile, row.id]));
  let free = name;
  // The numbered one may be deleted by now too. A profile name has at most 64 characters.
  for (let id = deleted.get(free); id !== undefined; id = deleted.get(free)) {
    const number = `-${parseInt(id.slice(0, 6), 16)}`;
    free = newProfileNameSchema.parse(`${name.slice(0, 64 - number.length)}${number}`);
  }
  return free;
}

async function create(
  source: Maker,
  { home, profileName }: Destination,
  creation: Creation,
  at: MakeStepper,
  progress?: Progress,
): Promise<BotSaved> {
  at("profile");
  const target = await selectedHome(source, home);
  const installation =
    target.kind === "remote" ? target.bot.installationId : installationOf(target.hub);
  const name = await apartFromDeleted(source.db, installation, profileName);
  // A Bot made by a contained Bot, or copied from one, runs its commands no nearer than that one,
  // and one made by a person who is no owner never runs them on the server itself.
  const place =
    (await callerPlaceAway(source)) ??
    (creation.mode === "duplicate" ? await placeAway(source, creation.draft.botId) : null) ??
    (source.access.owner ? null : await containedPlace(source, target));
  if (target.kind === "remote") await requireNoOtherComputer(source.db);
  if (place) await requireOwnPlace(source.db, place);
  const key = digest(
    Buffer.from(
      JSON.stringify([
        installation,
        name,
        creation.mode,
        creation.mode === "import" ? digest(creation.bytes) : creation.draft,
        ...(place ? [place] : []),
      ]),
    ),
  );
  let resume: string | undefined;
  if (progress?.resumeId) {
    const existing = await locateProfile(source, progress.resumeId);
    resume = existing.bot.proof;
    if (existing.bot.installationId !== installation || existing.bot.profile.name !== name)
      throw new BindingError("changed");
  }
  let receipt: z.infer<typeof provision.receipt>;
  let original: BoundProfile | undefined;
  let lookDraft: z.infer<typeof editDraft> | undefined;
  if (creation.mode === "editor" || creation.mode === "chat") {
    const draft =
      creation.mode === "editor"
        ? creation.draft
        : { ...creation.draft, role: "", soul: SETUP_SOUL, template: null };
    const action = {
      op: "create" as const,
      key,
      name,
      role: draft.role,
      soul: draft.soul,
      ...(resume ? { resume } : {}),
      ...(place ? { place } : {}),
    };
    const result =
      target.kind === "remote"
        ? await target.home.profile(target.bot, action)
        : { op: action.op, receipt: await beginProfile(target.hub, action) };
    if (result.op !== "create") throw new BindingError("mismatch");
    receipt = result.receipt;
    lookDraft = draft;
  } else {
    let bytes: Uint8Array;
    const mode = creation.mode;
    if (creation.mode === "duplicate") {
      const { botId, name: displayName, hue } = creation.draft;
      const before = await locateProfile(source, botId);
      if (before.bot.installationId === installation) {
        await runProfile(source, botId, { op: "shareSkills" });
      }
      const exported = await exportBot(source, botId);
      if (exported.original.bindingId !== before.bot.bindingId) throw new BindingError("changed");
      original = exported.original;
      const bot = await showProfile(source, original);
      lookDraft = {
        name: displayName,
        hue,
        template: bot.template,
        role: bot.description,
        avatar: { ...bot.avatar, color: null },
        starters: botStarters(original.profile),
      };
      // Another machine wrote these bytes, so they come in only as somebody here read them.
      bytes =
        before.kind === "remote" && before.bot.installationId !== installation
          ? (await readArrival(exported.bytes, "visitor", creation.reviewed)).bytes
          : exported.bytes;
    } else bytes = creation.bytes;
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b)
      throw new ORPCError("BAD_REQUEST", { message: "Not a Bot file." });
    if (creation.mode === "import") await readArrival(bytes, "import", creation.reviewed);
    const fields = { name, key, mode, ...(place ? { place } : {}) };
    receipt =
      target.kind === "remote"
        ? await target.home.importProfile(target.bot, bytes, fields)
        : await beginProfile(target.hub, {
            ...fields,
            op: "open",
            bytes,
            size: bytes.length,
            hash: digest(bytes),
          });
  }
  await target.verify();
  const bots =
    target.kind === "remote"
      ? (await source.installations?.remoteRoster(installation))?.bots
      : await discoverBots(target.hub);
  const binding = bots?.find(
    (row) =>
      row.profile.name === name &&
      row.proof === receipt.proof &&
      row.installationId === installation,
  );
  if (!binding || (progress?.resumeId && progress.resumeId !== binding.botId))
    throw new BindingError("changed");
  const id = binding.botId;
  if (!progress?.resumeId) await progress?.created(id);
  const person = source.session?.user ?? source.bot?.person;
  if (person)
    await grantMaker(
      source.db,
      source.bot ? { kind: "bot", id: source.bot.profile } : { kind: "person", id: person.id },
      { userId: person.id, botId: id },
    );

  let look = receipt.look;
  const chat = creation.mode === "chat";
  for (const step of chat ? CHAT_MAKE_STEPS : MAKE_STEPS) {
    if (step === "profile" || step === "parts") continue;
    if (step !== "finish" && receipt.done.includes(step)) continue;
    at(step);
    const current = await locateProfile(source, id);
    if (current.bot.bindingId !== binding.bindingId) throw new BindingError("changed");
    if (step === "look") {
      if (lookDraft) {
        const draft = { ...lookDraft, avatar: lookDraft.avatar ?? defaultAvatar(id) };
        const { result } = await runProfile(source, id, { op: "look", draft, chat });
        if (result.op !== "look") throw new BindingError("mismatch");
        look = result.look;
      }
    } else if (step === "company") await joinCompany(source, binding, original);
    else await runProfile(source, id, { op: step });
    await runProfile(source, id, { op: "completed", key, step, look });
  }
  const final = await locateProfile(source, id);
  if (final.bot.bindingId !== binding.bindingId) throw new BindingError("changed");
  // The settings a copy or a file brings may let anyone the app reaches run everything.
  if (creation.mode === "duplicate" || creation.mode === "import")
    void limitSendersOf(source, id).catch(() => undefined);
  if (target.kind === "local") void rosterWatch(target.hub).created(id);
  profileChanged(source);
  return { bot: await showProfile(source, final.bot), look };
}

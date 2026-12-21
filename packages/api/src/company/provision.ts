import { grantMaker } from "@novogent/auth/bot-access";
import { defaultAvatar } from "@novogent/avatar";
import { profiles, type provision } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import type { z } from "zod";

import { unseen, type MakeStepper } from "../bot-making";
import type { Context } from "../context";
import { SETUP_SOUL } from "../bot-setup";
import { digest } from "../files/attachments";
import { rosterWatch } from "../live/roster";
import {
  BOT_FILE_MAX_BYTES,
  botDraftSchema,
  type BotDraftInput,
  type BotMakeStep,
  type BotSaved,
} from "../schemas/bots";
import { BindingError, type BoundProfile } from "./bindings";
import { joinCompany } from "./bots";
import { discoverBots, installationOf } from "./identity";
import { selectedHome, type CompanySource } from "./installations";
import { beginProfile, type editDraft } from "./profile-actions";
import { locateProfile, profileChanged, runProfile, showProfile } from "./profile-dispatch";

/** The company and the call that makes the Bot, whose person receives every right on it. */
export type Maker = CompanySource & Pick<Context, "session" | "bot">;
type Destination = { home: string; profileName: string };
type Progress = { resumeId: string | undefined; created: (id: string) => Promise<void> };
type Creation =
  | { mode: "editor"; draft: BotDraftInput }
  | { mode: "chat"; draft: { name: string; hue: number } }
  | { mode: "duplicate"; draft: { botId: string; name: string; hue: number } }
  | { mode: "import"; bytes: Uint8Array };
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

async function create(
  source: Maker,
  { home, profileName: name }: Destination,
  creation: Creation,
  at: MakeStepper,
  progress?: Progress,
): Promise<BotSaved> {
  at("profile");
  const target = await selectedHome(source, home);
  const installation =
    target.kind === "remote" ? target.bot.installationId : installationOf(target.hub);
  const key = digest(
    Buffer.from(
      JSON.stringify([
        installation,
        name,
        creation.mode,
        creation.mode === "import" ? digest(creation.bytes) : creation.draft,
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
      };
      bytes = exported.bytes;
    } else bytes = creation.bytes;
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b)
      throw new ORPCError("BAD_REQUEST", { message: "Not a Bot file." });
    const fields = { name, key, mode };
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
  if (target.kind === "local") void rosterWatch(target.hub).created(id);
  profileChanged(source);
  return { bot: await showProfile(source, final.bot), look };
}

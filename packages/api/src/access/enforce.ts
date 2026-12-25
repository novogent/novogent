import { ORPCError, type AnyProcedure } from "@orpc/server";

import { conversationFor } from "../company/conversations";
import { holdsSeat, requireRoom } from "../company/rooms";
import { sharedTopic } from "../company/shared";
import type { Context } from "../context";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import { GROUP_ID_PATTERN } from "../schemas/group-id";
import { accessOf, type Access } from "./access";
import type { AccessPolicy } from "./policies";
import { requireScreen } from "./reach";

const field = (input: unknown, name: string): unknown =>
  typeof input === "object" && input !== null ? Reflect.get(input, name) : undefined;

/**
 * The Bots `input` names at `name`: one ID or a list of them. The input is not validated yet, so
 * anything else, a missing one included, is refused here rather than read as naming nobody.
 */
function named(input: unknown, name: string): string[] {
  const value = field(input, name);
  const all: unknown[] = Array.isArray(value) ? value : [value];
  return all.map((id) => {
    if (typeof id === "string" && COMPANY_BOT_ID.test(id)) return id;
    throw new ORPCError("BAD_REQUEST", { message: "Invalid Bot ID" });
  });
}

function check(policy: AccessPolicy, access: Access, input: unknown): void {
  switch (policy.rule) {
    case "bot":
      for (const at of policy.at)
        for (const botId of named(input, at)) access.require(botId, policy.need);
      return;
    case "chat":
      for (const botId of named(input, "botId")) access.require(botId, "talk");
      return;
    case "owner":
      if (!access.owner)
        throw new ORPCError("FORBIDDEN", access.away ? { message: FROM_AWAY } : undefined);
      return;
    case "permitted":
      if (!access.allows(policy.permission))
        throw new ORPCError("FORBIDDEN", access.away ? { message: FROM_AWAY } : undefined);
      return;
    default:
      // A filtered handler reads `context.access` itself.
      return;
  }
}

/**
 * Points the call at the caller's own conversation before anything reads its input: their main one
 * when it names no topic, a topic of theirs, or one they take part in with others.
 */
async function openOwn(context: Context, access: Access, input: unknown): Promise<void> {
  const topic = field(input, "topic") ?? null;
  if (topic !== null && typeof topic !== "string")
    throw new ORPCError("BAD_REQUEST", { message: "Invalid topic" });
  const person = access.requirePerson();
  for (const botId of named(input, "botId")) {
    if (topic !== null && (await sharedTopic(context.db, access, botId, topic))) continue;
    // Somebody who only shares the Bot has no other topic there could be.
    if (topic !== null && !access.may(botId, "message") && access.may(botId, "share"))
      throw new ORPCError("NOT_FOUND", { message: "No such topic." });
    access.require(botId, "message");
    Reflect.set(
      Object(input),
      "topic",
      (await conversationFor(context, botId, person.id, topic)) ?? undefined,
    );
  }
}

/** Refuses a group the caller takes no part in, in the words of one that does not exist. */
async function openGroup(context: Context, access: Access, input: unknown): Promise<void> {
  const groupId = field(input, "groupId");
  if (typeof groupId !== "string" || !GROUP_ID_PATTERN.test(groupId))
    throw new ORPCError("BAD_REQUEST", { message: "Invalid group" });
  await requireRoom({ ...context, access }, groupId);
}

/** A Bot's refusal in a turn no person, routine or card on record stands behind. */
export const NOBODY_ASKED =
  "Nobody's request stands behind this turn, so it only reads about you. A person asks for this in your chat, or saves the routine or card it belongs to again.";

/** A Bot's refusal of an owner's action while it runs on another enrolled computer. */
export const FROM_AWAY =
  "You run on another computer than the company's own, so nothing that only an owner changes goes through you. The owner does it in Novogent, or asks a Bot on the company's own computer.";

/** The call's caller as they stand now; `access` is null only for a public procedure. */
export interface Decided {
  access: Access | null;
  session: Context["session"];
  bot?: Context["bot"];
}

/**
 * Decides whether `context`'s caller may run `procedure` with `input`, before the input reaches any
 * handler. The account comes back as it stands now, because a socket outlives the sign-in that
 * opened it. A procedure without a policy is refused to everyone.
 */
export async function enforceAccess(
  context: Context,
  procedure: AnyProcedure,
  input: unknown,
): Promise<Decided> {
  // The table's module imports every router, and every router imports the builder that calls this.
  const { policyOf, readsUnasked } = await import("./registry");
  const policy = policyOf(procedure);
  if (!policy) throw new ORPCError("FORBIDDEN", { message: "This action has no access policy." });
  const { session, bot } = context;
  if (policy.rule === "public") return { access: null, session, bot };
  const access = await accessOf(context);
  if (!access) throw new ORPCError("UNAUTHORIZED");
  const seated = policy.rule === "seat" && (await holdsSeat(context, field(input, "groupId")));
  if (access.unasked && !seated && !readsUnasked(procedure))
    throw new ORPCError("FORBIDDEN", { message: NOBODY_ASKED });
  check(policy, access, input);
  if (policy.rule === "chat") await openOwn(context, access, input);
  if (policy.rule === "group" || (policy.rule === "seat" && !seated))
    await openGroup(context, access, input);
  if (policy.rule === "screen")
    for (const botId of named(input, "botId")) await requireScreen(context.db, access, botId);
  const { person } = access;
  return {
    access,
    session: session && person ? { ...session, user: person } : null,
    bot: bot && { ...bot, person },
  };
}

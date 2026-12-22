import { BindingError } from "./company/bindings";
import { recheckMain } from "./company/conversations";
import { NoSuchBot, NoSuchTopic } from "@novogent/hermes";
import { ORPCError, os } from "@orpc/server";

import type { Access } from "./access/access";
import { enforceAccess, type Decided } from "./access/enforce";
import { whileAllowed } from "./live/while-allowed";

import type { Actor } from "@novogent/db/audit";
import type { Context, Person } from "./context";

export const o = os.$context<Context>();

/** A Bot's refusal for what only a person may ask for, worded for the Bot that reads it. */
const NEEDS_A_PERSON =
  "This belongs to a person, or removes what nobody can bring back: it is done only while a person's own message asks you to.";

/**
 * A call naming a Bot whose Hermes profile is gone, or a topic that is not one of the Bot's,
 * answers as missing, not as a server failure.
 */
const missingBot = o.middleware(async ({ context, next }, input) => {
  try {
    return await next();
  } catch (error) {
    if (error instanceof BindingError) {
      switch (error.reason) {
        case "unknown":
          throw new ORPCError("NOT_FOUND", { cause: error });
        case "removed":
          throw new ORPCError("GONE", { status: 410, cause: error });
        case "unsupported":
          throw new ORPCError("NOT_IMPLEMENTED", { status: 501, cause: error });
        case "unreachable":
          throw new ORPCError("SERVICE_UNAVAILABLE", { cause: error });
        default:
          throw new ORPCError("CONFLICT", { cause: error });
      }
    }
    if (error instanceof NoSuchBot) {
      throw new ORPCError("NOT_FOUND", { message: "No such Bot.", cause: error });
    }
    if (error instanceof NoSuchTopic) {
      const person = context.bot ? context.bot.person : context.session?.user;
      const botId = typeof input === "object" && input !== null && Reflect.get(input, "botId");
      if (person && typeof botId === "string") recheckMain(context, botId, person.id);
      throw new ORPCError("NOT_FOUND", { message: "No such topic.", cause: error });
    }
    throw error;
  }
});

/**
 * Decides every call by its policy before its handler or its input's schema runs, and hands the
 * account on as it stands now rather than as the sign-in that opened a socket held it. A stream is
 * decided again whenever anyone's access changes.
 */
const decideAccess = o.middleware(async ({ context, procedure, next }, input) => {
  const decide = () => enforceAccess(context, procedure, input);
  const result = await next({ context: await decide() });
  const { output } = result;
  return isStream(output)
    ? { ...result, output: whileAllowed(context.db, decide, output) }
    : result;
});

const isStream = (output: unknown): output is AsyncIterable<unknown> =>
  typeof output === "object" && output !== null && Symbol.asyncIterator in output;

export const publicProcedure = o.use(missingBot).use(decideAccess);

/** Who makes a change through a procedure: a person, or a Bot by its company ID. */
export type CallerActor = Extract<Actor, { kind: "person" | "bot" }>;

/** Who a call acts for: a signed-in person, or a Bot with the person whose message started its turn. */
function callerOf(context: Context): { person: Person | null; actor: CallerActor } | null {
  if (context.bot)
    return { person: context.bot.person, actor: { kind: "bot", id: context.bot.profile } };
  const user = context.session?.user;
  return user ? { person: user, actor: { kind: "person", id: user.id } } : null;
}

/** What an authenticated call carries; named so the emitted type of every procedure stays short. */
export interface Caller {
  person: Person | null;
  actor: CallerActor;
  access: Access;
}

const requireAuth = os.$context<Context & Decided>().middleware(async ({ context, next }) => {
  const caller = callerOf(context);
  const { access } = context;
  if (!caller || !access) throw new ORPCError("UNAUTHORIZED");
  const known: Caller = { ...caller, access };
  return next({ context: known });
});

/**
 * A signed-in person or a Bot. `person` is null only for a Bot whose turn no person started (a
 * routine, a card, another Bot), whatever rights its work gives it; changes are recorded under
 * `actor`.
 */
export const protectedProcedure = publicProcedure.use(requireAuth);

const requirePerson = o.middleware(async ({ context, next }) => {
  const person = callerOf(context)?.person;
  if (!person) throw new ORPCError("FORBIDDEN", { message: NEEDS_A_PERSON });
  return next({ context: { person } });
});

/**
 * For what belongs to a person, is done in their name or removes what nobody can bring back (a Bot
 * with its chat and memory): the signed-in person, or the person a Bot acts for. A Bot's turn that
 * no person started is refused.
 */
export const personProcedure = protectedProcedure.use(requirePerson);

const requireSuperadmin = o.middleware(async ({ context, next }) => {
  if (callerOf(context)?.person?.superadmin !== true) throw new ORPCError("FORBIDDEN");
  return next();
});

/**
 * For the installation's owners only (its first account and whoever an owner made one): they
 * manage who else may create an account. A Bot gets through only while an owner's message started
 * its turn.
 */
export const superadminProcedure = personProcedure.use(requireSuperadmin);

const requireSignedIn = o.middleware(async ({ context, next }) => {
  if (!context.session?.user) throw new ORPCError("UNAUTHORIZED");
  return next({ context: { session: context.session } });
});

/** For what decides who may do what: an owner on their own device, never a Bot acting for one. */
export const signedInOwnerProcedure = superadminProcedure.use(requireSignedIn);

/** The name a change is signed with where Hermes keeps a name: the person's, or the Bot's profile. */
export function signature(context: { person: Person | null; actor: CallerActor }): string {
  return context.actor.kind === "bot"
    ? context.actor.id
    : (context.person?.name ?? context.actor.id);
}

/** For what holds a person's own sign-in (a device, a live stream of their screen); never a Bot. */
export const signedInProcedure = protectedProcedure.use(requireSignedIn);

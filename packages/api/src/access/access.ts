import {
  hasAnyRight,
  NO_RIGHTS,
  readAccess,
  type BotRight,
  type BotRights,
} from "@novogent/auth/bot-access";
import { user } from "@novogent/db/schema/auth";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import type { Context, Person } from "../context";

// The one answer to whether a caller may do something with a Bot (ADR-029). It is read from the
// database for every call, because a socket outlives the sign-in that opened it.

/**
 * What a rule asks for on a Bot: one right; `talk`, a conversation with it alone or with others; or
 * `see`, any right, which is what makes a Bot visible.
 */
export type BotNeed = BotRight | "talk" | "see";

/** The answer for a Bot the caller may not know of: the same as for a Bot that does not exist. */
export const noSuchBot = () => new ORPCError("NOT_FOUND", { message: "No such Bot." });

const notAllowed = () =>
  new ORPCError("FORBIDDEN", { message: "Your access to this Bot does not cover this." });

const NO_CHAT =
  "A conversation belongs to the person in it, so work that runs without them opens none.";

export class Access {
  constructor(
    /** The person the call acts for, as their account stands now; null when nobody asked. */
    readonly person: Person | null,
    /** The Bot that makes the call, by company ID; null for a person's own call. */
    readonly actingBot: string | null,
    private readonly rights: ReadonlyMap<string, BotRights>,
    /** Nobody stands behind the call, so it only reads (`unasked.ts`). */
    readonly unasked: boolean = false,
  ) {}

  get owner(): boolean {
    return this.person?.superadmin === true;
  }

  may(botId: string, need: BotNeed): boolean {
    const rights = this.rights.get(botId);
    if (rights === undefined) return false;
    if (need === "see") return hasAnyRight(rights);
    return need === "talk" ? rights.message || rights.share : rights[need];
  }

  /** Everything the caller may do on the Bot. */
  on(botId: string): BotRights {
    return this.rights.get(botId) ?? NO_RIGHTS;
  }

  sees(botId: string): boolean {
    return this.may(botId, "see");
  }

  /** Whether a member of the organization may be named to the caller: a person always, a Bot when seen. */
  seesMember(key: string): boolean {
    return !key.startsWith("bot:") || this.sees(key.slice("bot:".length));
  }

  /**
   * The same rights for a turn the person is not in: a routine or a card acts on the Bots they may
   * use, and neither as an owner nor in their name.
   */
  unattended(): Access {
    return new Access(null, this.actingBot, this.rights);
  }

  /** The person whose own conversations the call may open; work nobody sits in has none. */
  requirePerson(): Person {
    if (!this.person) throw new ORPCError("FORBIDDEN", { message: NO_CHAT });
    return this.person;
  }

  /** The active Bots the caller has `need` on. */
  bots(need: BotNeed): Set<string> {
    return new Set([...this.rights.keys()].filter((botId) => this.may(botId, need)));
  }

  /** Refuses the call: a Bot that is not visible reads as no Bot, a visible one names the refusal. */
  require(botId: string, need: BotNeed): void {
    if (!this.sees(botId)) throw noSuchBot();
    if (!this.may(botId, need)) throw notAllowed();
  }
}

/**
 * What an owner may do beyond their own grants. Managing every Bot keeps a Bot nobody was given
 * reachable; it opens no conversation, because only `message` and `share` do that.
 */
const asOwner = (rights: BotRights): BotRights => ({ ...rights, manage: true });

/** A Bot whose turn nobody asked for works on itself alone: its own work and its own settings. */
const ON_ITS_OWN: BotRights = { message: false, share: false, assign: true, manage: true };

type Source = Pick<Context, "db">;

/** The account as it stands now, or null once it is gone. */
export async function currentPerson(source: Source, userId: string): Promise<Person | null> {
  const [found] = await source.db.select().from(user).where(eq(user.id, userId)).limit(1);
  return found ?? null;
}

/**
 * What the person `userId` may do now, through the Bot `actingBot` when one acts for them. A person
 * without an account may do nothing.
 */
export async function accessFor(
  source: Source,
  userId: string,
  actingBot: string | null = null,
): Promise<Access> {
  const person = await currentPerson(source, userId);
  const own = await readAccess(source.db, person?.id ?? null);
  const rights =
    person?.superadmin === true
      ? new Map([...own].map(([botId, held]) => [botId, asOwner(held)]))
      : own;
  return new Access(person, actingBot, rights);
}

/**
 * What the caller of a procedure may do now; null for a visitor who is not signed in. A Bot has the
 * rights of the person whose message started its turn, while that person may still talk with it. A
 * routine or a card has those of the person it runs for, while they may still give the Bot work, and
 * a turn in a conversation several people read those of its writer, without opening anything of
 * theirs to the others.
 */
export async function accessOf(context: Context): Promise<Access | null> {
  const { bot } = context;
  if (!bot) {
    const id = context.session?.user.id;
    if (!id) return null;
    const access = await accessFor(context, id);
    return access.person ? access : null;
  }
  if (!bot.person && bot.work) {
    const access = await accessFor(context, bot.work.userId, bot.profile);
    if (!access.person || !access.may(bot.profile, bot.work.shared ? "share" : "assign"))
      throw notAllowed();
    return access.unattended();
  }
  if (!bot.person) {
    const known = await readAccess(context.db, null);
    const own = known.has(bot.profile) ? ([[bot.profile, ON_ITS_OWN]] as const) : [];
    return new Access(null, bot.profile, new Map(own), true);
  }
  const access = await accessFor(context, bot.person.id, bot.profile);
  if (!access.may(bot.profile, "talk")) throw notAllowed();
  return access;
}

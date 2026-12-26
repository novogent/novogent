import {
  ALL_RIGHTS,
  hasAnyRight,
  NO_RIGHTS,
  readAccess,
  type BotRight,
  type BotRights,
} from "@novogent/auth/bot-access";
import {
  NO_PERMISSIONS,
  openAccount,
  permissionsOf,
  type Permission,
  type Permissions,
} from "@novogent/auth/people";
import { user } from "@novogent/db/schema/auth";
import { botBinding, hermesInstallation } from "@novogent/db/schema/installations";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";

import type { BotCaller, Context, Person } from "../context";

// The one answer to whether a caller may do something with a Bot (ADR-029). It is read from the
// database for every call, because a socket outlives the sign-in that opened it.

/**
 * What a rule asks for on a Bot: one right; `talk`, a conversation with it alone or with others; or
 * `see`, any right, which is what makes a Bot visible.
 */
export type BotNeed = BotRight | "talk" | "see";

/** The answer for a Bot the caller may not know of: the same as for a Bot that does not exist. */
export const noSuchBot = () => new ORPCError("NOT_FOUND", { message: "No such Bot." });

export const notAllowed = () =>
  new ORPCError("FORBIDDEN", { message: "Your access to this Bot does not cover this." });

const NO_CHAT =
  "A conversation belongs to the person in it, so work that runs without them opens none.";

export class Access {
  constructor(
    /** The person the call acts for, as their account stands now; null when nobody asked. */
    readonly person: Person | null,
    /** The Bot that makes the call, by company ID; null for a person's own call. */
    readonly actingBot: string | null,
    /** What the caller was given by name on each active Bot. */
    private readonly grants: ReadonlyMap<string, BotRights>,
    /** Nobody stands behind the call, so it only reads (`unasked.ts`). */
    readonly unasked: boolean = false,
    /** The Bot runs on another computer than the company's, so the call reaches that one's Bots. */
    readonly away: boolean = false,
    /**
     * An owner has every right on every Bot beyond their own grants. It opens nobody else's
     * conversation, because a right never does (`company/conversations.ts`).
     */
    private readonly holdsAll: boolean = person?.superadmin === true,
    /** What the person was given in the company beside their Bots. */
    private readonly permissions: Permissions = NO_PERMISSIONS,
  ) {}

  get owner(): boolean {
    return this.person?.superadmin === true;
  }

  /**
   * Whether the call may do `permission` in the company: an owner, or whoever was given it, on the
   * company's own computer. A routine or a card carries `files` alone (`unattended`), and a shared
   * topic none.
   */
  allows(permission: Permission): boolean {
    return this.owner || (!this.away && this.permissions[permission]);
  }

  may(botId: string, need: BotNeed): boolean {
    const rights = this.on(botId);
    if (need === "see") return hasAnyRight(rights);
    return need === "talk" ? rights.message || rights.share : rights[need];
  }

  /** Everything the caller may do on the Bot. */
  on(botId: string): BotRights {
    const rights = this.grants.get(botId);
    if (rights === undefined) return NO_RIGHTS;
    return this.holdsAll ? ALL_RIGHTS : rights;
  }

  /**
   * Whether the caller works with the Bot by a right on record. An owner has every right on every
   * Bot, but hears only from those they use, so a colleague's Bot does not fill their phone.
   */
  uses(botId: string): boolean {
    const rights = this.grants.get(botId);
    return rights !== undefined && (rights.message || rights.assign);
  }

  sees(botId: string): boolean {
    return this.may(botId, "see");
  }

  /** Whether a member of the organization may be named to the caller: a person always, a Bot when seen. */
  seesMember(key: string): boolean {
    return !key.startsWith("bot:") || this.sees(key.slice("bot:".length));
  }

  /**
   * The person's rights for work they set and are not there for, a routine or a card: an owner's
   * work reaches every Bot as they do, and is neither an owner nor speaks in their name. It uses the
   * working folder as they may, because a change there is undone; money, Bots and invitations are not
   * carried.
   */
  unattended(): Access {
    const permissions = { ...NO_PERMISSIONS, files: this.allows("files") };
    return new Access(
      null,
      this.actingBot,
      this.grants,
      false,
      this.away,
      this.holdsAll,
      permissions,
    );
  }

  /** The rights the person was given by name alone, for a turn others put words into or read. */
  byName(): Access {
    return new Access(null, this.actingBot, this.grants, false, this.away);
  }

  /** The same without `manage`, for work whose words somebody outside may have written. */
  fromOutside(): Access {
    const grants = new Map(
      [...this.grants].map(([botId, rights]) => [botId, { ...rights, manage: false }] as const),
    );
    return new Access(null, this.actingBot, grants, false, this.away);
  }

  /**
   * An owner, or work an owner set themselves, on the company's own computer. It may change what
   * every Bot reads and an undo brings back; the rest of what is an owner's asks for `owner`.
   */
  get ownersWork(): boolean {
    return this.holdsAll && !this.away;
  }

  /**
   * The same rights on `bots` alone, those of the computer the acting Bot runs on, and never as an
   * owner: that computer says itself which turn runs, and an owner's rights reach the whole company.
   */
  within(bots: ReadonlySet<string>): Access {
    const grants = new Map([...this.grants].filter(([botId]) => bots.has(botId)));
    const person = this.person && { ...this.person, superadmin: null };
    return new Access(person, this.actingBot, grants, this.unasked, true, this.holdsAll);
  }

  /** The person whose own conversations the call may open; work nobody sits in has none. */
  requirePerson(): Person {
    if (!this.person) throw new ORPCError("FORBIDDEN", { message: NO_CHAT });
    return this.person;
  }

  /** The active Bots the caller has `need` on. */
  bots(need: BotNeed): Set<string> {
    return new Set([...this.grants.keys()].filter((botId) => this.may(botId, need)));
  }

  /** Refuses the call: a Bot that is not visible reads as no Bot, a visible one names the refusal. */
  require(botId: string, need: BotNeed): void {
    if (!this.sees(botId)) throw noSuchBot();
    if (!this.may(botId, need)) throw notAllowed();
  }
}

/**
 * A Bot whose turn nobody asked for reads its own settings (`unasked.ts`) and nothing else. It has
 * no `assign`, on itself either: work it started would run later, for nobody.
 */
const ON_ITS_OWN: BotRights = { message: false, share: false, assign: false, manage: true };

type Source = Pick<Context, "db">;

/**
 * The Bots a turn of `botId` may reach: null for every Bot, when the company's own Hermes runs it,
 * and otherwise those of the computer it runs on (another enrolled home, whose word the company has
 * for which turn, routine or card is running).
 */
async function reachOf({ db }: Source, botId: string): Promise<ReadonlySet<string> | null> {
  const [home] = await db
    .select({ id: hermesInstallation.id, primary: hermesInstallation.primary })
    .from(botBinding)
    .innerJoin(hermesInstallation, eq(hermesInstallation.id, botBinding.installationId))
    .where(and(eq(botBinding.botId, botId), isNull(botBinding.retiredAt)));
  if (!home || home.primary) return null;
  const bots = await db
    .select({ botId: botBinding.botId })
    .from(botBinding)
    .where(and(eq(botBinding.installationId, home.id), isNull(botBinding.retiredAt)));
  return new Set(bots.map((bot) => bot.botId));
}

/** The account as it stands now, or null once it is gone or closed. */
export async function currentPerson(source: Source, userId: string): Promise<Person | null> {
  const [found] = await source.db
    .select()
    .from(user)
    .where(and(eq(user.id, userId), openAccount))
    .limit(1);
  return found ?? null;
}

/**
 * What the person `userId` may do now, through the Bot `actingBot` when one acts for them. A person
 * without an open account may do nothing.
 */
export async function accessFor(
  source: Source,
  userId: string,
  actingBot: string | null = null,
): Promise<Access> {
  const person = await currentPerson(source, userId);
  const [grants, permissions] = await Promise.all([
    readAccess(source.db, person?.id ?? null),
    person ? permissionsOf(source.db, person.id) : NO_PERMISSIONS,
  ]);
  return new Access(
    person,
    actingBot,
    grants,
    false,
    false,
    person?.superadmin === true,
    permissions,
  );
}

/**
 * What the caller of a procedure may do now; null for a visitor who is not signed in. A Bot has the
 * rights of the person whose message started its turn, while that person may still talk with it. A
 * routine or a card has those of the person it runs for, while they may still give the Bot work, and
 * a turn in a conversation several people read those its writer was given by name, without opening
 * anything of theirs to the others. A Bot on another computer has them on the Bots of that computer alone.
 */
export async function accessOf(
  context: Pick<Context, "db" | "session" | "bot">,
): Promise<Access | null> {
  const { bot } = context;
  if (!bot) {
    const id = context.session?.user.id;
    if (!id) return null;
    const access = await accessFor(context, id);
    return access.person ? access : null;
  }
  const access = await botAccess(context, bot);
  const reach = await reachOf(context, bot.profile);
  return reach ? access.within(reach) : access;
}

/**
 * The access of a call that has just read the Bots of the computers. That read enrolls the Bots it
 * finds and gives them to a sole owner, which the access read before the call does not know.
 */
export async function accessAfterRoster(
  context: Pick<Context, "db" | "session" | "bot"> & { access: Access },
): Promise<Access> {
  return (await accessOf(context)) ?? context.access;
}

/** What the person or the work behind a Bot's turn opens, wherever that Bot runs. */
async function botAccess(source: Source, bot: BotCaller): Promise<Access> {
  if (!bot.person && bot.work) {
    const access = await accessFor(source, bot.work.userId, bot.profile);
    if (!access.person || !access.may(bot.profile, bot.work.shared ? "share" : "assign"))
      throw notAllowed();
    if (bot.work.outside) return access.fromOutside();
    return bot.work.shared ? access.byName() : access.unattended();
  }
  if (!bot.person) {
    const known = await readAccess(source.db, null);
    const own = known.has(bot.profile) ? ([[bot.profile, ON_ITS_OWN]] as const) : [];
    return new Access(null, bot.profile, new Map(own), true);
  }
  const access = await accessFor(source, bot.person.id, bot.profile);
  if (!access.may(bot.profile, "talk")) throw notAllowed();
  return access;
}

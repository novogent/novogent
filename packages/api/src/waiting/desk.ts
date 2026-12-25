import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
import { botAction } from "@novogent/db/schema/actions";
import { user } from "@novogent/db/schema/auth";
import { backupReply } from "@novogent/db/schema/backup-replies";
import { carryOn } from "@novogent/db/schema/carry-on";
import { routineRhythm } from "@novogent/db/schema/routines";
import {
  connectionState,
  hostedAccount,
  hostedRead,
  repair,
  routineWatch,
  workHold,
  type FailedRoutine,
} from "@novogent/db/schema/waiting";
import { workUsage } from "@novogent/db/schema/work-usage";
import type { routines as hermesRoutines, signInEnds } from "@novogent/hermes";
import { and, asc, eq, gt, gte, isNotNull, isNull, lte, ne, or } from "drizzle-orm";

import { BindingError } from "../company/bindings";
import type { BotPlan } from "../company/budget-actions";
import { CompanyDesk } from "../company/desk";
import type { BotAccount } from "../company/health-actions";
import { SIGN_IN_WARNING_MS } from "../schemas/accounts";
import type { HostedApps, HostedSignIn } from "../schemas/hosted-apps";
import type { NoteFact } from "../schemas/notifications";
import type { Repair, RepairCheck } from "../schemas/repairs";
import type { Routine } from "../schemas/routines";
import {
  appUse,
  asksNow,
  noteAccounts,
  noteRemoved,
  noteSignedIn,
  routineSources,
  waitsForAnswer,
  type AccountStand,
} from "./app-accounts";
import {
  accountCause,
  appOf,
  appSource,
  failedService,
  failureCause,
  readSources,
  WEB,
  type AccountCause,
} from "./causes";
import { holdAt, type HoldRow, type RepairRow } from "./holds";
import {
  AWAY_MS,
  isLeft,
  leftOut,
  maySlow,
  onlyReported,
  readReadings,
  rhythmAt,
  startOver,
  timesToLeaveOut,
  type Readings,
  type RhythmRow,
} from "./rhythm";

// Work that cannot succeed waits instead of failing again and again (ADR-004: each wait has a record
// and one press ends it). An AI account, a connection or an everyday app that is out is one repair,
// told once; the routines and cards that need it are switched off and parked, and released when it
// works again. A routine that keeps failing for one cause is paused, and one whose results nobody
// reads leaves times out until somebody does. What cannot be read never holds anything.

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** How often the work is looked at, and how often the connections and accounts are read. */
const LOOK_EVERY_MS = MINUTE_MS;
const READ_EVERY_MS = 5 * MINUTE_MS;
/** How often the ends of the sign-ins are read while none is near; else with the accounts. */
const ENDS_EVERY_MS = 60 * MINUTE_MS;
/** Nobody is warned over a service no Bot used for this long and no routine needs. */
const UNUSED_MS = 14 * DAY_MS;
/** A repair nobody made is told once more after this long, and then only shown. */
const ASK_AGAIN_MS = 3 * DAY_MS;
/** A service that does not answer is a person's matter only after this long. */
const DOWN_MS = DAY_MS;
/** Hermes needs a moment to use a new sign-in; until then it still reports the old state. */
const SETTLE_MS = 2 * MINUTE_MS;
/** How long a sign-in to an app that a person began is followed; Hermes ends it a little earlier. */
const SIGN_IN_MS = 11 * MINUTE_MS;
/** How late the record of a Bot's call may arrive. */
const RECORD_MS = 10 * MINUTE_MS;
/** How long a run that ended may take to have its history. */
const HISTORY_MS = 10 * MINUTE_MS;
/** Failures of one cause in a row before a routine is paused. */
export const EQUAL_FAILURES = 5;
/** Looks at an app in a row that failed before a routine that waits for it is paused. */
const FAILED_LOOKS = 3;
/** How long a repaired item still offers to run what failed. */
const OFFER_MS = DAY_MS;

const PARKED = "Waiting for its Bot's AI account, which a person has to put right.";
const PARKED_LIMIT = "Waiting for room under the owners' limit on work without a person.";

/** The Bots whose unattended work waits for the owners' limit, each with when it may go on. */
export interface Allowance {
  since: number;
  bots: ReadonlyMap<string, Date | null>;
}
const ROOM: Allowance = { since: 0, bots: new Map() };

type CronRun = hermesRoutines.CronRun;

/** A sign-in to an everyday app that an owner began. */
export interface AppSignIn {
  botId: string;
  app: string;
  operationId: string;
  /** The account Hermes makes for it, once known, and the one it signs in again. */
  accountId: string | null;
  again: string | null;
  userId: string;
}

/** The routine, or its Bot, does not exist any more. */
export class RoutineGone extends Error {
  override name = "RoutineGone";
}

/** What the desk reads and does in Hermes. Every call throws while the Bot is out of reach. */
export interface WaitingSources {
  db: Database;
  routines(): Promise<{ routines: Routine[]; offline: string[] }>;
  /** The Bots within reach, by company ID. */
  bots(): Promise<string[]>;
  installation(botId: string): Promise<string>;
  /** The routine's newest run that started, and whether it found nothing; null when it has none. */
  latest(botId: string, routineId: string): Promise<(CronRun & { quiet?: boolean }) | null>;
  account(botId: string): Promise<BotAccount | null>;
  tryAccount(botId: string, service: string, model: string): Promise<RepairCheck | "busy">;
  /** When the sign-ins to these services end on the Bot's computer; without a date, not listed. */
  signInEnds(botId: string, services: string[]): Promise<signInEnds.SignInEnd[]>;
  connections(
    botId: string,
  ): Promise<{ name: string; state: "ok" | "signIn" | "down" | "off" | "unknown" }[]>;
  tryConnection(botId: string, name: string): Promise<RepairCheck>;
  /** The accounts of the Bot's home at the apps' service, one request there; null without apps. */
  appAccounts(botId: string): Promise<AccountStand[] | null>;
  appSignIn(botId: string, signIn: AppSignIn): Promise<HostedSignIn>;
  plan(botId: string): Promise<BotPlan | null>;
  allowance(): Promise<Allowance>;
  /** The starts refused since then, by `<bot>\n<kind>\n<work>`. */
  refusedSince(since: number): Promise<Map<string, Date>>;
  /** Whether nothing else holds the Bot: a pause, its budget or its plan's reserve. */
  mayStart(botId: string): Promise<boolean>;
  setRoutine(botId: string, id: string, on: boolean, skipMissed?: boolean): Promise<void>;
  runNow(botId: string, id: string): Promise<void>;
  waitingCards(botId: string): Promise<string[]>;
  park(botId: string, card: string, reason: string): Promise<boolean>;
  /** Releases a card unless something else holds it too. */
  release(botId: string, card: string): Promise<void>;
  tell(eventId: string, fact: Extract<NoteFact, { kind: "repair" | "routineFailed" }>): void;
  botName(botId: string): Promise<string>;
  log(line: string): void;
  now?: () => number;
}

/** An account that is out now; one whose sign-in only ends soon holds nothing. */
const accountOut = ({ kind, cause }: RepairRow) => kind === "account" && cause !== "ending";

const routineKey = (botId: string, id: string) => `${botId}\n${id}`;
const connectionRepair = (botId: string, name: string) => `connection:${botId}:${name}`;
const appRepair = (installationId: string, app: string) => `app:${installationId}:${app}`;

/** Whether the routine runs more often than once an hour. */
const oftenThanHourly = ({ schedule, nextRunAt, lastRun }: Routine) =>
  schedule.kind === "every"
    ? schedule.minutes < 60
    : nextRunAt !== null && lastRun !== null && nextRunAt - lastRun.at < 60 * MINUTE_MS;

export class RepairDesk extends CompanyDesk {
  private tail: Promise<unknown> = Promise.resolve();
  private next = 0;
  private connectionsRead = 0;
  private endsRead = 0;
  private readonly accounts = new Map<string, { at: number; account: BotAccount | null }>();
  /** When each home was last asked for its apps' accounts, also in vain. */
  private readonly appsAsked = new Map<string, number>();
  /** When each Bot last used an app with success, and until when the record of it was read. */
  private readonly appsUsed = new Map<string, number>();
  private appUseRead = 0;
  private readonly signIns = new Map<
    string,
    { signIn: AppSignIn; until: number; /** One person alone began it. */ alone: boolean }
  >();

  constructor(private readonly sources: WaitingSources) {
    super(sources.now);
  }

  private get db() {
    return this.sources.db;
  }

  private exclusive<T>(run: () => Promise<T>): Promise<T> {
    const work = this.tail.then(run, run);
    this.tail = work.catch(() => undefined);
    return work;
  }

  /** One failing piece never keeps the others from being looked at. */
  private async each<T>(items: Iterable<T>, run: (item: T) => Promise<unknown>): Promise<void> {
    for (const item of items)
      await run(item).catch((error: unknown) =>
        this.sources.log(`company: a wait was not settled (${String(error)})`),
      );
  }

  /** Looks at every routine, account and connection, at most once in {@link LOOK_EVERY_MS}. */
  async look(): Promise<void> {
    if (this.now() < this.next) return;
    this.next = this.now() + LOOK_EVERY_MS;
    await this.exclusive(() => this.pass());
  }

  /** Looks now, after something changed that a repair may have waited for. */
  check(): Promise<void> {
    return this.exclusive(async () => {
      this.accounts.clear();
      this.connectionsRead = 0;
      this.endsRead = 0;
      await this.pass();
    });
  }

  /** Looks now at what the owners' limit holds, without asking every account again. */
  hurry(): Promise<void> {
    return this.exclusive(() => this.pass());
  }

  private async pass(): Promise<void> {
    if (this.now() - this.connectionsRead >= READ_EVERY_MS) {
      this.connectionsRead = this.now();
      await this.readConnections(await this.sources.bots());
      await this.each(await this.open(), (row) => this.closeOfGone(row));
    }
    const began = this.now();
    const { routines, offline } = await this.sources.routines();
    await this.readApps(routines);
    await this.each(routines, (routine) => this.judge(routine));
    await this.readAccounts(routines);
    await this.readEnds(routines);
    const allowance = await this.sources.allowance().catch(() => ROOM);
    await this.holdWork(routines, allowance);
    await this.releaseWork(routines, new Set(offline), began, allowance);
    await this.followReaders(routines);
    await this.each(await this.open(), (row) => this.ask(row));
  }

  private open(): Promise<RepairRow[]> {
    return this.db.select().from(repair).where(isNull(repair.closedAt));
  }

  // ── Repairs ───────────────────────────────────────────────────────────────

  private async openRepair(
    values: Pick<
      RepairRow,
      "id" | "kind" | "cause" | "installationId" | "botId" | "subject" | "name"
    > & { model?: string | null; forUser?: string | null; since?: Date; endsAt?: Date },
  ): Promise<void> {
    const now = this.now();
    const [known] = await this.db.select().from(repair).where(eq(repair.id, values.id));
    if (known && !known.closedAt) {
      if (known.cause === values.cause) return;
      await this.db
        .update(repair)
        .set({ cause: values.cause, forUser: values.forUser ?? null })
        .where(eq(repair.id, known.id));
      return this.changed();
    }
    const again = {
      ...values,
      since: values.since ?? new Date(now),
      closedAt: null,
      covered: false,
      failed: [],
      // Trouble that comes back within days was told already.
      ...(known?.askedAt && now - known.askedAt.getTime() < ASK_AGAIN_MS
        ? {}
        : { askedAt: null, asked: 0 }),
    };
    await this.db
      .insert(repair)
      .values(again)
      .onConflictDoUpdate({ target: repair.id, set: again });
    this.changed();
  }

  /**
   * It works again. What failed over it and has no run waiting is offered to be run, unless the
   * thing itself is `gone`.
   */
  private async close(id: string, gone = false): Promise<void> {
    const [row] = await this.db.select().from(repair).where(eq(repair.id, id));
    if (!row || row.closedAt) return;
    const now = this.now();
    const holds = await this.db.select().from(workHold).where(eq(workHold.repairId, id));
    const runs = new Set(
      holds
        .filter((hold) => hold.state === "held" && hold.dueAt && hold.dueAt.getTime() <= now)
        .map((hold) => routineKey(hold.botId, hold.workId)),
    );
    const failed = gone
      ? []
      : row.failed.filter((each) => !runs.has(routineKey(each.botId, each.routineId)));
    await this.db
      .update(repair)
      .set({ closedAt: new Date(now), failed })
      .where(eq(repair.id, id));
    this.changed();
  }

  /** A deleted Bot's connection needs nobody any more; one only out of reach keeps its repair. */
  private async closeOfGone({ id, kind, botId, installationId }: RepairRow): Promise<void> {
    if (kind === "account") return;
    const gone = await this.sources.installation(botId).then(
      () => false,
      (error: unknown) =>
        error instanceof BindingError && (error.reason === "unknown" || error.reason === "removed"),
    );
    if (!gone) return;
    if (kind === "app") {
      // The other Bots of the home share the account.
      const other = (await this.homes()).get(installationId)?.[0];
      if (!other) return this.close(id, true);
      await this.db.update(repair).set({ botId: other }).where(eq(repair.id, id));
      return this.changed();
    }
    await this.db.delete(connectionState).where(eq(connectionState.botId, botId));
    await this.close(id, true);
  }

  private async addFailed(id: string, routine: Routine): Promise<void> {
    const [row] = await this.db.select().from(repair).where(eq(repair.id, id));
    if (
      !row ||
      row.failed.some((each) => each.routineId === routine.id && each.botId === routine.botId)
    )
      return;
    const failed: FailedRoutine[] = [
      ...row.failed,
      { botId: routine.botId, routineId: routine.id, name: routine.name },
    ];
    await this.db.update(repair).set({ failed }).where(eq(repair.id, id));
  }

  /** Tells people of an open repair: when it opens, and once more when nobody made it. */
  private async ask(row: RepairRow): Promise<void> {
    const now = this.now();
    const again =
      row.asked === 1 &&
      row.cause !== "ending" &&
      !row.covered &&
      now - (row.askedAt?.getTime() ?? now) >= ASK_AGAIN_MS;
    if (row.asked > 0 && !again) return;
    const asked = row.asked + 1;
    await this.db
      .update(repair)
      .set({ asked, askedAt: new Date(now) })
      .where(eq(repair.id, row.id));
    const [holder] = row.forUser
      ? await this.db.select({ owner: user.superadmin }).from(user).where(eq(user.id, row.forUser))
      : [];
    const waits = await this.waitingFor(row);
    this.sources.tell(JSON.stringify(["repair", row.id, row.since.getTime(), asked, row.forUser]), {
      kind: "repair",
      botId: row.botId,
      botName: "",
      ...(holder?.owner && row.forUser ? { forUser: row.forUser } : { forOwner: true as const }),
      repairId: row.id,
      about: row.kind,
      ...(row.kind === "app" ? { app: row.subject } : {}),
      cause: row.cause,
      name: row.name,
      covered: row.covered,
      waits: waits.map(({ name }) => name),
    });
    this.changed();
  }

  /** The routines an open repair keeps from running, or that failed over it. */
  private async waitingFor(row: RepairRow): Promise<FailedRoutine[]> {
    const holds = await this.db
      .select()
      .from(workHold)
      .where(
        and(
          eq(workHold.repairId, row.id),
          eq(workHold.kind, "routine"),
          eq(workHold.state, "held"),
        ),
      )
      .orderBy(asc(workHold.at));
    const all = [
      ...holds.map(({ botId, workId, name }) => ({ botId, routineId: workId, name })),
      ...row.failed,
    ];
    return [...new Map(all.map((each) => [routineKey(each.botId, each.routineId), each])).values()];
  }

  /** What an owner sees: what is theirs to repair, and what just works again. */
  async list(viewer: string): Promise<Repair[]> {
    const rows = await this.db
      .select({ row: repair, holderIsOwner: user.superadmin })
      .from(repair)
      .leftJoin(user, eq(user.id, repair.forUser))
      .orderBy(asc(repair.since));
    const ended = await this.db
      .select()
      .from(hostedAccount)
      .where(eq(hostedAccount.state, "signIn"))
      .orderBy(asc(hostedAccount.since));
    const out: Repair[] = [];
    for (const { row, holderIsOwner } of rows) {
      if (holderIsOwner && row.forUser !== viewer) continue;
      const fixed = row.closedAt !== null;
      if (
        row.closedAt &&
        (row.failed.length === 0 || this.now() - row.closedAt.getTime() > OFFER_MS)
      )
        continue;
      const cards = await this.db
        .select({ id: workHold.workId })
        .from(workHold)
        .where(
          and(eq(workHold.repairId, row.id), eq(workHold.kind, "card"), eq(workHold.state, "held")),
        );
      out.push({
        id: row.id,
        kind: row.kind,
        cause: row.cause,
        endsAt: row.endsAt?.getTime() ?? null,
        botId: row.botId,
        name: row.name,
        service: row.kind === "account" ? row.subject : null,
        app:
          row.kind === "app"
            ? {
                slug: row.subject,
                accountId:
                  ended.find((each) => appRepair(each.installationId, each.app) === row.id)?.id ??
                  null,
              }
            : null,
        covered: row.covered,
        since: row.since.getTime(),
        askedAt: row.askedAt?.getTime() ?? null,
        fixed,
        routines: fixed ? row.failed : await this.waitingFor(row),
        cards: cards.length,
      });
    }
    return out;
  }

  /** Asks the service itself, once; when it works, everything that waited goes on. */
  checkAgain(id: string): Promise<RepairCheck | null> {
    return this.exclusive(async () => {
      this.accounts.clear();
      this.endsRead = 0;
      await this.pass();
      const [row] = await this.db.select().from(repair).where(eq(repair.id, id));
      if (!row) return null;
      if (row.closedAt) return "works";
      const state = await this.tryOne(row);
      if (state !== "works") return state;
      if (row.kind === "connection")
        await this.db
          .update(connectionState)
          .set({ state: "ok", since: new Date(this.now()) })
          .where(and(eq(connectionState.botId, row.botId), eq(connectionState.name, row.subject)));
      await this.close(id);
      await this.pass();
      return state;
    });
  }

  private async tryOne(row: RepairRow): Promise<RepairCheck> {
    if (row.kind === "connection") return this.sources.tryConnection(row.botId, row.subject);
    if (row.kind === "app") {
      const accounts = await this.askApps(row.installationId);
      const [now] = await this.db.select().from(repair).where(eq(repair.id, row.id));
      if (now?.closedAt) return "works";
      return accounts?.some(({ app }) => app === row.subject) ? "refused" : "unknown";
    }
    // The look before this one closes it once an account is connected, or the sign-in has a new end.
    if (!row.subject || row.cause === "ending") return "unknown";
    const on = await this.modelOn(row);
    if (!on) return "unknown";
    const state = await this.sources.tryAccount(on.botId, row.subject, on.model);
    if (state !== "busy") return state;
    // A busy account has a good key, but some services answer one without credit the same way.
    return row.cause === "credit" ? "unknown" : "works";
  }

  /** A model of the account to ask, and a Bot whose work runs on it. */
  private async modelOn(row: RepairRow): Promise<{ botId: string; model: string } | null> {
    if (row.model) return { botId: row.botId, model: row.model };
    const { routines } = await this.sources.routines();
    for (const botId of new Set([row.botId, ...routines.map((routine) => routine.botId)])) {
      if ((await this.sources.installation(botId).catch(() => null)) !== row.installationId)
        continue;
      const account = await this.accountOf(botId);
      const pinned = routines.flatMap((each) =>
        each.botId === botId && each.model ? [each.model] : [],
      );
      const model = [...(account ? [account, ...account.backups] : []), ...pinned].find(
        (each) => each.service === row.subject && each.model,
      )?.model;
      if (model) return { botId, model };
    }
    return null;
  }

  /** An owner changed an account: every open repair of it is checked. */
  async accountsChanged(): Promise<void> {
    await this.each(
      (await this.open()).filter((row) => row.kind === "account"),
      (row) => this.checkAgain(row.id),
    );
  }

  /** Takes a repaired item away without running what failed. */
  async dismiss(id: string): Promise<boolean> {
    const gone = await this.db
      .update(repair)
      .set({ failed: [] })
      .where(and(eq(repair.id, id), isNotNull(repair.closedAt), ne(repair.failed, [])))
      .returning({ closedAt: repair.closedAt });
    if (gone.length > 0) this.changed();
    return gone.length > 0;
  }

  // ── Connections ───────────────────────────────────────────────────────────

  private async readConnections(bots: Iterable<string>): Promise<void> {
    await this.each(bots, async (botId) => {
      const now = new Date(this.now());
      const read = await this.sources.connections(botId).catch(() => null);
      if (!read) return;
      const rows = await this.db
        .select()
        .from(connectionState)
        .where(eq(connectionState.botId, botId));
      const at = (name: string) =>
        and(eq(connectionState.botId, botId), eq(connectionState.name, name));
      for (const { name, state } of read) {
        const known = rows.find((row) => row.name === name);
        // A connection Hermes has not used since it started stays as it was last seen.
        const found = state === "unknown" ? (known?.state ?? "ok") : state === "off" ? "ok" : state;
        if (!known) {
          await this.db.insert(connectionState).values({ botId, name, state: found, since: now });
          continue;
        }
        const settling = now.getTime() - known.since.getTime() < SETTLE_MS;
        if (known.state === found || (known.state === "ok" && settling)) continue;
        await this.db.update(connectionState).set({ state: found, since: now }).where(at(name));
        this.changed();
      }
      for (const { name } of rows)
        if (!read.some((each) => each.name === name)) {
          await this.db.delete(connectionState).where(at(name));
          await this.close(connectionRepair(botId, name), true);
        }
      await this.repairConnections(botId);
    });
  }

  /** Opens and closes this Bot's repairs by how its connections stand. */
  private async repairConnections(botId: string): Promise<void> {
    const rows = await this.db
      .select()
      .from(connectionState)
      .where(eq(connectionState.botId, botId));
    for (const { name, state, since, connectedBy } of rows) {
      const id = connectionRepair(botId, name);
      if (state === "ok") await this.close(id);
      else if (state === "signIn" || this.now() - since.getTime() >= DOWN_MS)
        await this.openRepair({
          id,
          kind: "connection",
          cause: state,
          installationId: await this.sources.installation(botId),
          botId,
          subject: name,
          name,
          forUser: state === "signIn" ? connectedBy : null,
          since,
        });
    }
  }

  // ── Everyday apps ─────────────────────────────────────────────────────────

  /** The Bots within reach by the Hermes home they live in, whose apps' accounts they share. */
  private async homes(): Promise<Map<string, string[]>> {
    const homes = new Map<string, string[]>();
    await this.each(await this.sources.bots(), async (botId) => {
      const id = await this.sources.installation(botId);
      homes.set(id, [...(homes.get(id) ?? []), botId]);
    });
    return homes;
  }

  /** Asks how the accounts of each home stand, where one is known to work and an answer is due. */
  private async readApps(routines: readonly Routine[]): Promise<void> {
    await this.each([...this.signIns.values()], (each) => this.followSignIn(each));
    const now = this.now();
    // An older use, before this server started, does not show that an account is still connected.
    const use = await appUse(this.db, Math.max(this.appUseRead, now - DAY_MS));
    this.appUseRead = now - RECORD_MS;
    for (const [botId, at] of use) this.appsUsed.set(botId, at);
    const [rows, reads, watched] = await Promise.all([
      this.db.select().from(hostedAccount),
      this.db.select().from(hostedRead),
      this.db.select().from(routineWatch),
    ]);
    if (rows.length === 0 && this.appsUsed.size === 0) return;
    const sources = new Map(
      watched.map((row) => [routineKey(row.botId, row.routineId), row.sources]),
    );
    await this.each(await this.homes(), async ([installationId, bots]) => {
      const read = reads.find((row) => row.installationId === installationId);
      const asks = asksNow({
        now,
        read,
        rows: rows.filter((row) => row.installationId === installationId),
        askedAt: Math.max(read?.at.getTime() ?? 0, this.appsAsked.get(installationId) ?? 0),
        usedAt: Math.max(0, ...bots.map((botId) => this.appsUsed.get(botId) ?? 0)),
        routines: routines
          .filter(({ botId }) => bots.includes(botId))
          .map((routine) => ({
            routine,
            sources: sources.get(routineKey(routine.botId, routine.id)) ?? [],
          })),
      });
      if (asks) await this.askApps(installationId, bots);
    });
  }

  /** One request for a home, through the first of its Bots that has apps; null without an answer. */
  private async askApps(installationId: string, bots?: string[]): Promise<AccountStand[] | null> {
    this.appsAsked.set(installationId, this.now());
    for (const botId of bots ?? (await this.homes()).get(installationId) ?? []) {
      const accounts = await this.sources.appAccounts(botId).catch(() => undefined);
      // A service that does not answer has said nothing about a sign-in.
      if (accounts === undefined) return null;
      if (accounts === null) continue;
      await noteAccounts(this.db, installationId, accounts, this.now());
      await this.repairApps(installationId);
      return accounts;
    }
    return null;
  }

  /** Opens and closes the repairs of a home's apps, one for each app however many accounts ended. */
  private async repairApps(installationId: string): Promise<void> {
    const rows = await this.db
      .select()
      .from(hostedAccount)
      .where(eq(hostedAccount.installationId, installationId))
      .orderBy(asc(hostedAccount.since));
    const open = (await this.open()).filter(
      (row) => row.kind === "app" && row.installationId === installationId,
    );
    const ended = rows.filter(({ state }) => state === "signIn");
    for (const app of new Set(ended.map((row) => row.app))) {
      const id = appRepair(installationId, app);
      const [first] = ended.filter((row) => row.app === app);
      const botId = await this.botWith(app, installationId);
      if (!first || !botId) continue;
      const name = first.name ?? app;
      await this.openRepair({
        id,
        kind: "app",
        cause: "signIn",
        installationId,
        botId,
        subject: app,
        name,
        forUser: first.connectedBy,
        since: first.since,
      });
      const known = open.find((row) => row.id === id);
      const forUser = first.connectedBy;
      if (!known || (known.name === name && known.forUser === forUser)) continue;
      // The next account that ended is another person's, who has not been told yet.
      const told = known.forUser === forUser ? {} : { asked: 0, askedAt: null };
      await this.db
        .update(repair)
        .set({ name, forUser, ...told })
        .where(eq(repair.id, id));
      this.changed();
    }
    for (const { id, subject } of open)
      if (!ended.some(({ app }) => app === subject))
        await this.close(id, !rows.some(({ app }) => app === subject));
  }

  /** The Bot whose page shows the app: one with a routine that uses it, else the first of the home. */
  private async botWith(app: string, installationId: string): Promise<string | null> {
    const bots = (await this.homes()).get(installationId) ?? [];
    const watched = await this.db.select().from(routineWatch);
    const reader = watched.find(
      (row) => bots.includes(row.botId) && row.sources.includes(appSource(app)),
    );
    return reader?.botId ?? bots[0] ?? null;
  }

  /** The repairs of apps without any account that works; while one does, no work waits for them. */
  private async appsOut(): Promise<Set<string>> {
    const rows = await this.db.select().from(hostedAccount);
    const idOf = (row: (typeof rows)[number]) => appRepair(row.installationId, row.app);
    const works = new Set(rows.filter(({ state }) => state === "ok").map(idOf));
    return new Set(rows.map(idOf).filter((id) => !works.has(id)));
  }

  /** The repairs that stand for what a Bot's work reads, whether or not one is open. */
  private async repairsOf(botId: string, sources: readonly string[]): Promise<string[]> {
    const home = sources.some((source) => appOf(source) !== null)
      ? await this.sources.installation(botId)
      : "";
    return sources.map((source) => {
      const app = appOf(source);
      return app === null ? connectionRepair(botId, source) : appRepair(home, app);
    });
  }

  /** What a person's page just read of the apps, which counts as an answer for the whole home. */
  appsRead(
    botId: string,
    { apps, accounts }: Pick<Extract<HostedApps, { available: true }>, "apps" | "accounts">,
  ): Promise<void> {
    const at = this.now();
    return this.exclusive(async () => {
      const installationId = await this.sources.installation(botId);
      const names = new Map(apps.map(({ slug, name }) => [slug, name]));
      await noteAccounts(this.db, installationId, accounts, at, names);
      await this.repairApps(installationId);
    });
  }

  /** A person removed an account, so nobody has to sign in to it again. */
  appRemoved(botId: string, accountId: string): Promise<void> {
    return this.exclusive(async () => {
      const installationId = await this.sources.installation(botId);
      await noteRemoved(this.db, installationId, accountId, this.now());
      await this.repairApps(installationId);
    });
  }

  /** An owner began to sign in to an app. Its end counts also when they close the page meanwhile. */
  appSignInBegan(signIn: AppSignIn): void {
    // Hermes hands a second person the sign-in that is open, and either may be the one who ends it.
    const open = this.signIns.get(signIn.operationId);
    const alone = !open || (open.alone && open.signIn.userId === signIn.userId);
    this.signIns.set(signIn.operationId, { signIn, until: this.now() + SIGN_IN_MS, alone });
  }

  /**
   * How a sign-in stands, as the page of `asked` read it; once it went through, what waited for it
   * goes on. One this desk does not follow, after a restart of the server for one, counts as well.
   */
  async appSignInStands(asked: AppSignIn, result: HostedSignIn): Promise<void> {
    const { operationId } = asked;
    const begun = this.signIns.get(operationId);
    if (begun && (await this.elsewhere(begun.signIn, asked))) return;
    const known = this.signIns.get(operationId);
    const signIn = known?.signIn ?? asked;
    if (result.state === "waiting") {
      signIn.accountId = result.accountId ?? signIn.accountId;
      return;
    }
    // Hermes could not say how it ended, which the page asks again.
    if (result.state === "unknown") return;
    this.signIns.delete(operationId);
    if (result.state !== "connected") return;
    await this.exclusive(async () => {
      await this.signedIn(signIn, { watched: known?.alone ?? false, asks: !known });
      await this.pass();
    });
  }

  /**
   * Whether `asked` names another app or computer than the sign-in runs on, where nothing is known of
   * it. Such an answer would end the watch, and the next person to ask would count as who began it.
   */
  private async elsewhere(signIn: AppSignIn, asked: AppSignIn): Promise<boolean> {
    if (signIn.app !== asked.app) return true;
    if (signIn.botId === asked.botId) return false;
    const [at, there] = await Promise.all(
      [signIn, asked].map(({ botId }) => this.sources.installation(botId).catch(() => null)),
    );
    return at === null || at !== there;
  }

  private async followSignIn({
    signIn,
    until,
    alone,
  }: {
    signIn: AppSignIn;
    until: number;
    alone: boolean;
  }) {
    if (this.now() > until) return void this.signIns.delete(signIn.operationId);
    const result = await this.sources.appSignIn(signIn.botId, signIn).catch(() => null);
    if (!result) return;
    if (result.state === "waiting") {
      signIn.accountId = result.accountId ?? signIn.accountId;
      return;
    }
    this.signIns.delete(signIn.operationId);
    if (result.state === "connected") await this.signedIn(signIn, { watched: alone });
  }

  /** Keeps it; `asks` for the accounts where nobody knows which one it made or replaced. */
  private async signedIn(
    { botId, app, accountId, again, userId }: AppSignIn,
    { watched, asks = false }: { watched: boolean; asks?: boolean },
  ): Promise<void> {
    const id = accountId ?? again;
    const installationId = await this.sources.installation(botId);
    if (id)
      await noteSignedIn(
        this.db,
        installationId,
        { id, app, replaces: again, userId, watched },
        this.now(),
      );
    if (!id || asks) await this.askApps(installationId);
    await this.repairApps(installationId);
  }

  // ── Accounts ──────────────────────────────────────────────────────────────

  /** The Bot's account, a few minutes old at most; null when Hermes could not say. */
  private async accountOf(botId: string): Promise<BotAccount | null> {
    const known = this.accounts.get(botId);
    if (known && this.now() - known.at < READ_EVERY_MS) return known.account;
    const account = await this.sources.account(botId).catch(() => null);
    this.accounts.set(botId, { at: this.now(), account });
    return account;
  }

  private async openAccount(
    botId: string,
    account: { service: string; name: string; model: string | null },
    cause: AccountCause,
  ): Promise<string> {
    const installationId = await this.sources.installation(botId);
    const model = cause === "model" ? account.model : null;
    const id = ["account", installationId, account.service, ...(model ? [model] : [])].join(":");
    await this.openRepair({
      id,
      kind: "account",
      cause,
      installationId,
      botId,
      subject: account.service,
      name: account.name,
      model,
    });
    return id;
  }

  /** Accounts whose sign-in ended, by Hermes's own word or because a backup model had to answer. */
  private async readAccounts(routines: readonly Routine[]): Promise<void> {
    // A Bot without routines has cards, which wait for its account too.
    const bots = new Set(await this.sources.bots());
    const open = (await this.open()).filter(accountOut);
    // While something is out, a changed model or backup must count at once.
    if (open.length > 0) this.accounts.clear();
    await this.each(bots, async (botId) => {
      const account = await this.accountOf(botId);
      if (account?.signInExpired) await this.openAccount(botId, account, "signIn");
    });
    const replies = await this.db
      .select()
      .from(backupReply)
      .where(
        and(
          eq(backupReply.reason, "signIn"),
          gt(backupReply.at, new Date(this.now() - 60 * MINUTE_MS)),
        ),
      );
    await this.each(replies, async ({ botId, usual, at }) => {
      const account = await this.accountOf(botId);
      if (!account || account.model !== usual) return;
      const id = `account:${await this.sources.installation(botId)}:${account.service}`;
      const [known] = await this.db.select().from(repair).where(eq(repair.id, id));
      if (known?.closedAt && known.closedAt > at) return;
      await this.openAccount(botId, account, "signIn");
    });
    await this.each(await this.open(), async (row) => {
      if (!accountOut(row)) return;
      const users = await this.usersOf(row, routines, bots);
      if (users === "none") return this.close(row.id);
      const covered = users === "covered";
      if (covered === row.covered) return;
      await this.db.update(repair).set({ covered }).where(eq(repair.id, row.id));
      this.changed();
    });
  }

  /** Warns before a sign-in ends that a Bot works with, and takes the warning back after a new one. */
  private async readEnds(routines: readonly Routine[]): Promise<void> {
    const warned = (await this.open()).filter((row) => row.cause === "ending");
    const now = this.now();
    // From its end on it is out, which its own repair tells.
    await this.each(
      warned.filter((row) => row.endsAt && row.endsAt.getTime() <= now),
      (row) => this.close(row.id, true),
    );
    if (now - this.endsRead < (warned.length > 0 ? READ_EVERY_MS : ENDS_EVERY_MS)) return;
    this.endsRead = now;

    const homes = new Map<string, { botIds: string[]; services: Set<string>; used: Set<string> }>();
    await this.each(await this.sources.bots(), async (botId) => {
      const installationId = await this.sources.installation(botId);
      const home = homes.get(installationId) ?? {
        botIds: [],
        services: new Set(
          warned.filter((row) => row.installationId === installationId).map((row) => row.subject),
        ),
        used: new Set(),
      };
      homes.set(installationId, home);
      home.botIds.push(botId);
      const account = await this.accountOf(botId);
      const own = routines.filter((routine) => routine.botId === botId && routine.status === "on");
      for (const { model } of own) {
        const service = model?.service ?? account?.service;
        if (service) home.used.add(service);
      }
      if (!account) return;
      home.services.add(account.service);
      for (const { service } of account.backups) home.services.add(service);
      const recent = await this.db
        .selectDistinct({ service: workUsage.service })
        .from(workUsage)
        .where(and(eq(workUsage.botId, botId), gte(workUsage.activeAt, new Date(now - UNUSED_MS))));
      for (const { service } of recent)
        home.used.add(account.aliases.includes(service) ? account.service : service);
    });

    await this.each(homes, async ([installationId, { botIds, services, used }]) => {
      const [botId] = botIds;
      if (!botId) return;
      const asked = [...new Set([...services, ...used])].filter(Boolean);
      const ends = await this.sources.signInEnds(botId, asked);
      // One that is out already, before its date, has the card that asks for the new sign-in.
      const out = new Set(
        (await this.open())
          .filter((row) => row.installationId === installationId && row.cause === "signIn")
          .flatMap((row) => (accountOut(row) ? [row.subject] : [])),
      );
      const near = ends.filter(
        ({ service, endsAt }) =>
          endsAt > now && endsAt - now <= SIGN_IN_WARNING_MS && !out.has(service),
      );
      const idOf = (service: string) => `ending:${installationId}:${service}`;
      for (const row of warned)
        if (row.installationId === installationId) {
          const end = near.find(({ service }) => service === row.subject);
          if (!end) await this.close(row.id, true);
          else if (end.endsAt !== row.endsAt?.getTime()) {
            await this.db
              .update(repair)
              .set({ endsAt: new Date(end.endsAt) })
              .where(eq(repair.id, row.id));
            this.changed();
          }
        }
      for (const { service, name, endsAt } of near)
        if (used.has(service))
          await this.openRepair({
            id: idOf(service),
            kind: "account",
            cause: "ending",
            installationId,
            botId,
            subject: service,
            name,
            endsAt: new Date(endsAt),
          });
    });
  }

  /** Whether work waits for the account, a backup does all of it, or nothing uses it any more. */
  private async usersOf(
    row: RepairRow,
    routines: readonly Routine[],
    bots: Iterable<string>,
  ): Promise<"waits" | "covered" | "none"> {
    const uses = (service: string, model: string | null) =>
      service === row.subject && (row.model === null || row.model === model);
    let found: "covered" | "none" = "none";
    for (const botId of new Set([row.botId, ...bots])) {
      if ((await this.sources.installation(botId).catch(() => null)) !== row.installationId)
        continue;
      if (
        routines.some(
          ({ botId: id, model }) => id === botId && model && uses(model.service, model.model),
        )
      )
        return "waits";
      const account = await this.accountOf(botId);
      // An account that cannot be read is not proof that nothing uses it.
      if (!account) return "waits";
      if (uses(account.service, account.model)) {
        if ((await this.outFor(botId, null)) !== null) return "waits";
        found = "covered";
      } else if (account.backups.some(({ service, model }) => uses(service, model))) {
        // A run that failed on a backup had no working model left.
        if (row.failed.some((each) => each.botId === botId)) return "waits";
        found = "covered";
      }
    }
    return found;
  }

  /** The repair that keeps the Bot (or a routine with a model of its own) from working; else null. */
  private async outFor(
    botId: string,
    pinned: { service: string; model: string } | null,
  ): Promise<string | null> {
    const installationId = await this.sources.installation(botId);
    const open = (await this.open()).filter(
      (row) => accountOut(row) && row.installationId === installationId,
    );
    if (open.length === 0) return null;
    const out = (service: string, model: string | null) =>
      open.find((row) => row.subject === service && (row.model === null || row.model === model));
    if (pinned) return out(pinned.service, pinned.model)?.id ?? null;
    const account = await this.accountOf(botId);
    const own = account && out(account.service, account.model);
    if (!own || account.backups.some(({ service, model }) => !out(service, model))) return null;
    return own.id;
  }

  // ── Routines' runs ────────────────────────────────────────────────────────

  /**
   * Whether the routine's newest run failed over something an open repair tells already; null while
   * its history is not written yet.
   */
  explains(routine: Routine): Promise<boolean | null> {
    return this.exclusive(() => this.judge(routine)).catch(() => false);
  }

  /** Reads what the newest run says, once for each run, and answers as {@link explains}. */
  private async judge(routine: Routine): Promise<boolean | null> {
    const { botId, id: routineId, lastRun, failing } = routine;
    const { startTrouble: trouble } = routine;
    // Such a look wakes nobody, so Hermes tells of a good run. It keeps its place while it is paused.
    if (trouble && trouble.times >= FAILED_LOOKS && routine.status === "on" && !routine.waits) {
      // An app that wants a new sign-in has its own repair, and the routine waits for that one.
      const out = await this.appsOut();
      const reads = routineSources(routine);
      if ((await this.repairsOf(botId, reads)).some((id) => out.has(id))) return true;
      const home = await this.sources.installation(botId);
      // Until the accounts were asked for after the look that failed, it may still be that repair.
      if (trouble.cause !== "signIn" || !(await waitsForAnswer(this.db, home, reads, trouble.at))) {
        await this.pause(
          routine,
          trouble.times,
          trouble.cause === "signIn"
            ? "The app it waits for wants a new sign-in."
            : "The app it waits for could not be read.",
        );
        return false;
      }
    }
    if (!lastRun) return false;
    const now = this.now();
    const [seen] = await this.db
      .select()
      .from(routineWatch)
      .where(and(eq(routineWatch.botId, botId), eq(routineWatch.routineId, routineId)));
    if (seen?.runAt && seen.runAt.getTime() >= lastRun.at) return seen.explained;
    const failed = lastRun.outcome === "failed" && failing?.kind === "run";
    const save = async (set: Partial<typeof routineWatch.$inferInsert>) => {
      const values = { runAt: new Date(lastRun.at), explained: false, ...set };
      await this.db
        .insert(routineWatch)
        .values({ botId, routineId, ...values })
        .onConflictDoUpdate({
          target: [routineWatch.botId, routineWatch.routineId],
          set: values,
        });
    };
    // A failure from before the first look says nothing about today.
    if (!seen && failed && now - lastRun.at > DAY_MS) {
      await save({});
      return false;
    }
    const newest = await this.sources.latest(botId, routineId).catch(() => null);
    // A run Hermes refused before it began may have no history, and the one before says nothing of it.
    const past = newest?.endedAt != null && lastRun.at - newest.endedAt * 1000 >= HISTORY_MS;
    const run = past ? null : newest;
    const refused = failed && accountCause(null, failing.reason) !== null;
    if ((!run || run.running) && !refused && now - lastRun.at < HISTORY_MS) return null;
    const calls = run
      ? await this.db
          .select({ tool: botAction.tool, outcome: botAction.outcome })
          .from(botAction)
          .where(and(eq(botAction.botId, botId), eq(botAction.session, run.id)))
          .orderBy(asc(botAction.at))
      : [];
    const names = (
      await this.db.select().from(connectionState).where(eq(connectionState.botId, botId))
    ).map((row) => row.name);
    const read = readSources(calls, names);
    const known = seen?.sources ?? [];
    const used = failed ? [...known, ...read.reached] : [];
    let explained = await this.lostSignIn(routine, read.failed, used);
    if (!failed) {
      const sources =
        lastRun.outcome === "ok"
          ? [...new Set([...known, ...read.reached.filter((name) => name !== WEB)])]
          : known;
      await save({
        explained,
        cause: null,
        failures: 0,
        firstAt: null,
        sources,
        ...(run ? this.quietRuns(run, seen, lastRun.at) : {}),
      });
      if (lastRun.outcome === "ok") await this.proven(routine);
      return explained;
    }
    const reason = failing.reason;
    const cause = accountCause(run?.failure ?? null, reason);
    if (!explained && cause !== null && cause !== "limit") {
      const account = await this.accountOf(botId);
      const service = failedService(
        run?.failure?.provider,
        routine.model?.service ?? null,
        account,
      );
      if (service !== null) {
        const own = account?.service === service ? account : null;
        const backup = account?.backups.find((each) => each.service === service);
        const id = await this.openAccount(
          botId,
          {
            service,
            name: own?.name || run?.failure?.service || service,
            model:
              routine.model?.model ?? own?.model ?? backup?.model ?? run?.failure?.model ?? null,
          },
          // Before a run Hermes says the same of a sign-in that ended as of an account never connected.
          cause === "none" && own?.signInExpired ? "signIn" : cause,
        );
        await this.addFailed(id, routine);
        explained = true;
      }
    }
    // A limit passes by itself; anything else nobody was asked to repair counts.
    if (explained || cause === "limit") {
      await save({ explained });
      await this.failedAgain(routine, reason, null);
      return explained;
    }
    const equal = failureCause(run?.failure ?? null, reason);
    const same = seen?.cause === equal;
    const failures = same ? seen.failures + 1 : 1;
    const firstAt = (same && seen.firstAt) || new Date(lastRun.at);
    await save({ cause: equal, failures, firstAt });
    if (await this.failedAgain(routine, reason, failures)) return false;
    const long = !oftenThanHourly(routine) || lastRun.at - firstAt.getTime() >= DAY_MS;
    if (failures >= EQUAL_FAILURES && long && routine.status === "on" && !routine.waits)
      await this.pause(routine, failures, reason);
    return false;
  }

  /** Counts the runs in a row that found nothing; one its check left out called no model and ends it. */
  private quietRuns(
    run: { quiet?: boolean; startedAt: number | null },
    seen: { quiet: number; quietSince: Date | null } | undefined,
    endedAt: number,
  ): { quiet: number; quietSince: Date | null } {
    if (!run.quiet) return { quiet: 0, quietSince: null };
    const began = new Date(run.startedAt === null ? endedAt : run.startedAt * 1000);
    return { quiet: (seen?.quiet ?? 0) + 1, quietSince: seen?.quietSince ?? began };
  }

  /**
   * The run used a connection whose sign-in ended, so its repair stands for the failure. An app with
   * another account that works explains only a run whose own calls to it `failed`.
   */
  private async lostSignIn(routine: Routine, failed: string[], used: string[]): Promise<boolean> {
    const { botId } = routine;
    const names = [...new Set([...failed, ...used])].filter((name) => name !== WEB);
    if (names.length === 0) return false;
    if (names.some((name) => appOf(name) === null)) await this.readConnections([botId]);
    const direct = await this.repairsOf(botId, failed);
    const appsOut = await this.appsOut();
    const open = new Set(
      (await this.open())
        .filter(
          ({ id, kind, cause }) =>
            cause === "signIn" && (kind !== "app" || appsOut.has(id) || direct.includes(id)),
        )
        .map((row) => row.id),
    );
    const lost = (await this.repairsOf(botId, names)).filter((id) => open.has(id));
    for (const id of lost) await this.addFailed(id, routine);
    return lost.length > 0;
  }

  /** A good run ends a trial, and shows that the account it ran on works. */
  private async proven(routine: Routine): Promise<void> {
    const at = holdAt({ botId: routine.botId, kind: "routine", workId: routine.id });
    const [hold] = await this.db.select().from(workHold).where(at);
    if (hold?.state === "trying") {
      await this.db.delete(workHold).where(at);
      this.changed();
    }
    if (hold?.state !== "passed" || hold.cause !== "account" || !hold.repairId) return;
    if (routine.lastRun && routine.lastRun.at > hold.at.getTime()) await this.close(hold.repairId);
  }

  /** A routine somebody tried after its pause failed again: it is paused as before. */
  private async failedAgain(
    { botId, id }: Routine,
    reason: string,
    times: number | null,
  ): Promise<boolean> {
    const at = holdAt({ botId, kind: "routine", workId: id });
    const [hold] = await this.db.select().from(workHold).where(at);
    if (hold?.state !== "trying") return false;
    await this.sources.setRoutine(botId, id, false);
    await this.db
      .update(workHold)
      .set({ state: "held", reason, at: new Date(this.now()), ...(times ? { times } : {}) })
      .where(at);
    this.changed();
    return true;
  }

  private async pause(routine: Routine, times: number, reason: string): Promise<void> {
    const { botId, id, name } = routine;
    if (!(await this.hold(routine, { cause: "failures", times, reason }))) return;
    await this.db.transaction(async (tx) => {
      await recordChange(tx, {
        actor: { kind: "system", id: null },
        at: await entryMoment(tx, this.now()),
        subject: "routine",
        subjectId: `${botId}/${id}`,
        before: { on: true, name },
        after: { on: false, name, times },
        undoes: null,
      });
    });
    this.sources.tell(JSON.stringify(["paused", botId, id, routine.lastRun?.at]), {
      kind: "routineFailed",
      botId,
      botName: await this.sources.botName(botId),
      routineId: id,
      routine: name,
      reason,
      paused: times,
    });
  }

  // ── Holding and releasing ─────────────────────────────────────────────────

  /** Switches the routine off and keeps why; a routine that could not be switched off is not held. */
  private async hold(
    { botId, id, name, nextRunAt }: Routine,
    why: Pick<HoldRow, "cause"> &
      Partial<Pick<HoldRow, "repairId" | "times" | "reason" | "until" | "dueAt" | "skip" | "at">>,
  ): Promise<boolean> {
    const place = { botId, kind: "routine" as const, workId: id };
    const [held] = await this.db
      .insert(workHold)
      .values({
        ...place,
        name,
        dueAt: nextRunAt === null ? null : new Date(nextRunAt),
        at: new Date(this.now()),
        ...why,
      })
      .onConflictDoNothing()
      .returning();
    if (!held) return false;
    try {
      await this.sources.setRoutine(botId, id, false);
    } catch (error) {
      await this.db.delete(workHold).where(holdAt(place));
      throw error;
    }
    this.changed();
    return true;
  }

  /** When the limit of each Bot's account ends, where a reply in a chat ran into it. */
  private async limits(): Promise<Map<string, Date>> {
    const rows = await this.db
      .select()
      .from(carryOn)
      .where(and(eq(carryOn.reason, "limit"), gt(carryOn.dueAt, new Date(this.now()))));
    const limits = new Map<string, Date>();
    await this.each(rows, async ({ botId, dueAt }) => {
      const account = await this.accountOf(botId);
      if (!account || !dueAt) return;
      const key = `${await this.sources.installation(botId)}:${account.service}`;
      const known = limits.get(key);
      if (!known || known < dueAt) limits.set(key, dueAt);
    });
    return limits;
  }

  private async holdWork(routines: readonly Routine[], allowance: Allowance): Promise<void> {
    const open = await this.open();
    const limits = await this.limits();
    if (open.length === 0 && limits.size === 0 && allowance.bots.size === 0) return;
    const refused =
      allowance.bots.size > 0
        ? await this.sources.refusedSince(allowance.since)
        : new Map<string, Date>();
    const sources = new Map(
      (await this.db.select().from(routineWatch)).map((row) => [
        routineKey(row.botId, row.routineId),
        row.sources,
      ]),
    );
    const appsOut = await this.appsOut();
    const signIns = new Set(
      open
        .filter((row) => row.cause === "signIn" && (row.kind !== "app" || appsOut.has(row.id)))
        .map((row) => row.id),
    );
    await this.each(routines, async (routine) => {
      const { botId, id, model, nextRunAt } = routine;
      if (routine.status !== "on" || routine.waits) return;
      const reads = routineSources(routine, sources.get(routineKey(botId, id)));
      const lost = (await this.repairsOf(botId, reads)).find((each) => signIns.has(each));
      if (lost) return this.hold(routine, { cause: "connection", repairId: lost });
      const out = await this.outFor(botId, model);
      if (out) return this.hold(routine, { cause: "account", repairId: out });
      const room = allowance.bots.get(botId);
      if (room !== undefined) {
        // Hermes counts a refused run as done, so that one is what waits.
        const missed = refused.get(`${botId}\nroutine\n${id}`);
        return this.hold(routine, {
          cause: "allowance",
          until: room,
          ...(missed ? { dueAt: missed } : {}),
        });
      }
      if (limits.size === 0 || nextRunAt === null) return;
      const account = await this.accountOf(botId);
      const service = model?.service ?? account?.service;
      if (!service || (!model && account?.backups.some((each) => each.service !== service))) return;
      const until = limits.get(`${await this.sources.installation(botId)}:${service}`);
      if (until && nextRunAt < until.getTime())
        return this.hold(routine, { cause: "limit", until });
    });
    const accounts = open.filter((row) => row.kind === "account" && !row.covered);
    if (accounts.length === 0 && allowance.bots.size === 0) return;
    await this.each(await this.sources.bots(), async (botId) => {
      const repairId = accounts.length > 0 ? await this.outFor(botId, null) : null;
      const room = allowance.bots.get(botId);
      if (!repairId && room === undefined) return;
      const why = repairId
        ? { cause: "account" as const, repairId }
        : { cause: "allowance" as const, until: room };
      for (const card of await this.sources.waitingCards(botId)) {
        const place = { botId, kind: "card" as const, workId: card };
        const [held] = await this.db
          .insert(workHold)
          .values({ ...place, ...why, at: new Date(this.now()) })
          .onConflictDoNothing()
          .returning();
        // Somebody started this card all the same.
        if (!held) continue;
        const parked = await this.sources
          .park(botId, card, repairId ? PARKED : PARKED_LIMIT)
          .catch(() => false);
        if (parked) this.changed();
        else await this.db.delete(workHold).where(holdAt(place));
      }
    });
  }

  private async releaseWork(
    routines: readonly Routine[],
    offline: ReadonlySet<string>,
    began: number,
    allowance: Allowance,
  ): Promise<void> {
    const listed = new Map(routines.map((each) => [routineKey(each.botId, each.id), each]));
    const appsOut = await this.appsOut();
    const open = new Set(
      (await this.open())
        .filter((row) => row.kind !== "app" || appsOut.has(row.id))
        .map((row) => row.id),
    );
    const bots = new Set(await this.sources.bots());
    await this.each(await this.db.select().from(workHold), async (hold) => {
      const { botId, workId, cause, state, repairId, until } = hold;
      if (offline.has(botId)) return;
      // Its Bot is deleted or out of reach, so nobody could start the card; it waits for its return.
      if (hold.kind === "card" && !bots.has(botId)) return;
      const routine = listed.get(routineKey(botId, workId));
      const drop = async () => {
        await this.db.delete(workHold).where(holdAt(hold));
        this.changed();
      };
      if (hold.kind === "routine") {
        // Deleted, finished, or switched off by a person meanwhile.
        if (!routine || routine.status === "done") return drop();
        if (state === "passed" && routine.status === "paused") return drop();
        // It runs although it is held: somebody switched it on outside Novogent's own pages.
        if (state === "held" && !routine.waits && hold.at.getTime() < began) {
          if (cause === "unread") await startOver(this.db, routine);
          if (cause === "failures" || cause === "unread") return drop();
          await this.db.update(workHold).set({ state: "passed" }).where(holdAt(hold));
          return this.changed();
        }
      }
      if (state === "trying" || cause === "failures" || cause === "unread") return;
      const room = allowance.bots.get(botId);
      if (cause === "allowance" && room !== undefined && room?.getTime() !== until?.getTime()) {
        await this.db.update(workHold).set({ until: room }).where(holdAt(hold));
        this.changed();
      }
      const over =
        cause === "allowance"
          ? room === undefined
          : cause === "limit"
            ? !until || (until.getTime() <= this.now() && (await this.limitOver(hold)))
            : !repairId || !open.has(repairId) || (await this.movedAway(hold, routine));
      if (!over) return;
      if (state === "passed") return drop();
      if (room !== undefined || !(await this.sources.mayStart(botId))) return;
      if (hold.kind === "card") {
        // Its own row would count as something else that holds the card.
        await drop();
        return this.sources.release(botId, workId).catch(async (error: unknown) => {
          await this.db.insert(workHold).values(hold).onConflictDoNothing();
          throw error;
        });
      }
      if (routine) await this.start(routine, hold);
      return drop();
    });
  }

  // ── Reports nobody reads ──────────────────────────────────────────────────

  /** Counts the results nobody read, leaves times out for them, and goes back once somebody reads. */
  private async followReaders(routines: readonly Routine[]): Promise<void> {
    const readings = await readReadings(this.db);
    const known = new Map(
      (await this.db.select().from(routineRhythm)).map((row) => [
        routineKey(row.botId, row.routineId),
        row,
      ]),
    );
    const held = new Map(
      (
        await this.db
          .select()
          .from(workHold)
          .where(and(eq(workHold.kind, "routine"), eq(workHold.cause, "unread")))
      ).map((row) => [routineKey(row.botId, row.workId), row]),
    );
    const fed = new Set(
      routines.flatMap(({ botId, startsFrom }) =>
        startsFrom === null ? [] : [routineKey(botId, startsFrom)],
      ),
    );
    await this.each(routines, async (routine) => {
      const key = routineKey(routine.botId, routine.id);
      const hold = held.get(key);
      const needed = readings.needed.has(key);
      if (routine.review === "morning_brief")
        return this.followUse(routine, hold, readings, needed);
      const row = known.get(key);
      if (needed || !maySlow(routine, fed)) {
        if (hold || row?.since) await this.asBefore(routine, hold, false);
        return;
      }
      await this.followReading(routine, row, hold, readings.last(routine));
    });
  }

  private async followReading(
    routine: Routine,
    known: RhythmRow | undefined,
    hold: HoldRow | undefined,
    readAt: number,
  ): Promise<void> {
    const { botId, id, lastRun, nextRunAt } = routine;
    if (!known) {
      // Whether somebody read what came before the first look, nobody knows.
      const runAt = new Date(lastRun?.at ?? 0);
      await this.db
        .insert(routineRhythm)
        .values({ botId, routineId: id, runAt })
        .onConflictDoNothing();
      return;
    }
    if (known.since && readAt >= known.since.getTime()) {
      // One catch-up run covers the times that were left out, unless it is running already.
      const missed = leftOut(known) || Boolean(hold?.dueAt && hold.dueAt.getTime() <= this.now());
      const covered = routine.running || (lastRun !== null && lastRun.at > known.runAt.getTime());
      const runs = hold !== undefined || (routine.status === "on" && !routine.waits);
      return this.asBefore(routine, hold, missed && !covered && runs);
    }
    const row = await this.countRun(routine, known);
    if (hold) {
      // A run that did more than report, or a person's word, ended the count under the wait.
      if (!row.since) return this.asBefore(routine, hold, false);
      if (isLeft(row, this.now())) {
        if (hold.until === null) return;
        await this.db.update(workHold).set({ until: null }).where(holdAt(hold));
        return this.changed();
      }
      if (hold.until === null || hold.until.getTime() > this.now()) return;
      if (!(await this.sources.mayStart(botId))) return;
      await this.start(routine, hold);
      await this.db.delete(workHold).where(holdAt(hold));
      await this.db
        .update(routineRhythm)
        .set({ toSkip: Math.max(0, row.toSkip - 1), skipped: row.skipped + 1 })
        .where(rhythmAt(routine));
      return this.changed();
    }
    if (routine.status !== "on" || routine.waits || routine.running) return;
    if (nextRunAt === null || nextRunAt <= this.now() || !row.since) return;
    const left = isLeft(row, this.now());
    if (!left && row.toSkip === 0) return;
    const until = left ? null : new Date(nextRunAt);
    await this.hold(routine, { cause: "unread", until, skip: true, at: row.since });
  }

  /** Counts a run that ended since the last look, if it brought something to read. */
  private async countRun(routine: Routine, row: RhythmRow): Promise<RhythmRow> {
    const { botId, id, lastRun } = routine;
    if (!lastRun || lastRun.at <= row.runAt.getTime()) return row;
    const run = lastRun.outcome === "ok" ? await this.sources.latest(botId, id) : null;
    const known = run?.endedAt != null && lastRun.at - run.endedAt * 1000 < HISTORY_MS;
    if (lastRun.outcome === "ok" && !known && this.now() - lastRun.at < HISTORY_MS) return row;
    let next: RhythmRow = { ...row, runAt: new Date(lastRun.at) };
    if (run?.output && known && !run.quiet) {
      const calls = await this.db
        .select({ tool: botAction.tool, summary: botAction.summary })
        .from(botAction)
        .where(and(eq(botAction.botId, botId), eq(botAction.session, run.id)));
      if (onlyReported(run, calls)) {
        next.unread += 1;
        next.since ??= next.runAt;
        next.toSkip = timesToLeaveOut(next, this.now());
      } else next = { ...next, unread: 0, since: null, toSkip: 0, skipped: 0 };
    }
    await this.db.update(routineRhythm).set(next).where(rhythmAt(routine));
    return next;
  }

  /** The standard brief looks at the whole company, so it waits only while nobody is there at all. */
  private async followUse(
    routine: Routine,
    hold: HoldRow | undefined,
    { used }: Readings,
    needed: boolean,
  ): Promise<void> {
    const away = !needed && used !== null && this.now() - used >= AWAY_MS;
    if (hold) {
      if (away) return;
      const missed = hold.dueAt !== null && hold.dueAt.getTime() <= this.now();
      return this.asBefore(routine, hold, missed && !needed);
    }
    if (!away || routine.status !== "on" || routine.waits || routine.running) return;
    await this.hold(routine, { cause: "unread", until: null, skip: true, at: new Date(used) });
  }

  /** Lets the routine run at each of its times again, and once at once when `catchUp`. */
  private async asBefore(
    routine: Routine,
    hold: HoldRow | undefined,
    catchUp: boolean,
  ): Promise<void> {
    const { botId, id } = routine;
    if ((hold || catchUp) && !(await this.sources.mayStart(botId))) return;
    if (hold) {
      await this.start(routine, hold);
      await this.db.delete(workHold).where(holdAt(hold));
      this.changed();
    }
    await startOver(this.db, routine);
    if (catchUp) await this.sources.runNow(botId, id);
  }

  /** The Bot, or the routine's own model, no longer works on the account that is out. */
  private async movedAway(hold: HoldRow, routine: Routine | undefined): Promise<boolean> {
    if (hold.cause !== "account") return false;
    const pinned = hold.kind === "routine" ? (routine?.model ?? null) : null;
    if (!pinned && (await this.accountOf(hold.botId)) === null) return false;
    return (await this.outFor(hold.botId, pinned)) === null;
  }

  /** Whether the plan has room again; when it does not, the wait goes on to its next reset. */
  private async limitOver(hold: HoldRow): Promise<boolean> {
    const plan = await this.sources.plan(hold.botId).catch(() => null);
    if (plan?.left !== 0 || !plan.resetsAt || plan.resetsAt <= this.now()) return true;
    await this.db
      .update(workHold)
      .set({ until: new Date(plan.resetsAt) })
      .where(holdAt(hold));
    this.changed();
    return false;
  }

  /** Switches the routine on again. A run whose time passed meanwhile happens once, unless skipped. */
  private async start(routine: Routine, { dueAt, skip, cause, at }: HoldRow): Promise<void> {
    const { botId, id, schedule, ifMissed } = routine;
    const late = dueAt !== null && dueAt.getTime() <= this.now();
    const once = schedule.kind === "once";
    // The limit refused this run as it began, so Hermes holds it for done.
    const refused = cause === "allowance" && late && dueAt < at;
    // Hermes catches a late run up by itself, but not for a one-off or a routine that leaves runs out.
    const byHand = late && !skip && (once || refused || ifMissed === "skip");
    if (!late || !once) await this.sources.setRoutine(botId, id, true, late && (skip || byHand));
    if (byHand) await this.sources.runNow(botId, id);
  }

  // ── What a person does ────────────────────────────────────────────────────

  /**
   * A person turns the routine on or off, or runs it now, while it may be waiting. Their word stands:
   * it is not held again for the same trouble, and `run` says how a paused one is tried.
   */
  async personActs(
    botId: string,
    routineId: string,
    act: "on" | "off" | "run",
  ): Promise<{ held: boolean; restore(): Promise<void> }> {
    const at = holdAt({ botId, kind: "routine", workId: routineId });
    const [hold] = await this.db.select().from(workHold).where(at);
    if (act === "on")
      await this.db
        .update(routineWatch)
        .set({ cause: null, failures: 0, firstAt: null })
        .where(and(eq(routineWatch.botId, botId), eq(routineWatch.routineId, routineId)));
    if (act === "run") await this.ranAgain(botId, routineId);
    if (act !== "off") await startOver(this.db, { botId, id: routineId });
    if (!hold) return { held: false, restore: async () => undefined };
    if (act === "off" || hold.cause === "unread" || (act === "on" && hold.cause === "failures"))
      await this.db.delete(workHold).where(at);
    else
      await this.db
        .update(workHold)
        .set({ state: hold.cause === "failures" ? "trying" : "passed" })
        .where(at);
    this.changed();
    return {
      held: hold.state === "held",
      restore: async () => {
        await this.db
          .insert(workHold)
          .values(hold)
          .onConflictDoUpdate({
            target: [workHold.botId, workHold.kind, workHold.workId],
            set: { state: hold.state },
          });
        this.changed();
      },
    };
  }

  /** Takes a pause back: the routine is on again from its next time. False when it is gone. */
  async undoPause(
    actor: Actor,
    { botId, routineId, name }: { botId: string; routineId: string; name: string },
    entry: string,
  ): Promise<boolean> {
    const { restore } = await this.personActs(botId, routineId, "on");
    try {
      await this.sources.setRoutine(botId, routineId, true, true);
    } catch (error) {
      await restore();
      if (error instanceof RoutineGone) return false;
      throw error;
    }
    await this.db.transaction(async (tx) => {
      await recordChange(tx, {
        actor,
        at: await entryMoment(tx, this.now()),
        subject: "routine",
        subjectId: `${botId}/${routineId}`,
        before: { on: false, name },
        after: { on: true, name },
        undoes: entry,
      });
    });
    return true;
  }

  /**
   * Whether the run that waits is left out when the wait ends; false when none waits. A run that is
   * not due yet happens at its own time if the wait ends before, so only a limit's can be left out.
   */
  async skip(botId: string, routineId: string, skip: boolean): Promise<boolean> {
    const changed = await this.db
      .update(workHold)
      .set({ skip })
      .where(
        and(
          holdAt({ botId, kind: "routine", workId: routineId }),
          eq(workHold.state, "held"),
          ne(workHold.cause, "failures"),
          ne(workHold.cause, "unread"),
          or(eq(workHold.cause, "limit"), lte(workHold.dueAt, new Date(this.now()))),
        ),
      )
      .returning({ id: workHold.workId });
    if (changed.length > 0) this.changed();
    return changed.length > 0;
  }

  /** A routine run again needs no offer any more. */
  private async ranAgain(botId: string, routineId: string): Promise<void> {
    const rows = await this.db.select().from(repair);
    for (const { id, failed } of rows) {
      const left = failed.filter((each) => each.botId !== botId || each.routineId !== routineId);
      if (left.length === failed.length) continue;
      await this.db.update(repair).set({ failed: left }).where(eq(repair.id, id));
      this.changed();
    }
  }
}

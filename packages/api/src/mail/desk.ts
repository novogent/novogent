import { createHash, randomBytes } from "node:crypto";

import { openAccount } from "@novogent/auth/people";
import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { botMail, botMailbox, personMail } from "@novogent/db/schema/mail";
import type { mailAddress, teammates } from "@novogent/hermes";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
} from "drizzle-orm";

import { MAIL_MB, MAILS_AN_HOUR, MY_MAIL_MAX, type LinkRefusal } from "../schemas/mail";
import { answerSubject, mailTurn, plainSubject } from "./turn";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** How often a mailbox is looked at, and how often a mail under way is. */
const LOOK_MS = MINUTE;
const STEP_MS = 5_000;
/** A mail that could not be started or finished by then is given up, and its person is told. */
const GIVEN_UP_MS = 3 * DAY;
const KEPT_MS = 30 * DAY;
/** Answered ones stay longer: a later mail of the thread goes on in the same topic by them. */
const THREADED_MS = 90 * DAY;
const KEPT_MAX = 500;
const LINK_MS = DAY;
const LINKS_AN_HOUR = 5;
/** How much of an answer goes into its mail; the link to the chat stands below it. */
const ANSWER_MAX = 100_000;

export type MailboxRow = typeof botMailbox.$inferSelect;
export type MailRow = typeof botMail.$inferSelect;
type Reason = NonNullable<MailRow["reason"]>;

/** Why no link was sent, or why one did not confirm an address. */
export class LinkRefused extends Error {
  constructor(readonly reason: LinkRefusal) {
    super(reason);
  }
}
export class LinkExpired extends Error {}

export interface MailTurn {
  userId: string;
  botId: string;
  topic: string;
  delivery: string;
  text: string;
}
export interface Invited {
  userId: string;
  address: string;
  key: string;
  botId: string;
}

export interface MailSources {
  db: Database;
  look(box: MailboxRow): Promise<mailAddress.MailLook>;
  take(box: MailboxRow, mail: MailRow): Promise<mailAddress.MailTake>;
  send(botId: string, mail: mailAddress.OutgoingMail): Promise<mailAddress.MailSent>;
  /** Whether the person may write to the Bot and give it work now. */
  may(userId: string, botId: string): Promise<boolean>;
  /** `go` once nothing holds the Bot and it keeps its people apart; `gone` for a deleted Bot. */
  ready(userId: string, botId: string): Promise<"go" | "held" | "gone">;
  /** Whether the topic is still the person's own conversation with the Bot. */
  holds(userId: string, botId: string, topic: string): Promise<boolean>;
  openTopic(userId: string, botId: string, title: string): Promise<string>;
  /** Gives the Bot its turn for the person, or reads how the one with this delivery stands. */
  work(turn: MailTurn): Promise<teammates.TeammateAnswer>;
  deliveryId(): string;
  /** What stands around an answer, in the person's language. */
  letter(
    mail: { userId: string; botId: string; topic: string },
    reply: string,
  ): Promise<{ name: string; text: string }>;
  /** The mail that asks somebody to confirm an address. */
  invitation(to: Invited): Promise<{ name: string; subject: string; text: string }>;
  now?: () => number;
  log?: (line: string) => void;
}

const digestOf = (key: string) => createHash("sha256").update(`mail:${key}`).digest("hex");
const answerKey = (delivery: string) => `novogent-${delivery}`;
const ANSWER_ID = /^<novogent-([0-9a-f]{32})@/;
const newId = () => randomBytes(12).toString("base64url");

/** The person whose mail a delivery brought; undefined for any other delivery. */
export async function mailOfDelivery(
  db: Pick<Database, "select">,
  delivery: string,
): Promise<string | null | undefined> {
  const [mail] = await db
    .select({ userId: botMail.userId })
    .from(botMail)
    .where(eq(botMail.delivery, delivery));
  return mail?.userId;
}

/**
 * The mail people send to their Bots' addresses. It looks into each mailbox once a minute without a
 * model. Only a mail its server proved to come from an address a person of the company confirmed
 * starts work, with that person's rights and never more; anything else is listed and answered by
 * nobody. A mail is given to its Bot once, and its answer goes to that person alone.
 */
export class MailDesk {
  private readonly db: Database;
  private readonly now: () => number;
  private readonly listeners = new Set<() => void>();
  private readonly busy = new Set<string>();
  /** Bots whose last look left mail behind, looked at again without the minute's wait. */
  private readonly behind = new Set<string>();
  /** When links went out, by the person they were for. */
  private readonly links = new Map<string, number[]>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;
  private readonly running = new Set<Promise<void>>();

  constructor(private readonly sources: MailSources) {
    this.db = sources.db;
    this.now = sources.now ?? Date.now;
  }

  /** Calls `listener` when a mailbox, an address or a mail changed. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(): void {
    for (const listener of this.listeners) listener();
  }

  start(): void {
    this.stopped = false;
    this.next(0);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await Promise.all(this.running);
  }

  private next(after: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      void this.beginRound()
        .catch((error: unknown) => this.sources.log?.(`mail: ${String(error)}`))
        .finally(() => this.next(STEP_MS));
    }, after);
    this.timer.unref?.();
  }

  /** Starts on every mailbox nobody is at; one whose computer is away holds up no other. */
  private async beginRound(): Promise<void> {
    for (const box of await this.db.select().from(botMailbox)) {
      const work = this.at(box);
      this.running.add(work);
      void work.finally(() => this.running.delete(work));
    }
  }

  /** One round over every mailbox, finished when it answers. */
  async round(): Promise<void> {
    await this.beginRound();
    await Promise.all(this.running);
  }

  private async at(box: MailboxRow): Promise<void> {
    if (this.busy.has(box.botId)) return;
    this.busy.add(box.botId);
    try {
      const due =
        this.behind.has(box.botId) || this.now() - (box.lookedAt?.getTime() ?? 0) >= LOOK_MS;
      if (due) await this.look(box);
      const open = await this.db
        .select()
        .from(botMail)
        .where(
          and(
            eq(botMail.botId, box.botId),
            // One that waits needs its mailbox, which is asked no more often than looked at.
            inArray(
              botMail.state,
              due ? ["waiting", "working", "sending"] : ["working", "sending"],
            ),
          ),
        )
        .orderBy(asc(botMail.at));
      for (const mail of open) {
        await this.advance(box, mail).catch(async (error: unknown) => {
          this.sources.log?.(`mail: ${String(error)}`);
          if (this.now() - mail.at.getTime() > GIVEN_UP_MS) await this.fail(mail, "work");
        });
      }
    } catch (error) {
      this.sources.log?.(`mail: ${String(error)}`);
    } finally {
      this.busy.delete(box.botId);
    }
  }

  // ── Looking and judging ───────────────────────────────────────────────────────────────────────

  private async look(box: MailboxRow): Promise<void> {
    const lookedAt = new Date(this.now());
    const looked = await this.sources
      .look(box)
      // A computer that is away or a plugin that failed says as little as a mailbox that is.
      .catch((error: unknown) => {
        this.sources.log?.(`mail: ${String(error)}`);
        return { trouble: "unreachable" as const };
      });
    if (looked.trouble === null && looked.more) this.behind.add(box.botId);
    else this.behind.delete(box.botId);
    const same = eq(botMailbox.botId, box.botId);
    if (looked.trouble !== null) {
      await this.db.update(botMailbox).set({ lookedAt, trouble: looked.trouble }).where(same);
      if (box.trouble !== looked.trouble) this.changed();
      return;
    }
    const rows: (typeof botMail.$inferInsert)[] = [];
    for (const head of looked.mails)
      if (!(await this.isCopy(box.botId, head, rows)))
        rows.push(await this.judged(box, looked.validity, head, rows));
    await this.db.transaction(async (tx) => {
      // Nothing for an address turned off or moved to another mailbox while it was read.
      const [still] = await tx
        .update(botMailbox)
        .set({
          lookedAt,
          trouble: null,
          uidValidity: looked.validity,
          lastUid: looked.last,
        })
        .where(and(same, eq(botMailbox.mailbox, box.mailbox), eq(botMailbox.address, box.address)))
        .returning({ botId: botMailbox.botId });
      if (still && rows.length > 0) await tx.insert(botMail).values(rows).onConflictDoNothing();
    });
    await this.tidy(box.botId);
    if (rows.length > 0 || box.trouble !== null) this.changed();
  }

  /**
   * Whether the Bot already got this very mail as work: it was moved in its mailbox, delivered
   * twice, or sent on by somebody else who has it, whose copy bears the same proof.
   */
  private async isCopy(
    botId: string,
    { id, from, proven }: mailAddress.MailHead,
    before: readonly (typeof botMail.$inferInsert)[],
  ): Promise<boolean> {
    if (!id || !proven) return false;
    if (
      before.some((mail) => mail.messageId === id && mail.sender === from && mail.state !== "kept")
    )
      return true;
    const [held] = await this.db
      .select({ id: botMail.id })
      .from(botMail)
      .where(
        and(
          eq(botMail.botId, botId),
          eq(botMail.messageId, id),
          eq(botMail.sender, from),
          ne(botMail.state, "kept"),
        ),
      )
      .limit(1);
    return held !== undefined;
  }

  /** What becomes of a mail, by its head alone. `before` are those of the same look. */
  private async judged(
    box: MailboxRow,
    validity: number,
    head: mailAddress.MailHead,
    before: readonly (typeof botMail.$inferInsert)[],
  ): Promise<typeof botMail.$inferInsert> {
    const { botId } = box;
    const [known] = head.from
      ? await this.db
          .select({ userId: personMail.userId })
          .from(personMail)
          .where(and(eq(personMail.address, head.from), isNotNull(personMail.confirmedAt)))
      : [];
    const userId = known?.userId ?? null;
    const reason = await this.reasonFor(head, userId, botId, before);
    const now = new Date(this.now());
    return {
      id: newId(),
      botId,
      uidValidity: validity,
      uid: head.uid,
      messageId: head.id,
      thread: head.thread,
      sender: head.from,
      senderName: head.name,
      subject: head.subject,
      userId,
      state: reason ? "kept" : "waiting",
      reason,
      // Somebody who writes in a person's name again and again fills no list of theirs.
      seenAt:
        reason === "automated" ||
        (reason === "unproven" && userId && (await this.toldLately(userId, before)))
          ? now
          : null,
      at: now,
    };
  }

  private async reasonFor(
    head: mailAddress.MailHead,
    userId: string | null,
    botId: string,
    before: readonly (typeof botMail.$inferInsert)[],
  ): Promise<Reason | null> {
    if (head.automated) return "automated";
    if (!userId) return "unknown";
    if (!head.proven) return "unproven";
    if (!(await this.sources.may(userId, botId))) return "rights";
    if (head.size > MAIL_MB * 1024 * 1024) return "large";
    const [started] = await this.db
      .select({ mails: count() })
      .from(botMail)
      .where(
        and(
          eq(botMail.userId, userId),
          ne(botMail.state, "kept"),
          gte(botMail.at, new Date(this.now() - HOUR)),
        ),
      );
    const now = before.filter((mail) => mail.userId === userId && mail.state !== "kept").length;
    return (started?.mails ?? 0) + now >= MAILS_AN_HOUR ? "many" : null;
  }

  private async toldLately(
    userId: string,
    before: readonly (typeof botMail.$inferInsert)[],
  ): Promise<boolean> {
    if (before.some((mail) => mail.userId === userId && mail.reason === "unproven")) return true;
    const [told] = await this.db
      .select({ id: botMail.id })
      .from(botMail)
      .where(
        and(
          eq(botMail.userId, userId),
          eq(botMail.reason, "unproven"),
          gte(botMail.at, new Date(this.now() - DAY)),
        ),
      )
      .limit(1);
    return told !== undefined;
  }

  private async tidy(botId: string): Promise<void> {
    // The link of an address nobody confirmed ended long ago, and it may be a stranger's.
    await this.db
      .delete(personMail)
      .where(
        and(isNull(personMail.confirmedAt), lt(personMail.sentAt, new Date(this.now() - KEPT_MS))),
      );
    const kept = and(eq(botMail.botId, botId), eq(botMail.state, "kept"));
    await this.db
      .delete(botMail)
      .where(
        and(
          eq(botMail.botId, botId),
          or(
            and(eq(botMail.state, "kept"), lt(botMail.at, new Date(this.now() - KEPT_MS))),
            and(
              inArray(botMail.state, ["answered", "failed"]),
              lt(botMail.at, new Date(this.now() - THREADED_MS)),
            ),
          ),
        ),
      );
    const [first] = await this.db
      .select({ at: botMail.at })
      .from(botMail)
      .where(kept)
      .orderBy(desc(botMail.at))
      .limit(1)
      .offset(KEPT_MAX);
    if (first) await this.db.delete(botMail).where(and(kept, lt(botMail.at, first.at)));
  }

  // ── Working on a mail and answering it ────────────────────────────────────────────────────────

  private async advance(box: MailboxRow, mail: MailRow): Promise<void> {
    const { userId } = mail;
    if (!userId) return this.fail(mail, "work");
    // The server stopped while the answer went out: sending it again could send it twice.
    if (mail.state === "sending") return this.fail(mail, "unsent");
    if (mail.state === "waiting") {
      const begun = await this.begin(box, mail, userId);
      if (!begun) return;
      return this.follow(begun, userId);
    }
    return this.follow(mail, userId);
  }

  private async set(mail: MailRow, values: Partial<typeof botMail.$inferInsert>): Promise<MailRow> {
    const [row] = await this.db
      .update(botMail)
      .set(values)
      .where(eq(botMail.id, mail.id))
      .returning();
    if (!row) throw new Error("The mail is no longer on record");
    this.changed();
    return row;
  }

  private async fail(mail: MailRow, failure: NonNullable<MailRow["failure"]>): Promise<void> {
    await this.set(mail, { state: "failed", failure, given: null });
  }

  /** Reads the mail's words and keeps the turn that brings them; null while it cannot start. */
  private async begin(box: MailboxRow, mail: MailRow, userId: string): Promise<MailRow | null> {
    if (
      !(await this.confirmed(userId, mail.sender)) ||
      !(await this.sources.may(userId, box.botId))
    ) {
      await this.set(mail, { state: "kept", reason: "rights" });
      return null;
    }
    const ready = await this.sources.ready(userId, box.botId);
    if (ready !== "go") {
      if (ready === "gone" || this.now() - mail.at.getTime() > GIVEN_UP_MS)
        await this.fail(mail, "work");
      return null;
    }
    // Before the words are read, because reading them again keeps their files again.
    const topic =
      mail.topic ??
      (await this.threadOf(mail, userId)) ??
      (await this.sources.openTopic(userId, box.botId, plainSubject(mail.subject)));
    if (!mail.topic) await this.set(mail, { topic });
    const taken = await this.sources.take(box, mail);
    // The look tells of a mailbox in trouble; the mail waits until it can be read again.
    if (taken.trouble !== null) {
      if (this.now() - mail.at.getTime() > GIVEN_UP_MS) await this.fail(mail, "read");
      return null;
    }
    if (!taken.mail) {
      await this.fail(mail, "read");
      return null;
    }
    const [person] = await this.db
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, userId));
    return this.set(mail, {
      state: "working",
      delivery: this.sources.deliveryId(),
      given: mailTurn({ id: mail.id, subject: mail.subject, by: person?.name ?? "" }, taken.mail),
    });
  }

  private async confirmed(userId: string, address: string): Promise<boolean> {
    const [row] = await this.db
      .select({ address: personMail.address })
      .from(personMail)
      .where(
        and(
          eq(personMail.userId, userId),
          eq(personMail.address, address),
          isNotNull(personMail.confirmedAt),
        ),
      );
    return row !== undefined;
  }

  /** The topic an earlier mail of the thread is worked on in, by the person's own mails alone. */
  private async threadOf(mail: MailRow, userId: string): Promise<string | null> {
    if (mail.thread.length === 0) return null;
    const answers = mail.thread.flatMap((id) => ANSWER_ID.exec(id)?.[1] ?? []);
    const [earlier] = await this.db
      .select({ topic: botMail.topic })
      .from(botMail)
      .where(
        and(
          eq(botMail.botId, mail.botId),
          eq(botMail.userId, userId),
          isNotNull(botMail.topic),
          or(inArray(botMail.messageId, mail.thread), inArray(botMail.delivery, answers)),
        ),
      )
      .orderBy(desc(botMail.at))
      .limit(1);
    const topic = earlier?.topic;
    return topic && (await this.sources.holds(userId, mail.botId, topic)) ? topic : null;
  }

  /** Gives the Bot the mail, or reads how far it is, and answers the person once it is done. */
  private async follow(mail: MailRow, userId: string): Promise<void> {
    const { botId, topic, delivery, given } = mail;
    if (!topic || !delivery || !given) return this.fail(mail, "work");
    const answer = await this.sources.work({ userId, botId, topic, delivery, text: given });
    if (answer.status === "waiting") {
      if (this.now() - mail.at.getTime() > GIVEN_UP_MS) await this.fail(mail, "work");
      return;
    }
    if (answer.status === "failed" || !answer.reply.trim()) return this.fail(mail, "work");
    // Somebody who lost their access while the Bot worked gets nothing of it.
    if (!(await this.confirmed(userId, mail.sender)) || !(await this.sources.may(userId, botId)))
      return this.fail(mail, "unsent");
    const [box] = await this.db.select().from(botMailbox).where(eq(botMailbox.botId, botId));
    if (!box) return;
    const { name, text } = await this.sources.letter(
      { userId, botId, topic },
      answer.reply.slice(0, ANSWER_MAX),
    );
    const sending = await this.set(mail, { state: "sending", given: null });
    const sent = await this.sources
      .send(botId, {
        address: box.address,
        name,
        to: mail.sender,
        subject: answerSubject(mail.subject).slice(0, 380),
        text,
        key: answerKey(delivery),
        answers: mail.messageId,
        thread: mail.thread,
      })
      .catch((error: unknown) => {
        this.sources.log?.(`mail: ${String(error)}`);
        return null;
      });
    if (sent?.trouble === null && sent.sent) await this.set(sending, { state: "answered" });
    else await this.fail(sending, "unsent");
  }

  // ── A Bot's address ───────────────────────────────────────────────────────────────────────────

  async box(botId: string): Promise<MailboxRow | null> {
    const [box] = await this.db.select().from(botMailbox).where(eq(botMailbox.botId, botId));
    return box ?? null;
  }

  /**
   * Whether another Bot already gets the mail this one would: it has the address, or either of the
   * two takes everything the mailbox gets and the other is no plus form of it.
   */
  async isTaken(botId: string, { address, mailbox }: { address: string; mailbox: string }) {
    const others = await this.db.select().from(botMailbox).where(ne(botMailbox.botId, botId));
    const [local, domain] = mailbox.split("@");
    const plus = (each: string) => each.startsWith(`${local}+`) && each.endsWith(`@${domain}`);
    return others.some(
      (other) =>
        other.address === address ||
        (other.mailbox === mailbox &&
          ((address === mailbox && !plus(other.address)) ||
            (other.address === mailbox && !plus(address)))),
    );
  }

  /** Keeps the address; mail counts from the next look on. */
  async keepBox(
    box: Pick<MailboxRow, "botId" | "address" | "mailbox" | "receiver" | "setUpBy">,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [held] = await tx.select().from(botMailbox).where(eq(botMailbox.botId, box.botId));
      // Another mailbox numbers its mails from the start, so the old ones go with the old one.
      if (held && held.mailbox !== box.mailbox)
        await tx.delete(botMailbox).where(eq(botMailbox.botId, box.botId));
      await tx
        .insert(botMailbox)
        .values({ ...box, createdAt: new Date(this.now()) })
        .onConflictDoUpdate({
          target: botMailbox.botId,
          set: { ...box, trouble: null, lookedAt: null },
        });
    });
    this.changed();
  }

  async dropBox(botId: string): Promise<void> {
    await this.db.delete(botMailbox).where(eq(botMailbox.botId, botId));
    this.changed();
  }

  /** What came and started nothing, the newest first. */
  others(botId: string): Promise<MailRow[]> {
    return this.db
      .select()
      .from(botMail)
      .where(and(eq(botMail.botId, botId), eq(botMail.state, "kept")))
      .orderBy(desc(botMail.at), desc(botMail.uid))
      .limit(KEPT_MAX);
  }

  async keptMail(botId: string, id: string): Promise<MailRow | null> {
    const [mail] = await this.db
      .select()
      .from(botMail)
      .where(and(eq(botMail.id, id), eq(botMail.botId, botId), eq(botMail.state, "kept")));
    return mail ?? null;
  }

  async forget(id: string): Promise<void> {
    await this.db.delete(botMail).where(and(eq(botMail.id, id), eq(botMail.state, "kept")));
    this.changed();
  }

  // ── A person's addresses ──────────────────────────────────────────────────────────────────────

  addresses(userId: string) {
    return this.db
      .select()
      .from(personMail)
      .where(eq(personMail.userId, userId))
      .orderBy(asc(personMail.address));
  }

  /** Whose confirmed address it is; a closed account keeps none from the people who are here. */
  private async holderOf(db: Pick<Database, "select">, address: string): Promise<string | null> {
    const [held] = await db
      .select({ userId: personMail.userId })
      .from(personMail)
      .innerJoin(user, eq(user.id, personMail.userId))
      .where(and(eq(personMail.address, address), isNotNull(personMail.confirmedAt), openAccount));
    return held?.userId ?? null;
  }

  /** Mails a link to the address, which becomes the person's once they open it signed in. */
  async invite(botId: string, userId: string, address: string): Promise<void> {
    const box = await this.box(botId);
    if (!box) throw new LinkRefused("noMailbox");
    if (await this.holderOf(this.db, address)) throw new LinkRefused("taken");
    const [mine] = await this.db
      .select({ held: count() })
      .from(personMail)
      .where(and(eq(personMail.userId, userId), ne(personMail.address, address)));
    const recent = (this.links.get(userId) ?? []).filter((at) => at > this.now() - HOUR);
    if ((mine?.held ?? 0) >= MY_MAIL_MAX || recent.length >= LINKS_AN_HOUR)
      throw new LinkRefused("tooMany");
    this.links.set(userId, [...recent, this.now()]);
    const key = randomBytes(32).toString("base64url");
    const letter = await this.sources.invitation({ userId, address, key, botId });
    const sent = await this.sources
      .send(botId, {
        ...letter,
        address: box.address,
        to: address,
        key: `novogent-link-${randomBytes(16).toString("hex")}`,
        answers: null,
        thread: [],
      })
      .catch((error: unknown) => {
        this.sources.log?.(`mail: ${String(error)}`);
        return null;
      });
    // One that may have gone is kept: its link works if it arrives.
    if (sent && (sent.trouble !== null || !sent.sent)) throw new LinkRefused("unsent");
    const row = { keyDigest: digestOf(key), sentAt: new Date(this.now()) };
    await this.db
      .insert(personMail)
      .values({ userId, address, ...row })
      .onConflictDoUpdate({ target: [personMail.userId, personMail.address], set: row });
    this.changed();
  }

  /** The address the link confirms for the person signed in; it works once and for a day. */
  async confirm(userId: string, key: string): Promise<string> {
    const [row] = await this.db
      .select()
      .from(personMail)
      .where(
        and(
          eq(personMail.userId, userId),
          eq(personMail.keyDigest, digestOf(key)),
          gt(personMail.sentAt, new Date(this.now() - LINK_MS)),
        ),
      );
    if (!row) throw new LinkExpired();
    const { address } = row;
    await this.db.transaction(async (tx) => {
      const holder = await this.holderOf(tx, address);
      if (holder && holder !== userId) throw new LinkRefused("taken");
      // A closed account's own claim ends here: one address is one person's.
      await tx
        .delete(personMail)
        .where(
          and(
            eq(personMail.address, address),
            ne(personMail.userId, userId),
            isNotNull(personMail.confirmedAt),
          ),
        );
      await tx
        .update(personMail)
        .set({ keyDigest: null, confirmedAt: new Date(this.now()) })
        .where(and(eq(personMail.userId, userId), eq(personMail.address, address)));
    });
    this.changed();
    return address;
  }

  async removeAddress(userId: string, address: string): Promise<void> {
    await this.db
      .delete(personMail)
      .where(and(eq(personMail.userId, userId), eq(personMail.address, address)));
    this.changed();
  }

  /** What the person still has to hear: mail in their name that started nothing, or no answer. */
  notices(userId: string) {
    return this.db
      .select({ mail: botMail, address: botMailbox.address })
      .from(botMail)
      .innerJoin(botMailbox, eq(botMailbox.botId, botMail.botId))
      .where(
        and(
          eq(botMail.userId, userId),
          isNull(botMail.seenAt),
          inArray(botMail.state, ["kept", "failed"]),
        ),
      )
      .orderBy(desc(botMail.at))
      .limit(50);
  }

  async seeNotice(userId: string, id: string): Promise<void> {
    await this.db
      .update(botMail)
      .set({ seenAt: new Date(this.now()) })
      .where(and(eq(botMail.id, id), eq(botMail.userId, userId)));
    this.changed();
  }
}

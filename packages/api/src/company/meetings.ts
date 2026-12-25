import { randomUUID } from "node:crypto";

import { openAccount } from "@novogent/auth/people";
import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { meetingNote, meetingWords } from "@novogent/db/schema/meetings";
import { NoSuchBot, type meetings } from "@novogent/hermes";
import { loadFixedT, matchLanguage } from "@novogent/i18n/catalog";
import { and, desc, eq, gt, isNotNull, lte, ne, or } from "drizzle-orm";

import { accessFor, type Access } from "../access/access";
import { standingOf } from "../access/authority";
import { countOwnReading, MEETING_NOTES } from "../apps/ask-limits";
import type { Context } from "../context";
import {
  CALL_LANGUAGES,
  MEETING_HOURS,
  MEETING_WORDS_DAYS,
  meetingEndSchema,
  meetLink,
  notesTroubleSchema,
  type CallLanguage,
  type Meeting,
  type MeetingEnd,
  type MeetingNotes,
  type MeetingRefusal,
  type MeetingsPage,
  type NotesTrouble,
  type UpcomingMeeting,
} from "../schemas/meetings";
import { START_APPS } from "../schemas/routine-starts";
import { runMeetingAction } from "./ability-dispatch";
import { readAppearance } from "./appearance";
import { BindingError } from "./bindings";
import { budgetDesk } from "./budget";
import { createCompanyCard } from "./company-board";
import { companyDirectory, type CompanySource } from "./installations";
import { companyHold } from "./meter";
import { installationLanguage, personLanguage } from "./person-language";
import { ownAccounts } from "./sent-mail";

// The notes of one Google Meet call a person sent a Bot to. Hermes's official plugin joins (rung 2)
// and Novogent's plugin holds it to the notice in the call's chat (rung 3); this server follows the
// call, keeps the words for 30 days for the person who asked, and has the Bot's model write the notes.

const LOOK_MS = 3_000;
/** A call whose computer still knows nothing of it after this long never began. */
const BEGUN_MS = 2 * 60_000;
/** The plugin leaves on its own before this; a call that still runs lost its computer. */
const LONGEST_MS = (MEETING_HOURS + 1) * 3_600_000;
/** The writing of a long call takes several model calls of up to four minutes. */
const WRITING_MS = 30 * 60_000;
/** Words that could not be fetched this many times are left to the Bot's computer, which deletes them. */
const FETCHES = 40;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const HOURS_A_DAY = 24;
const LISTED = 50;

type Reader = Pick<Database, "select">;
/** The company, with the folder that names the installation's language. */
type Company = CompanySource & Pick<Context, "installation">;
type Asker = Company & { access: Access };
type Row = typeof meetingNote.$inferSelect;
type Words = (typeof meetingWords.$inferSelect)["words"];

export class MeetingNotFound extends Error {}

const toMeeting = (row: Row): Meeting => ({
  id: row.id,
  botId: row.botId,
  title: row.title,
  state: row.state,
  reason: meetingEndSchema.nullable().catch("failed").parse(row.reason),
  startedAt: row.startedAt.getTime(),
  noticeAt: row.noticeAt?.getTime() ?? null,
  endedAt: row.endedAt?.getTime() ?? null,
  captions: row.captions,
  notes: row.notes,
  trouble: notesTroubleSchema.nullable().catch("interrupted").parse(row.trouble),
});

const rowOf = async (db: Reader, id: string): Promise<Row | undefined> =>
  (await db.select().from(meetingNote).where(eq(meetingNote.id, id)))[0];

async function ownRow(db: Reader, userId: string, id: string): Promise<Row> {
  const row = await rowOf(db, id);
  if (row?.userId !== userId) throw new MeetingNotFound(id);
  return row;
}

async function wordsOf(db: Reader, id: string) {
  const [row] = await db
    .select()
    .from(meetingWords)
    .where(and(eq(meetingWords.meetingId, id), gt(meetingWords.forgetAt, new Date())));
  return row ?? null;
}

// Reading

/** The Bot's page: whether it can take notes, and the person's own calls with it. */
export async function meetingsPage(
  context: Asker,
  userId: string,
  botId: string,
  signal?: AbortSignal,
): Promise<MeetingsPage> {
  const [stands, rows] = await Promise.all([
    runMeetingAction(context, botId, { op: "ready" }, signal).catch(() => null),
    context.db
      .select()
      .from(meetingNote)
      .where(and(eq(meetingNote.userId, userId), eq(meetingNote.botId, botId)))
      .orderBy(desc(meetingNote.startedAt))
      .limit(LISTED),
  ]);
  const ready =
    stands === null
      ? "away"
      : stands.setup === "running"
        ? "settingUp"
        : stands.setup === "failed" && stands.ready === "missing"
          ? "failed"
          : stands.ready;
  return {
    ready,
    setsUp: context.access.owner,
    starts: context.access.may(botId, "assign"),
    meetings: rows.map(toMeeting),
  };
}

/** The person's call with this Bot whose card stands in the chat: running, or not looked at yet. */
export async function meetingCard(
  db: Reader,
  userId: string,
  botId: string,
): Promise<Meeting | null> {
  const [row] = await db
    .select()
    .from(meetingNote)
    .where(and(eq(meetingNote.userId, userId), eq(meetingNote.botId, botId)))
    .orderBy(desc(meetingNote.startedAt))
    .limit(1);
  return row && !row.seenAt ? toMeeting(row) : null;
}

const nameWords = (name: string) => name.toLocaleLowerCase().split(/\s+/).filter(Boolean);

/** Whether the name a call shows is one of these people's: the same, or one of them in short. */
function isHere(who: string, people: readonly string[][]): boolean {
  const called = nameWords(who);
  return people.some((name) => {
    const [short, long] = called.length < name.length ? [called, name] : [name, called];
    return short.length > 0 && short.every((word) => long.includes(word));
  });
}

export async function meetingNotes(
  db: Database,
  userId: string,
  id: string,
): Promise<MeetingNotes> {
  const row = await ownRow(db, userId, id);
  const [words, people] = await Promise.all([
    wordsOf(db, id),
    db.select({ name: user.name }).from(user).where(openAccount),
  ]);
  const names = people.map(({ name }) => nameWords(name));
  return {
    ...toMeeting(row),
    summary: row.summary,
    decisions: row.decisions,
    tasks: row.tasks.map((task) => ({ ...task, here: task.who ? isHere(task.who, names) : null })),
    words: words && { lines: words.words, forgetAt: words.forgetAt.getTime() },
  };
}

/** The Google Meet calls of the next day in the person's own calendars on this Bot's computer. */
export async function upcomingMeetings(
  context: Asker,
  userId: string,
  botId: string,
  signal?: AbortSignal,
): Promise<{ connected: boolean; meetings: UpcomingMeeting[] }> {
  const calendars = await ownAccounts(context, userId, botId, START_APPS.calendar, signal);
  const read = await Promise.all(
    calendars.map(({ name }) =>
      runMeetingAction(context, botId, { op: "upcoming", alias: name }, signal),
    ),
  );
  const connected = calendars.length > 0;
  if (connected && !read.some(({ value }) => value.read)) throw new BindingError("unreachable");
  const found = new Map<string, UpcomingMeeting>();
  for (const { value } of read)
    for (const { title, link, startsAt } of value.meetings)
      // A person in two calendars has the same call twice; each day of a series has the same link.
      found.set(`${link} ${startsAt}`, { title, link, startsAt: startsAt * 1000 });
  return {
    connected,
    meetings: [...found.values()].toSorted((a, b) => a.startsAt - b.startsAt),
  };
}

// The call

export interface MeetingWish {
  botId: string;
  link: string;
  title: string;
  language: CallLanguage;
}

/** What the Bot is called in the call and writes in its chat, in the language spoken there. */
async function introduction(db: Database, language: CallLanguage) {
  const { t } = await loadFixedT(matchLanguage([language]) ?? "en");
  // Meet shows about sixty letters of a name, and the notice has to fit one chat message.
  const company = ((await readAppearance(db)).name ?? t("app.name")).slice(0, 60);
  return { guest: t("meetings.guest", { company }), notice: t("meetings.notice", { company }) };
}

/** Sends the Bot to one call by the person's own press. */
export async function startMeeting(
  context: Asker,
  userId: string,
  { botId, link, title, language }: MeetingWish,
): Promise<{ id: string | null; refused: MeetingRefusal | null }> {
  const { db } = context;
  const refuse = (refused: MeetingRefusal) => ({ id: null, refused });
  const address = meetLink(link);
  if (!address) return refuse("link");
  if ((await companyHold(db)) || !(await budgetDesk(context).canStart(botId)))
    return refuse("held");
  if ((await runMeetingAction(context, botId, { op: "ready" })).ready !== "ready")
    return refuse("notReady");
  const { guest, notice } = await introduction(db, language);
  // The unique `running` decides between two presses at the same moment.
  const [row] = await db
    .insert(meetingNote)
    .values({
      id: randomUUID(),
      userId,
      botId,
      title,
      language,
      running: 1,
      state: "starting",
      startedAt: new Date(),
    })
    .onConflictDoNothing({ target: meetingNote.running })
    .returning();
  if (!row) return refuse("busy");
  await runMeetingAction(context, botId, {
    op: "join",
    meeting: row.id,
    link: address,
    guest,
    notice,
    language: CALL_LANGUAGES[language],
  }).catch(() => undefined);
  // A press that failed on the way may still have begun it, which following it tells.
  follow(context, row);
  return { id: row.id, refused: null };
}

/** Takes the Bot out of the call; its follower stores the words it has. */
export async function leaveMeeting(context: Company, userId: string, id: string): Promise<void> {
  const row = await ownRow(context.db, userId, id);
  if (row.state === "ended") return;
  await runMeetingAction(context, row.botId, { op: "leave", meeting: id });
  follow(context, row);
}

/** Closes the card in the chat of a call that ended. */
export async function seeMeeting(db: Database, userId: string, id: string): Promise<void> {
  await db
    .update(meetingNote)
    .set({ seenAt: new Date() })
    .where(
      and(eq(meetingNote.id, id), eq(meetingNote.userId, userId), eq(meetingNote.state, "ended")),
    );
}

/** Deletes the notes and the words, and takes the Bot out of a call that still runs. */
export async function deleteMeeting(context: Company, userId: string, id: string): Promise<void> {
  const row = await ownRow(context.db, userId, id);
  // Out of the call first: a Bot that cannot be reached stays on the page instead of in the call unseen.
  if (row.state !== "ended")
    await runMeetingAction(context, row.botId, { op: "leave", meeting: id });
  await context.db.delete(meetingNote).where(eq(meetingNote.id, id));
  await letGo(context, row);
}

/** Deletes the words before their time, also what the Bot's computer may still hold; the notes stay. */
export async function forgetWords(source: Company, userId: string, id: string): Promise<void> {
  const row = await ownRow(source.db, userId, id);
  await source.db.delete(meetingWords).where(eq(meetingWords.meetingId, id));
  if (row.state === "ended") await forgetAtBot(source, row);
}

const forgetDueWords = (db: Database) =>
  db.delete(meetingWords).where(lte(meetingWords.forgetAt, new Date()));

/** Has each Bot's computer delete words this server never fetched, once their time is over. */
async function sweepBots(source: CompanySource): Promise<void> {
  const { bots } = await companyDirectory(source);
  for (const { id } of bots)
    await runMeetingAction(source, id, { op: "sweep" }).catch(() => undefined);
}

// Following

/** Deletes what the Bot's computer keeps of an ended call; its own sweep gets what fails here. */
const forgetAtBot = (source: CompanySource, { id, botId }: Pick<Row, "id" | "botId">) =>
  runMeetingAction(source, botId, { op: "forget", meeting: id }).catch(() => undefined);

/** Ends a call nobody has a page for any more, and drops what the Bot's computer keeps of it. */
async function letGo(source: Company, { id, botId, job, state }: Row): Promise<void> {
  const quiet = () => undefined;
  if (state !== "ended")
    await runMeetingAction(source, botId, { op: "leave", meeting: id }).catch(quiet);
  await forgetAtBot(source, { id, botId });
  if (job) await runMeetingAction(source, botId, { op: "drop", job }).catch(quiet);
}

const running = (id: string) => and(eq(meetingNote.id, id), ne(meetingNote.state, "ended"));

/** Keeps the words, if any came, and ends the call in one step. */
async function finish(
  db: Database,
  row: Row,
  reason: MeetingEnd,
  words: Words,
  facts: Partial<Pick<Row, "noticeAt" | "captions">> = {},
): Promise<Row | undefined> {
  const now = new Date();
  return db.transaction(
    async (tx) => {
      const [ended] = await tx
        .update(meetingNote)
        .set({
          ...facts,
          state: "ended",
          running: null,
          reason,
          endedAt: now,
          // Until the writing begins, so a server that stops in between leaves a way to write them.
          ...(words.length > 0 ? { notes: "failed" as const, trouble: "interrupted" } : {}),
        })
        .where(running(row.id))
        .returning();
      if (ended && words.length > 0)
        await tx.insert(meetingWords).values({
          meetingId: row.id,
          words,
          forgetAt: new Date(now.getTime() + MEETING_WORDS_DAYS * DAY_MS),
        });
      return ended;
    },
    { behavior: "immediate" },
  );
}

async function fetchWords(source: CompanySource, { id, botId }: Row): Promise<Words> {
  const words: Words = [];
  let after: number | null = 0;
  while (after !== null) {
    const { value }: { value: meetings.MeetingWords } = await runMeetingAction(source, botId, {
      op: "words",
      meeting: id,
      after,
    });
    words.push(...value.words.map((word) => ({ ...word, at: Math.round(word.at * 1000) })));
    after = value.next !== null && value.next > after ? value.next : null;
  }
  return words;
}

const factsOf = ({ noticeAt, captions }: { noticeAt: number | null } & Pick<Row, "captions">) => ({
  noticeAt: noticeAt === null ? null : new Date(noticeAt * 1000),
  captions,
});

/** Takes a Bot that is about to be deleted out of its call, and keeps the words for their person. */
export async function endCallOf(source: CompanySource, botId: string): Promise<void> {
  const [row] = await source.db
    .select()
    .from(meetingNote)
    .where(and(eq(meetingNote.botId, botId), isNotNull(meetingNote.running)));
  if (!row) return;
  const { value } = await runMeetingAction(source, botId, { op: "leave", meeting: row.id });
  if (value.state !== "ended") return;
  await finish(source.db, row, value.reason, await fetchWords(source, row), factsOf(value));
  await forgetAtBot(source, row);
}

/** The calls this server follows, with how often their words could not be fetched. */
const followed = new WeakMap<Database, Map<string, number>>();

/** Follows a call to its end and its notes until they are written, whether or not anybody looks. */
function follow(source: Company, begun: Row): void {
  const { db } = source;
  const calls = followed.get(db) ?? new Map<string, number>();
  followed.set(db, calls);
  if (calls.has(begun.id)) return;
  calls.set(begun.id, 0);
  let last = begun;
  const look = async (): Promise<boolean> => {
    const row = await rowOf(db, begun.id);
    if (!row) {
      await letGo(source, last);
      return true;
    }
    last = row;
    if (row.state !== "ended") {
      await lookAtCall(source, row, calls);
      return false;
    }
    return row.notes !== "writing" || (await lookAtNotes(source, row));
  };
  const again = () =>
    void look()
      .catch(() => false)
      .then((done) => {
        if (done) calls.delete(begun.id);
        else setTimeout(again, LOOK_MS).unref();
      });
  again();
}

const mayStill = async (source: Company, { userId, botId }: Row) =>
  (await accessFor(source, userId)).may(botId, "assign");

async function lookAtCall(source: Company, row: Row, calls: Map<string, number>): Promise<void> {
  const { db } = source;
  const age = Date.now() - row.startedAt.getTime();
  const reply = await runMeetingAction(source, row.botId, { op: "state", meeting: row.id }).catch(
    (error: unknown) =>
      error instanceof NoSuchBot ||
      (error instanceof BindingError && (error.reason === "unknown" || error.reason === "removed"))
        ? ("deleted" as const)
        : null,
  );
  if (reply === "deleted") {
    await finish(db, row, "failed", []);
    return;
  }
  const now = reply?.value;
  if (now === undefined) {
    if (age > LONGEST_MS) await finish(db, row, "failed", []);
    return;
  }
  if (now.state === "gone") {
    if (age <= BEGUN_MS) return;
    // Its process may still come: told to leave first, it joins nothing.
    await runMeetingAction(source, row.botId, { op: "leave", meeting: row.id });
    await finish(db, row, "failed", []);
    return;
  }
  const facts = factsOf(now);
  if (now.state !== "ended") {
    // A paused company, or a person who may no longer give this Bot work, has no Bot in a call.
    if ((await companyHold(db)) === "paused" || !(await mayStill(source, row)))
      await runMeetingAction(source, row.botId, { op: "leave", meeting: row.id });
    if (
      now.state !== row.state ||
      facts.captions !== row.captions ||
      facts.noticeAt?.getTime() !== row.noticeAt?.getTime()
    )
      await db
        .update(meetingNote)
        .set({ ...facts, state: now.state })
        .where(running(row.id));
    return;
  }
  const words = await fetchWords(source, row).catch(() => null);
  if (words === null) {
    const tries = (calls.get(row.id) ?? 0) + 1;
    calls.set(row.id, tries);
    if (tries >= FETCHES) await finish(db, row, "failed", [], facts);
    return;
  }
  const ended = await finish(db, row, now.reason, words, facts);
  await forgetAtBot(source, row);
  if (ended && words.length > 0) await writeNotes(source, ended);
}

// The notes

const failNotes = (db: Database, { id, job }: Pick<Row, "id" | "job">, trouble: NotesTrouble) =>
  db
    .update(meetingNote)
    .set({ notes: "failed", trouble, job: null, jobAt: null })
    .where(and(eq(meetingNote.id, id), ...(job === null ? [] : [eq(meetingNote.job, job)])));

/** Has the Bot's own model write the notes from the words; `follow` fetches them. */
async function writeNotes(source: Company, row: Row): Promise<void> {
  const { db } = source;
  const words = await wordsOf(db, row.id);
  if (!words) return;
  if ((await companyHold(db)) || !(await budgetDesk(source).canStart(row.botId))) {
    await failNotes(db, { id: row.id, job: null }, "held");
    return;
  }
  const job = randomUUID();
  const claimed = await db
    .update(meetingNote)
    .set({ notes: "writing", trouble: null, job, jobAt: new Date() })
    .where(and(eq(meetingNote.id, row.id), eq(meetingNote.notes, "failed")))
    .returning({ id: meetingNote.id });
  if (claimed.length === 0) return;
  const language = await personLanguage(db, row.userId, installationLanguage(source.installation));
  const begins = await runMeetingAction(source, row.botId, {
    op: "write",
    job,
    language: new Intl.DisplayNames(["en"], { type: "language" }).of(language) ?? "English",
    words: words.words.map(({ who, said }) => ({ who, said })),
  }).catch(() => null);
  // A call that failed on the way may still have begun it, which the first look at it tells.
  if (begins?.started === false) await failNotes(db, { id: row.id, job }, "interrupted");
}

/** Writes the notes that failed, while the words are still there. */
export async function writeAgain(context: Asker, userId: string, id: string): Promise<void> {
  const row = await ownRow(context.db, userId, id);
  if (row.notes !== "failed" || !(await wordsOf(context.db, id))) throw new MeetingNotFound(id);
  context.access.require(row.botId, "assign");
  await writeNotes(context, row);
  follow(context, row);
}

/** Whether the writing is over, with what it brought stored. */
async function lookAtNotes(source: Company, row: Row): Promise<boolean> {
  const { db } = source;
  const { id, botId, job, jobAt } = row;
  if (!job || !jobAt) return true;
  const reply = await runMeetingAction(source, botId, { op: "written", job }).catch(() => null);
  const written = reply?.value;
  const late = Date.now() - jobAt.getTime() > WRITING_MS;
  if ((written === undefined || written.state === "writing") && !late) return false;
  if (written?.state === "done" || written?.state === "failed") {
    for (const used of written.used)
      await countOwnReading(db, MEETING_NOTES, { userId: row.userId, bot: botId }, used);
  }
  if (written?.state === "done") {
    const { title, summary, decisions, tasks } = written.notes;
    await db
      .update(meetingNote)
      .set({
        notes: "done",
        job: null,
        jobAt: null,
        title: row.title || title,
        summary,
        decisions,
        tasks: tasks.map((task) => ({ ...task, cardId: null })),
      })
      .where(and(eq(meetingNote.id, id), eq(meetingNote.job, job)));
  } else await failNotes(db, row, written?.state === "failed" ? written.reason : "interrupted");
  await runMeetingAction(source, botId, { op: "drop", job }).catch(() => undefined);
  return true;
}

// The tasks

/** Makes cards of tasks the person chose, on nobody until somebody gives them away. */
export async function addTasks(
  context: Context & Asker,
  userId: string,
  { id, tasks }: { id: string; tasks: readonly number[] },
): Promise<void> {
  const { db } = context;
  const row = await ownRow(db, userId, id);
  const { t } = await loadFixedT(
    await personLanguage(db, userId, installationLanguage(context.installation)),
  );
  for (const place of new Set(tasks)) {
    const task = row.tasks[place];
    if (!task) throw new MeetingNotFound(id);
    if (task.cardId) continue;
    const { who, when, text } = task;
    const card = await createCompanyCard(
      context,
      {
        botId: null,
        title: text.slice(0, 200),
        body: [
          text.length > 200 ? text : "",
          who ? t("meetings.card.who", { name: who }) : "",
          when ? t("meetings.card.when", { when }) : "",
          t("meetings.card.from", { title: row.title || t("meetings.untitled") }),
        ]
          .filter(Boolean)
          .join("\n"),
        goalMode: false,
        // Two devices, or a press repeated after a lost answer, make one card.
        idempotencyKey: `meeting:${id}:${place}`,
      },
      standingOf(context),
    );
    await db.transaction(
      async (tx) => {
        const [now] = await tx.select().from(meetingNote).where(eq(meetingNote.id, id));
        if (!now) return;
        const marked = now.tasks.map((each, at) =>
          at === place ? { ...each, cardId: card.id } : each,
        );
        await tx.update(meetingNote).set({ tasks: marked }).where(eq(meetingNote.id, id));
      },
      { behavior: "immediate" },
    );
  }
}

/**
 * Follows the calls and writings that ran when the server stopped, and deletes words once their time
 * has come. Returns what ends the watch.
 */
export function followMeetings(source: Company, log: (line: string) => void): () => void {
  const { db } = source;
  let hours = 0;
  const forget = () => {
    void forgetDueWords(db).catch((error: unknown) =>
      log(`company: the words of ended calls were not deleted (${String(error)})`),
    );
    if (hours % HOURS_A_DAY === 1) void sweepBots(source).catch(() => undefined);
    hours += 1;
  };
  forget();
  const timer = setInterval(forget, HOUR_MS);
  timer.unref();
  void db
    .select()
    .from(meetingNote)
    .where(or(isNotNull(meetingNote.running), eq(meetingNote.notes, "writing")))
    .then(
      (rows) => {
        for (const row of rows) follow(source, row);
      },
      (error: unknown) => log(`company: calls were not followed (${String(error)})`),
    );
  return () => clearInterval(timer);
}

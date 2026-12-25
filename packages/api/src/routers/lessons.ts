import { randomBytes } from "node:crypto";
import { diff } from "node:util";

import type { Database } from "@novogent/db";
import { auditEntry } from "@novogent/db/schema/company";
import { lesson, lessonItem } from "@novogent/db/schema/lessons";
import { folder } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { and, asc, count, desc, eq, gte, inArray, isNull, notExists } from "drizzle-orm";
import { z } from "zod";

import { latestOf } from "../company/audit";
import { sharedTopic } from "../company/shared";
import { SKILL, skillOf, skillRecordId, skillStep } from "../company/skill-records";
import type { Context } from "../context";
import { stagedPath } from "../files/refs";
import { personProcedure, signedInProcedure } from "../index";
import { MEMORY_SUBJECT } from "../memory/writes";
import { newSkillNameSchema } from "../schemas/abilities";
import { maskSecrets } from "../schemas/bring-over";
import { fileCategory } from "../schemas/file-kinds";
import { botFolder } from "../schemas/files";
import { isFolderPath } from "../schemas/folder-path";
import {
  acceptedLessonRulesSchema,
  acceptLessonRulesInputSchema,
  finishLessonInputSchema,
  keepLessonInputSchema,
  LESSON_OPEN_MS,
  LESSON_RULES_MAX,
  lessonDifferenceSchema,
  lessonIdSchema,
  lessonInputSchema,
  lessonItemInputSchema,
  lessonKeptSchema,
  lessonLeftSchema,
  lessonQuestionSchema,
  lessonRuleSchema,
  lessonSchema,
  lessonSourceSchema,
  openLessonSchema,
  startLessonInputSchema,
  taughtInputSchema,
  taughtSchema,
  type Lesson,
  type LessonItem,
  type LessonRefusal,
  type LessonSource,
} from "../schemas/lessons";
import { abilitiesRouter } from "./abilities";
import { memoryRouter } from "./memory";
import { rulesRouter } from "./rules";

// What a person hands a Bot to learn from. Each piece goes through the procedure that owns it, so
// its rights, limits and records hold; this keeps the source of each and what its undo needs.

type Row = typeof lesson.$inferSelect;
type ItemRow = typeof lessonItem.$inferSelect;
type Kept = z.infer<typeof keepLessonInputSchema>["items"][number];

const sourcesSchema = z.array(lessonSourceSchema);
const changesSchema = z.array(z.string()).catch([]);
/** A rule as an item keeps it, with the version it was accepted at. */
const keptRuleSchema = lessonRuleSchema.extend({ updatedAt: z.number().optional() });

const newId = (kind: "lesson" | "taken") => `${kind}-${randomBytes(8).toString("hex")}`;
const codeOf = (error: unknown) => (error instanceof ORPCError ? String(error.code) : null);
const holdsSecret = (text: string) => maskSecrets(text) !== text;

/** A page's address without a sign-in or a key in it. */
function plainAddress(text: string): string {
  const url = new URL(text);
  url.username = "";
  url.password = "";
  if (holdsSecret(decodeURIComponentSafely(url.search))) url.search = "";
  return url.toString();
}

function decodeURIComponentSafely(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, "").slice(0, 200);

/** The working folder's path of a file staged for the Bot; null for one that lies elsewhere. */
function uploadedPath(botId: string, staged: string): string | null {
  const path = staged.replace(/^@file:/, "").replace(/^([`"'])(.*)\1$/, "$2");
  return isFolderPath(path) && path.startsWith(`${botFolder(botId)}/uploads/`) ? path : null;
}

/** The file as it is now; null when it is gone or there is no working folder. */
async function versionNow(context: Context, path: string) {
  try {
    return await folder.versionOnDisk((await context.hermes()).api, path);
  } catch {
    return null;
  }
}

const mayReadAgain = ({ kind, path, gone }: LessonSource) =>
  kind === "page" || (path !== null && !gone);

/** The person's own lesson. */
async function ownLesson(db: Database, userId: string, id: string): Promise<Row> {
  const [row] = await db
    .select()
    .from(lesson)
    .where(and(eq(lesson.id, id), eq(lesson.userId, userId)));
  if (!row) throw new ORPCError("NOT_FOUND");
  return row;
}

async function ownItem(db: Database, userId: string, id: string) {
  const [row] = await db
    .select({ item: lessonItem, lesson })
    .from(lessonItem)
    .innerJoin(lesson, eq(lesson.id, lessonItem.lessonId))
    .where(and(eq(lessonItem.id, id), eq(lesson.userId, userId)));
  if (!row) throw new ORPCError("NOT_FOUND");
  return row;
}

const itemsOf = (db: Database, id: string) =>
  db
    .select()
    .from(lessonItem)
    .where(eq(lessonItem.lessonId, id))
    .orderBy(asc(lessonItem.at), asc(lessonItem.id));

/** The lesson a Bot works on for the person of its turn. */
async function lessonAtWork(
  { db, bot, person }: Pick<Context, "db" | "bot"> & { person: { id: string } },
  id: string,
): Promise<Row> {
  if (!bot)
    throw new ORPCError("FORBIDDEN", { message: "A Bot sorts what it learned in its own turn." });
  const row = await ownLesson(db, person.id, id);
  if (row.botId !== bot.profile) throw new ORPCError("NOT_FOUND");
  if (row.startedAt.getTime() < Date.now() - LESSON_OPEN_MS)
    throw new ORPCError("CONFLICT", {
      message: "This lesson is over. Ask the person to hand it over again.",
    });
  return row;
}

const WHY: Record<string, LessonRefusal> = {
  MEMORY_OFF: "memory",
  SERVICE_UNAVAILABLE: "memory",
  FORBIDDEN: "rights",
  UNAUTHORIZED: "rights",
  NOT_FOUND: "rights",
  SKILL_TAKEN: "taken",
  SKILL_FIXED: "refused",
  SKILL_REFUSED: "refused",
  BAD_REQUEST: "refused",
  SKILL_CHANGED: "changed",
};

/** What a Bot does about each refusal. */
const REFUSED: Record<LessonRefusal, string> = {
  secret:
    "It holds what looks like a password, a key or a card number. Take that out, send it again, and name it under leftOut without writing it down.",
  rights: "The person may not write this. Leave it out and say so.",
  memory: "The memory is off. Put the fact into the skill's references, or leave it out.",
  rules: `A lesson proposes at most ${LESSON_RULES_MAX} rules. Join those that belong together or keep the ones that matter most.`,
  taken:
    "There is a skill of this name. Read it with abilities.skill and change it with its version.",
  changed: "The skill changed since you read it. Read it again with abilities.skill.",
  again:
    "This lesson changed that skill already, and one undo has to take the change back. Leave the rest out. Once the person answers a question of yours, add the answer with abilities.saveSkill.",
  refused: "It was not accepted as a skill. Check its name, its lengths and its files.",
  source: "No such source. Count them from 0, as lessons.open lists them.",
  failed: "It could not be kept. Try once more, then leave it out and say so.",
};

const textOf = (item: Kept): string =>
  item.kind === "fact"
    ? [item.text, item.place].join("\n")
    : item.kind === "rule"
      ? [item.title, item.readWhen, item.text, item.quote, item.place].join("\n")
      : [
          item.description,
          item.body,
          item.quote,
          item.place,
          ...(item.files ?? []).map((file) => file.content),
        ].join("\n");

/** Something of a lesson that is not kept, for a reason of the lesson's own. */
class NotKept extends Error {
  override name = "NotKept";
  constructor(readonly why: LessonRefusal) {
    super(why);
  }
}
const refusal = (why: LessonRefusal) => new NotKept(why);

/** Writes a skill of a lesson, or adds to one the same lesson made. */
async function keepSkill(
  context: Context,
  row: Row,
  item: Extract<Kept, { kind: "skill" }>,
): Promise<void> {
  const { source, place, quote, kind: _kind, version, ...written } = item;
  const { db } = context;
  const { botId } = row;
  const { name } = written;
  const targets = [skillRecordId(botId, name), skillRecordId(null, name)];
  const before = (await itemsOf(db, row.id)).find(
    (item) =>
      item.kind === "skill" &&
      item.state === "saved" &&
      item.target !== null &&
      targets.includes(item.target),
  );
  if (before?.changed) throw refusal("again");
  let undo: string;
  if (version === undefined) {
    const { remove: _none, ...fresh } = written;
    const named = newSkillNameSchema.safeParse(name);
    if (!named.success) throw refusal("refused");
    ({ undo } = await call(
      abilitiesRouter.createSkill,
      { ...fresh, botId, name: named.data },
      { context },
    ));
  } else
    ({ undo } = await call(abilitiesRouter.saveSkill, { ...written, botId, version }, { context }));
  if (before) {
    const changes = [...changesSchema.parse(before.changes), undo];
    await db.update(lessonItem).set({ changes }).where(eq(lessonItem.id, before.id));
    return;
  }
  const [entry] = await db
    .select({ subjectId: auditEntry.subjectId })
    .from(auditEntry)
    .where(eq(auditEntry.id, undo));
  await db.insert(lessonItem).values({
    id: newId("taken"),
    lessonId: row.id,
    kind: "skill",
    target: entry?.subjectId ?? skillRecordId(botId, name),
    source,
    place: place ?? null,
    quote,
    changed: version !== undefined,
    changes: [undo],
    state: "saved",
    at: new Date(),
  });
}

async function keepItem(
  context: Context & { person: { id: string } },
  row: Row,
  sources: number,
  item: Kept,
): Promise<void> {
  const { db } = context;
  if (item.source >= sources) throw refusal("source");
  if (holdsSecret(textOf(item))) throw refusal("secret");
  if (item.kind === "skill") return keepSkill(context, row, item);
  const common = {
    id: newId("taken"),
    lessonId: row.id,
    source: item.source,
    place: item.place ?? null,
    at: new Date(),
  };
  if (item.kind === "fact") {
    const { text, until } = item;
    const memory = item.memory ?? `person:${context.person.id}`;
    const { change } = await call(
      memoryRouter.saveFact,
      { memory, text, ...(until ? { until } : {}) },
      { context },
    );
    await db
      .insert(lessonItem)
      .values({ ...common, kind: "fact", changes: [change], state: "saved" });
    return;
  }
  const [proposed] = await db
    .select({ rules: count() })
    .from(lessonItem)
    .where(and(eq(lessonItem.lessonId, row.id), eq(lessonItem.kind, "rule")));
  if ((proposed?.rules ?? 0) >= LESSON_RULES_MAX) throw refusal("rules");
  const { title, readWhen, text, quote } = item;
  await db
    .insert(lessonItem)
    .values({ ...common, kind: "rule", rule: { title, readWhen, text }, quote, state: "waits" });
}

const factSchema = z.object({ text: z.string() }).nullable().catch(null);

/** What each remembered fact says now; one forgotten or changed away since is not in it. */
async function factWords(
  db: Database,
  userId: string,
  items: readonly ItemRow[],
): Promise<Map<string, string>> {
  const changes = items.flatMap((item) =>
    item.kind === "fact" && item.state === "saved" ? changesSchema.parse(item.changes) : [],
  );
  if (changes.length === 0) return new Map();
  const entries = await db.select().from(auditEntry).where(inArray(auditEntry.id, changes));
  const latest = new Set((await latestOf(db, entries)).values());
  const now = latest.size
    ? await db
        .select()
        .from(auditEntry)
        .where(inArray(auditEntry.id, [...latest]))
    : [];
  const words = new Map(
    now.map((entry) => [entry.subjectId, factSchema.parse(entry.after)?.text ?? null]),
  );
  return new Map(
    entries.flatMap((entry) => {
      // Another memory's words are read on its own page, by its own rights.
      const own =
        entry.subject === MEMORY_SUBJECT && entry.subjectId.startsWith(`person:${userId}|`);
      const text = own ? words.get(entry.subjectId) : null;
      return text ? [[entry.id, text] as const] : [];
    }),
  );
}

function shownItem(item: ItemRow, facts: ReadonlyMap<string, string>): LessonItem {
  const rule = keptRuleSchema.nullable().catch(null).parse(item.rule);
  const [change = ""] = changesSchema.parse(item.changes);
  return {
    id: item.id,
    kind: item.kind,
    title:
      item.kind === "skill"
        ? skillOf(item.target ?? ":").skill
        : item.kind === "rule"
          ? (rule?.title ?? null)
          : (facts.get(change) ?? null),
    text: rule?.text ?? null,
    readWhen: rule?.readWhen ?? null,
    source: item.source,
    place: item.place,
    quote: item.quote,
    changed: item.changed,
    state: item.state,
  };
}

function recordingOf(row: Row, sources: readonly LessonSource[]): Lesson["recording"] {
  const recordings = sources.filter(({ kind }) => kind === "recording");
  if (recordings.length === 0 || !row.finishedAt) return null;
  if (row.keepRecording) return "kept";
  return recordings.every(({ gone }) => gone) ? "deleted" : "left";
}

/** Deletes the lesson's recordings for good, unless the person keeps them or nothing came of them. */
async function dropRecordings(context: Context, row: Row): Promise<LessonSource[]> {
  const sources = sourcesSchema.parse(row.sources);
  if (row.keepRecording) return sources;
  const saved = (await itemsOf(context.db, row.id)).some(
    ({ kind, state }) => kind === "skill" && state === "saved",
  );
  if (!saved) return sources;
  return Promise.all(
    sources.map(async (source) => {
      if (source.kind !== "recording" || source.gone || !source.path) return source;
      try {
        await folder.erase((await context.hermes()).api, source.path);
        return { ...source, gone: true };
      } catch (error) {
        // @allow-console: the card says the recording is still there; the log keeps the cause.
        console.error(
          "[lessons] A recording was not deleted.",
          error instanceof Error ? error.name : typeof error,
        );
        return source;
      }
    }),
  );
}

/** What an undo meets where the piece changed or went since. */
const SETTLED = new Set(["CHANGE_NOT_UNDOABLE", "CONFLICT", "NOT_FOUND", "NOT_UNDOABLE"]);

async function takeBack(context: Context, row: Row, item: ItemRow): Promise<void> {
  const { botId } = row;
  const changes = changesSchema.parse(item.changes);
  const last = changes.at(-1);
  if (item.kind === "rule") {
    const { updatedAt } = keptRuleSchema.parse(item.rule);
    if (!item.target || updatedAt === undefined) throw new ORPCError("NOT_FOUND");
    await call(rulesRouter.remove, { id: item.target, updatedAt }, { context });
  } else if (!last) throw new ORPCError("NOT_FOUND");
  else if (item.kind === "fact") await call(memoryRouter.undoChange, { id: last }, { context });
  else if (changes.length === 1)
    await call(abilitiesRouter.undoSkillChange, { botId, id: last }, { context });
  else {
    // A skill the lesson wrote in several steps goes as a whole, while nobody changed it since.
    const subjectId = item.target ?? "";
    const latest = await latestOf(context.db, [{ subject: SKILL, subjectId }]);
    if (![...latest.values()].includes(last)) throw new ORPCError("CONFLICT");
    const { skill: name } = skillOf(subjectId);
    await call(abilitiesRouter.removeSkill, { botId, name }, { context });
  }
}

/** The names of the skills earlier lessons of the person made from one of the sources. */
async function skillsFrom(db: Database, row: Row, sources: readonly LessonSource[]) {
  const names = new Set(sources.flatMap(({ name, url }) => ((url ?? name) ? [url ?? name] : [])));
  if (names.size === 0) return [];
  const rows = await db
    .select({ sources: lesson.sources, target: lessonItem.target })
    .from(lessonItem)
    .innerJoin(lesson, eq(lesson.id, lessonItem.lessonId))
    .where(
      and(
        eq(lesson.userId, row.userId),
        eq(lesson.botId, row.botId),
        eq(lessonItem.kind, "skill"),
        eq(lessonItem.state, "saved"),
      ),
    )
    .orderBy(desc(lessonItem.at))
    .limit(200);
  const found = rows.flatMap((each) => {
    const same = sourcesSchema
      .catch([])
      .parse(each.sources)
      .some(({ name, url }) => names.has(url ?? name));
    return same && each.target ? [skillOf(each.target).skill] : [];
  });
  return [...new Set(found)];
}

export const lessonsRouter = {
  /**
   * Keeps what a person hands a Bot to learn from, before the message that says so goes to the chat.
   * A file is one `bots.upload` took for that chat; `again` reads an earlier lesson's files and
   * pages as they are now, with what mattered in it then. In a topic others read too it is refused:
   * a Bot opens nothing of one person's there, so it could not read the lesson.
   */
  start: signedInProcedure
    .input(startLessonInputSchema)
    .output(z.object({ id: lessonIdSchema }))
    .errors({ SHARED_CHAT: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const { db } = context;
      const userId = context.session.user.id;
      const { botId, topic, from, retryOf } = input;
      if (topic !== null && (await sharedTopic(db, context.access, botId, topic)))
        throw errors.SHARED_CHAT();
      const before = from.kind === "again" ? await ownLesson(db, userId, from.lesson) : null;
      if (before && before.botId !== botId) throw new ORPCError("NOT_FOUND");
      const none = { path: null, url: null, version: null, gone: false };
      const given = (): LessonSource[] => {
        if (from.kind === "again")
          return sourcesSchema.parse(before?.sources ?? []).filter(mayReadAgain);
        return from.sources.map((source): LessonSource => {
          if (source.kind === "page")
            return {
              ...none,
              kind: "page",
              name: siteOf(source.url),
              url: plainAddress(source.url),
            };
          if (source.kind !== "file") return { ...none, kind: source.kind, name: "" };
          const staged = stagedPath(context, { botId, topic }, source.ref);
          return {
            ...none,
            kind: fileCategory(source.name) === "video" ? "recording" : "file",
            name: source.name,
            path: uploadedPath(botId, staged),
          };
        });
      };
      const sources = await Promise.all(
        given().map(async (source) => ({
          ...source,
          version: source.path ? await versionNow(context, source.path) : null,
        })),
      );
      if (sources.length === 0) throw new ORPCError("NOT_FOUND");
      const id = newId("lesson");
      await db.transaction(async (tx) => {
        // Only the try it replaces: another lesson without items may be one the Bot is reading now.
        if (retryOf)
          await tx
            .delete(lesson)
            .where(
              and(
                eq(lesson.id, retryOf),
                eq(lesson.userId, userId),
                isNull(lesson.finishedAt),
                notExists(tx.select().from(lessonItem).where(eq(lessonItem.lessonId, lesson.id))),
              ),
            );
        await tx.insert(lesson).values({
          id,
          userId,
          botId,
          topic,
          sources,
          note: input.note ? maskSecrets(input.note) : (before?.note ?? null),
          keepRecording: before?.keepRecording ?? input.keepRecording,
          startedAt: new Date(),
        });
      });
      return { id };
    }),

  /** The lessons of the person of the turn that this Bot has not finished, the newest first. */
  open: personProcedure
    .output(z.array(openLessonSchema))
    .handler(async ({ context: { db, bot, person } }) => {
      if (!bot) return [];
      const rows = await db
        .select()
        .from(lesson)
        .where(
          and(
            eq(lesson.userId, person.id),
            eq(lesson.botId, bot.profile),
            isNull(lesson.finishedAt),
            gte(lesson.startedAt, new Date(Date.now() - LESSON_OPEN_MS)),
          ),
        )
        .orderBy(desc(lesson.startedAt))
        .limit(5);
      return Promise.all(
        rows.map(async (row) => {
          const sources = sourcesSchema.parse(row.sources);
          return {
            id: row.id,
            startedAt: row.startedAt.getTime(),
            note: row.note,
            sources: sources.map(({ kind, name, path, url }) => ({ kind, name, path, url })),
            skills: await skillsFrom(db, row, sources),
          };
        }),
      );
    }),

  /**
   * Keeps what a Bot took from a lesson: skills and facts at once, each with an undo, and rules as
   * proposals that hold for nobody until the person ticks them. What was refused is named with what
   * to do about it, and the rest stays kept.
   */
  keep: personProcedure
    .input(keepLessonInputSchema)
    .output(lessonKeptSchema)
    .handler(async ({ context, input }) => {
      const row = await lessonAtWork(context, input.lesson);
      const sources = sourcesSchema.parse(row.sources).length;
      const refused: z.infer<typeof lessonKeptSchema>["refused"] = [];
      for (const [index, item] of input.items.entries())
        try {
          await keepItem(context, row, sources, item);
        } catch (error) {
          const code = codeOf(error);
          const why =
            error instanceof NotKept ? error.why : (code !== null && WHY[code]) || "failed";
          if (why === "failed")
            // @allow-console: the Bot hears only that it failed, so the server's log keeps the cause.
            console.error(
              "[lessons] Something was not kept.",
              code ?? (error instanceof Error ? error.name : typeof error),
            );
          refused.push({ index, why, message: REFUSED[why] });
        }
      return { kept: input.items.length - refused.length, refused };
    }),

  /**
   * Ends a lesson: the chat shows the person a card with each thing kept, its source, its undo, the
   * proposed rules, what was left out and the questions. A recording is deleted for good once its
   * skill is saved, unless the person keeps it.
   */
  finish: personProcedure
    .input(finishLessonInputSchema)
    .output(z.object({ shown: z.literal(true), recording: lessonSchema.shape.recording }))
    .handler(async ({ context, input }) => {
      const row = await lessonAtWork(context, input.lesson);
      const sources = await dropRecordings(context, row);
      const finishedAt = new Date();
      await context.db
        .update(lesson)
        .set({
          sources,
          finishedAt,
          leftOut: input.leftOut.map((left) => ({ ...left, what: maskSecrets(left.what) })),
          questions: input.questions.map(maskSecrets),
        })
        .where(eq(lesson.id, row.id));
      return { shown: true as const, recording: recordingOf({ ...row, finishedAt }, sources) };
    }),

  /** One lesson of the person's: what came of it, from where, and what waits for them. */
  get: personProcedure
    .input(lessonInputSchema)
    .output(lessonSchema)
    .handler(async ({ context: { db, person }, input }) => {
      const row = await ownLesson(db, person.id, input.lesson);
      const items = await itemsOf(db, row.id);
      const facts = await factWords(db, person.id, items);
      const sources = sourcesSchema.parse(row.sources);
      return {
        id: row.id,
        botId: row.botId,
        sources: sources.map(({ kind, name, url, gone }) => ({ kind, name, url, gone })),
        items: items.map((item) => shownItem(item, facts)),
        leftOut: z.array(lessonLeftSchema).catch([]).parse(row.leftOut),
        questions: z.array(lessonQuestionSchema).catch([]).parse(row.questions),
        finished: row.finishedAt !== null,
        recording: recordingOf(row, sources),
      };
    }),

  /** What a lesson changed in a skill the Bot had, line by line. */
  difference: personProcedure
    .input(lessonItemInputSchema)
    .output(lessonDifferenceSchema)
    .handler(async ({ context: { db, access, person }, input }) => {
      const { item, lesson: row } = await ownItem(db, person.id, input.item);
      access.require(row.botId, "manage");
      const ids = changesSchema.parse(item.changes);
      const entries =
        item.kind === "skill" && ids.length > 0
          ? await db.select().from(auditEntry).where(inArray(auditEntry.id, ids))
          : [];
      const [first, last] = [ids[0], ids.at(-1)].map((id) => entries.find((e) => e.id === id));
      if (!first || !last) throw new ORPCError("NOT_FOUND");
      const before = skillStep(first).before;
      const after = skillStep(last).after;
      const lines = (text: string | undefined) => (text ? text.split("\n") : []);
      const [was, is] = [lines(before?.content), lines(after?.content)];
      const found = diff(is, was);
      return {
        lines: found.map(([op, text]) => ({
          is: op === 0 ? ("same" as const) : op > 0 ? ("added" as const) : ("removed" as const),
          text,
        })),
        files: [
          ...new Set(
            entries.flatMap((entry) => {
              const step = skillStep(entry);
              return Object.keys({ ...step.before?.files, ...step.after?.files });
            }),
          ),
        ].sort(),
      };
    }),

  /** Takes one thing a lesson kept back; an accepted rule waits for the person again. */
  undo: signedInProcedure
    .input(lessonItemInputSchema)
    .output(z.object({ undone: z.literal(true) }))
    .errors({
      /** It changed or went since, and stays as it is. */
      CHANGED_SINCE: { status: 409 },
    })
    .handler(async ({ context, input, errors }) => {
      const { db } = context;
      const { item, lesson: row } = await ownItem(db, context.session.user.id, input.item);
      if (item.state !== "saved") throw errors.CHANGED_SINCE();
      try {
        await takeBack(context, row, item);
      } catch (error) {
        if (SETTLED.has(codeOf(error) ?? "")) throw errors.CHANGED_SINCE();
        throw error;
      }
      await db
        .update(lessonItem)
        .set(
          item.kind === "rule"
            ? { state: "waits", target: null }
            : { state: "undone", quote: null },
        )
        .where(eq(lessonItem.id, item.id));
      return { undone: true as const };
    }),

  /**
   * Saves the proposed rules the person ticked, for themselves, for this Bot or for everyone, by the
   * rights they have there. One that does not fit waits on.
   */
  acceptRules: signedInProcedure
    .input(acceptLessonRulesInputSchema)
    .output(acceptedLessonRulesSchema)
    .handler(async ({ context, input }) => {
      const { db } = context;
      const row = await ownLesson(db, context.session.user.id, input.lesson);
      const waiting = (await itemsOf(db, row.id)).filter(
        ({ id, kind, state }) => kind === "rule" && state === "waits" && input.items.includes(id),
      );
      const { scope } = input;
      let accepted = 0;
      let left = 0;
      let why: z.infer<typeof acceptedLessonRulesSchema>["why"] = null;
      for (const item of waiting) {
        const { title, readWhen, text } = keptRuleSchema.parse(item.rule);
        // Taken first, so two devices that tick the same rule save it once.
        const taken = await db
          .update(lessonItem)
          .set({ state: "saved" })
          .where(and(eq(lessonItem.id, item.id), eq(lessonItem.state, "waits")))
          .returning({ id: lessonItem.id });
        if (taken.length === 0) continue;
        try {
          const { id } = await call(
            rulesRouter.save,
            { scope, bot: scope === "bot" ? row.botId : null, title, readWhen, text },
            { context },
          );
          const { updatedAt } = await call(rulesRouter.get, { id }, { context });
          await db
            .update(lessonItem)
            .set({ target: id, rule: { title, readWhen, text, updatedAt } })
            .where(eq(lessonItem.id, item.id));
          accepted += 1;
        } catch (error) {
          await db.update(lessonItem).set({ state: "waits" }).where(eq(lessonItem.id, item.id));
          left += 1;
          const code = codeOf(error);
          why ??= code === "RULES_FULL" ? "full" : code === "FORBIDDEN" ? "rights" : "failed";
        }
      }
      return { accepted, left, why };
    }),

  /**
   * Which lesson a skill or a rule comes from, for whoever may read it; null for one nobody taught.
   * Another person's file is named, and their page only by its site.
   */
  taught: personProcedure
    .input(taughtInputSchema)
    .output(taughtSchema.nullable())
    .handler(async ({ context, input }) => {
      const { db, access, person } = context;
      let targets: string[];
      if ("rule" in input) {
        await call(rulesRouter.get, { id: input.rule }, { context });
        targets = [input.rule];
      } else {
        access.require(input.botId, "manage");
        targets = [skillRecordId(input.botId, input.skill), skillRecordId(null, input.skill)];
      }
      const [found] = await db
        .select({ item: lessonItem, lesson })
        .from(lessonItem)
        .innerJoin(lesson, eq(lesson.id, lessonItem.lessonId))
        .where(
          and(
            eq(lessonItem.kind, "rule" in input ? "rule" : "skill"),
            inArray(lessonItem.target, targets),
            eq(lessonItem.state, "saved"),
          ),
        )
        .orderBy(desc(lessonItem.at))
        .limit(1);
      if (!found) return null;
      const { lesson: row, item } = found;
      const mine = row.userId === person.id;
      const sources = sourcesSchema.parse(row.sources);
      const changed = await Promise.all(
        sources.map(async ({ path, version, gone }) => {
          if (!path || !version || gone) return false;
          const now = await versionNow(context, path);
          return now !== null && (now.at !== version.at || now.size !== version.size);
        }),
      );
      return {
        lesson: row.id,
        botId: row.botId,
        at: row.startedAt.getTime(),
        sources: sources.map(({ kind, name, url }) => ({ kind, name, url: mine ? url : null })),
        quote: mine ? item.quote : null,
        changedSince: changed.includes(true),
        again: mine && access.may(row.botId, "message") && sources.some(mayReadAgain),
      };
    }),
};

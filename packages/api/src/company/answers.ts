import { companyBot, profileName } from "./identity";
import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { auditEntry } from "@novogent/db/schema/company";
import type { Ask, AskAnswer, HermesHub } from "@novogent/hermes";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import { z } from "zod";

import { approvalChoiceSchema, type AnswerView } from "../schemas/chat";
import { answerMark } from "./decision-mark";

/**
 * A person's answer to a Bot's ask is kept in the audit table under its own subject, apart from
 * the change log's: who answered what, so For you lists today's answers and one can be taken back.
 */
export const ANSWER_SUBJECT = "answer";

/** How long after an `always` answer Hermes's report of the patterns it kept is matched to it. */
const PATTERNS_WINDOW_MS = 2 * 60_000;
const ASKED_MAX = 500;

const approvalSubject = (botId: string, request: string) =>
  JSON.stringify(["approval", botId, request]);

const answerRecordSchema = z.object({
  botId: z.string(),
  /** The topic it was asked in, by session id; null for the Bot Chat. */
  topic: z.string().nullable(),
  kind: z.enum(["approval", "question", "value"]),
  choice: approvalChoiceSchema.nullable(),
  /** The command or step an approval was for, or the question's words. */
  asked: z.string().nullable(),
  /** The answer's words; null for an approval and for a value, which is never kept. */
  said: z.string().nullable(),
  /** The command patterns an `always` approval added to the Bot's allowlist, as Hermes named them. */
  patterns: z.array(z.string()).nullable(),
});
type AnswerRecord = z.infer<typeof answerRecordSchema>;

/** An answer cannot be taken back: it is not the person's, already taken back, or of a kind that ran. */
export class AnswerNotUndoable extends Error {
  constructor(id: string) {
    super(`The answer ${id} cannot be taken back.`);
  }
}

const clip = (text: string | undefined) =>
  text ? (text.length > ASKED_MAX ? `${text.slice(0, ASKED_MAX - 1)}…` : text) : null;

function recordOf(botId: string, topic: string | null, ask: Ask, answer: AskAnswer): AnswerRecord {
  if (ask.kind === "approval") {
    const choice = answer.kind === "approval" ? answer.choice : "deny";
    return {
      botId,
      topic,
      kind: "approval",
      choice,
      asked: clip(ask.command ?? ask.description ?? ask.label ?? ask.host),
      said: null,
      patterns: null,
    };
  }
  if (ask.kind === "question") {
    const said = answer.kind === "question" ? Object.values(answer.answers).join(", ") : "";
    return {
      botId,
      topic,
      kind: "question",
      choice: null,
      asked: clip(ask.questions.map((question) => question.text).join(" ")),
      said: clip(said),
      patterns: null,
    };
  }
  return { botId, topic, kind: "value", choice: null, asked: null, said: null, patterns: null };
}

/**
 * What taking an answer back does: a question's or a refusal's Bot is told, an `always` approval's
 * patterns leave the Bot's allowlist; an approval for once or this session already ran, and a value
 * cannot be unsaid.
 */
function undoOf(record: AnswerRecord): AnswerView["undo"] {
  if (record.kind === "question") return "tell";
  if (record.kind !== "approval") return null;
  if (record.choice === "deny") return "tell";
  if (record.choice === "always" && record.patterns?.length) return "forget";
  return null;
}

/**
 * Keeps a person's answer before it reaches Hermes, so Hermes's report of what an `always` answer
 * kept always finds it; `forget` drops it again when the ask was settled elsewhere first.
 */
export async function recordAnswer(
  db: Database,
  personId: string,
  input: {
    botId: string;
    topic: string | null;
    ask: Ask;
    answer: AskAnswer;
    approvalId?: string | null;
  },
): Promise<{ id: string; forget: () => Promise<void> }> {
  const id = randomUUID();
  await db.insert(auditEntry).values({
    id,
    actorKind: "person",
    actorId: personId,
    subject: ANSWER_SUBJECT,
    subjectId:
      input.ask.kind === "approval" && input.approvalId
        ? approvalSubject(input.botId, input.approvalId)
        : input.ask.id,
    after: recordOf(input.botId, input.topic, input.ask, input.answer),
  });
  return {
    id,
    forget: () =>
      db
        .delete(auditEntry)
        .where(eq(auditEntry.id, id))
        .then(() => {}),
  };
}

/** A late or repeated hook cannot change another answer, even in the same chat. */
export async function keepAnswerPatterns(
  db: Database,
  botId: string,
  report: { request: string; patterns: string[] },
  now = Date.now(),
): Promise<boolean> {
  const rows = await db
    .select()
    .from(auditEntry)
    .where(
      and(
        eq(auditEntry.subject, ANSWER_SUBJECT),
        eq(auditEntry.subjectId, approvalSubject(botId, report.request)),
        isNull(auditEntry.undoes),
        gte(auditEntry.at, new Date(now - PATTERNS_WINDOW_MS)),
      ),
    )
    .limit(2);
  const [row] = rows;
  if (!row || rows.length !== 1 || row.undoneBy !== null) return false;
  const record = answerRecordSchema.safeParse(row.after);
  if (!record.success) return false;
  const { data } = record;
  if (data.botId !== botId || data.kind !== "approval" || data.choice !== "always" || data.patterns)
    return false;
  // Compare the stored answer atomically. Two callbacks can both read it before either writes.
  const [changed] = await db
    .update(auditEntry)
    .set({ after: { ...data, patterns: report.patterns } })
    .where(
      and(eq(auditEntry.id, row.id), isNull(auditEntry.undoneBy), eq(auditEntry.after, row.after)),
    )
    .returning({ id: auditEntry.id });
  return !!changed;
}

function viewOf(row: typeof auditEntry.$inferSelect): AnswerView | null {
  const record = answerRecordSchema.safeParse(row.after);
  if (!record.success) return null;
  const { botId, kind, choice, asked, said } = record.data;
  const undone = row.undoneBy !== null;
  return {
    id: row.id,
    at: row.at.getTime(),
    botId,
    kind,
    choice,
    asked,
    said,
    undone,
    undo: undone ? null : undoOf(record.data),
  };
}

/** The answers a person gave since a moment, newest first; the take-backs themselves are left out. */
export async function listAnswers(
  db: Database,
  personId: string,
  since: number,
): Promise<AnswerView[]> {
  const rows = await db
    .select()
    .from(auditEntry)
    .where(
      and(
        eq(auditEntry.subject, ANSWER_SUBJECT),
        eq(auditEntry.actorKind, "person"),
        eq(auditEntry.actorId, personId),
        isNull(auditEntry.undoes),
        gte(auditEntry.at, new Date(since)),
      ),
    )
    .orderBy(desc(auditEntry.at), desc(auditEntry.id));
  return rows.flatMap((row) => viewOf(row) ?? []);
}

/** The words a Bot reads when a person takes an answer back; Bots read English. */
function takeBackText(record: AnswerRecord, who: string): string {
  if (record.kind === "question")
    return `${who} takes back the answer "${record.said ?? ""}" to your question "${record.asked ?? ""}". Do not go on with that answer: undo what it started where you can, and ask the question again.`;
  return `${who} refused "${record.asked ?? "the step"}" earlier and now allows it. If it is still needed, run it again; approve it when you are asked.`;
}

const allowlistSchema = z.object({ command_allowlist: z.array(z.string()).nullish() });

/**
 * Takes a person's answer back as its kind allows (see `undoOf`) and records the take-back, which
 * names the answer it undoes. Only the person who answered may.
 */
export async function undoAnswer(
  db: Database,
  hub: HermesHub,
  person: { id: string; name: string },
  id: string,
): Promise<AnswerView> {
  const [row] = await db
    .select()
    .from(auditEntry)
    .where(and(eq(auditEntry.id, id), eq(auditEntry.subject, ANSWER_SUBJECT)))
    .limit(1);
  const record = answerRecordSchema.safeParse(row?.after);
  if (
    !row ||
    !record.success ||
    row.actorId !== person.id ||
    row.undoes !== null ||
    row.undoneBy !== null
  )
    throw new AnswerNotUndoable(id);
  const undo = undoOf(record.data);
  if (!undo) throw new AnswerNotUndoable(id);
  // Claimed before Hermes hears of it, so two presses of Undo tell the Bot once.
  const back = randomUUID();
  const claimed = await db
    .update(auditEntry)
    .set({ undoneBy: back })
    .where(and(eq(auditEntry.id, row.id), isNull(auditEntry.undoneBy)))
    .returning({ id: auditEntry.id });
  if (claimed.length === 0) throw new AnswerNotUndoable(id);
  const release = () =>
    db.update(auditEntry).set({ undoneBy: null }).where(eq(auditEntry.id, row.id));
  await takeBack(hub, person, row.id, record.data, undo).catch(async (error: unknown) => {
    await release();
    throw error;
  });
  await db.insert(auditEntry).values({
    id: back,
    actorKind: "person",
    actorId: person.id,
    subject: ANSWER_SUBJECT,
    subjectId: row.subjectId,
    before: row.after,
    undoes: row.id,
  });
  const view = viewOf({ ...row, undoneBy: back });
  if (!view) throw new AnswerNotUndoable(id);
  return view;
}

/** Tells the Bot an answer is taken back, or takes an `always` approval off its allowlist. */
async function takeBack(
  hub: HermesHub,
  person: { id: string; name: string },
  id: string,
  record: AnswerRecord,
  undo: "tell" | "forget",
): Promise<void> {
  const { botId, topic, patterns } = record;
  if (undo === "forget") {
    const config = await hub.api.request("GET", "/api/config", {
      profile: profileName(hub, botId),
      schema: allowlistSchema,
    });
    const gone = new Set(patterns);
    await hub.api.request("PUT", "/api/config", {
      profile: profileName(hub, botId),
      body: {
        config: {
          command_allowlist: (config.command_allowlist ?? []).filter((each) => !gone.has(each)),
        },
      },
      schema: z.object({ ok: z.literal(true) }),
    });
    return;
  }
  await companyBot(hub, botId).send(`${answerMark(id)}\n${takeBackText(record, person.name)}`, {
    topic,
    onBehalfOf: { id: `person:${person.id}`, name: person.name },
  });
}

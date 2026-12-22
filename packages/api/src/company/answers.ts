import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { auditEntry } from "@novogent/db/schema/company";
import type { Ask, AskAnswer } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import { z } from "zod";

import type { Access } from "../access/access";
import { botIdSchema } from "../schemas/bots";
import { approvalChoiceSchema, type AnswerView } from "../schemas/chat";
import { personId } from "../schemas/person";
import { acceptsAnswer } from "./answer-actions";
import { BindingError } from "./bindings";
import { runChat, runChatAt } from "./chat-dispatch";
import { answerMark } from "./decision-mark";
import { isInConversation } from "@novogent/auth/conversations";
import { readSharedOne } from "@novogent/auth/shared-conversations";
import type { CompanySource } from "./installations";
import { locateProfile } from "./profile-dispatch";
import { plainName, quoted } from "./turn";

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
  botId: botIdSchema,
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
  // The name of a stored key or the site of a login, never the value; a password has neither.
  const stored = ask.kind === "secret" ? ask.name : ask.kind === "login" ? ask.site : null;
  return {
    botId,
    topic,
    kind: "value",
    choice: null,
    asked: stored === null ? null : clip(stored),
    said: null,
    patterns: null,
  };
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
  userId: string,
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
    actorId: userId,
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

const refused = (message: string) => new ORPCError("FORBIDDEN", { message });

/**
 * Refuses an answer that reaches past the ask. A lasting approval and a stored key or login change
 * the Bot for everyone, so whoever manages it gives them. In a topic several people write in, the
 * turn runs with the rights of whoever started it, so only they or an owner let it go on; anyone
 * there may refuse a step or dismiss the ask.
 */
function requireAnswerable(
  access: Access,
  botId: string,
  ask: Ask,
  answer: AskAnswer,
  chat: { shared: boolean; turnBy: string | null },
): void {
  if (access.owner || answer.kind === "dismiss") return;
  const manages = access.may(botId, "manage");
  if (answer.kind === "approval") {
    if (answer.choice === "deny") return;
    if (answer.choice === "always" && !manages)
      throw refused(
        "Only someone who manages the Bot allows a step for good. Allow it once instead.",
      );
    if (answer.choice === "session" && chat.shared && !manages)
      throw refused(
        "Only someone who manages the Bot allows a step for a whole shared conversation.",
      );
  }
  if ((ask.kind === "secret" || ask.kind === "login") && !manages)
    throw refused("Only someone who manages the Bot gives it a key or a login to keep.");
  if (chat.shared && chat.turnBy !== null && chat.turnBy !== personId(access.requirePerson().id))
    throw refused("Whoever the Bot is answering, or an owner, answers this.");
}

// Two simultaneous replies must not create two audit rows for the same approval callback.
const replies = new WeakMap<Database, Set<string>>();

export async function respondToAsk(
  source: CompanySource,
  access: Access,
  input: { botId: string; askId: string; answer: AskAnswer },
  signal?: AbortSignal,
) {
  const { botId, askId, answer } = input;
  const { id: answerer } = access.requirePerson();
  const target = await locateProfile(source, botId);
  const peek = await runChatAt(target, { kind: "answer", action: { op: "peek", askId } }, signal);
  if (peek.kind !== "answer" || peek.result.op !== "peek") throw new BindingError("mismatch");
  const pending = peek.result.pending;
  const missed = { answered: false, answer: null };
  if (!pending) return missed;
  const { ask, topic, approvalId, handle, turnBy } = pending;
  if (ask.id !== askId || (topic !== null && topic !== ask.sessionId)) {
    throw new BindingError("mismatch");
  }
  // An ask is found by its id alone, so whose conversation it stands in is checked here.
  if (!(await isInConversation(source.db, botId, answerer, topic))) return missed;
  const responding = replies.get(source.db) ?? new Set<string>();
  if (!acceptsAnswer(ask, answer) || responding.has(handle)) return missed;
  const shared = topic !== null && (await readSharedOne(source.db, topic)) !== null;
  requireAnswerable(access, botId, ask, answer, { shared, turnBy });
  replies.set(source.db, responding);
  responding.add(handle);
  try {
    const kept =
      answer.kind === "dismiss"
        ? null
        : await recordAnswer(source.db, answerer, {
            botId,
            topic,
            approvalId,
            ask,
            answer,
          });
    let answered = false;
    try {
      await target.verify();
      const reply = await runChatAt(
        target,
        {
          kind: "answer",
          action: {
            op: "respond",
            askId,
            sessionId: ask.sessionId,
            topic,
            approvalId,
            handle,
            answer,
          },
        },
        signal,
      );
      if (reply.kind !== "answer" || reply.result.op !== "respond")
        throw new BindingError("mismatch");
      answered = reply.result.answered;
      return { answered, answer: answered ? (kept?.id ?? null) : null };
    } finally {
      if (!answered) await kept?.forget();
    }
  } finally {
    responding.delete(handle);
  }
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
function takeBackText(record: AnswerRecord, name: string): string {
  const who = plainName(name) || "Somebody";
  if (record.kind === "question")
    return `${who} takes back the answer ${quoted(record.said ?? "")} to your question ${quoted(record.asked ?? "")}. Do not go on with that answer: undo what it started where you can, and ask the question again.`;
  return `${who} refused ${record.asked ? quoted(record.asked) : "the step"} earlier and now allows it. If it is still needed, run it again; approve it when you are asked.`;
}

/**
 * Takes a person's answer back as its kind allows (see `undoOf`) and records the take-back, which
 * names the answer it undoes. Only the person who answered may, and telling the Bot needs their
 * place in the conversation still. A lasting approval is the Bot's setting, so any owner takes it
 * back. `permit` refuses what the caller may not do with the Bot now.
 */
export async function undoAnswer(
  source: CompanySource,
  person: { id: string; name: string; owner?: boolean },
  id: string,
  signal?: AbortSignal,
  permit: (at: {
    botId: string;
    topic: string | null;
    undo: "tell" | "forget";
  }) => Promise<void> = async () => undefined,
): Promise<AnswerView> {
  const { db } = source;
  const [row] = await db
    .select()
    .from(auditEntry)
    .where(and(eq(auditEntry.id, id), eq(auditEntry.subject, ANSWER_SUBJECT)))
    .limit(1);
  const record = answerRecordSchema.safeParse(row?.after);
  if (
    !row ||
    !record.success ||
    row.actorKind !== "person" ||
    row.undoes !== null ||
    row.undoneBy !== null
  )
    throw new AnswerNotUndoable(id);
  const undo = undoOf(record.data);
  if (!undo) throw new AnswerNotUndoable(id);
  if (row.actorId !== person.id && !(undo === "forget" && person.owner))
    throw new AnswerNotUndoable(id);
  const { botId, topic } = record.data;
  if (undo === "tell" && !(await isInConversation(db, botId, person.id, topic)))
    throw new AnswerNotUndoable(id);
  await permit({ botId, topic, undo });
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
  await takeBack(source, person, row.id, record.data, undo, signal).catch(
    async (error: unknown) => {
      await release();
      throw error;
    },
  );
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
  source: CompanySource,
  person: { id: string; name: string },
  id: string,
  record: AnswerRecord,
  undo: "tell" | "forget",
  signal?: AbortSignal,
): Promise<void> {
  const { botId, topic, patterns } = record;
  const reply = await runChat(
    source,
    botId,
    {
      kind: "answer",
      action:
        undo === "forget"
          ? { op: "forget", patterns: patterns ?? [] }
          : {
              op: "tell",
              topic,
              text: `${answerMark(id)}\n${takeBackText(record, person.name)}`,
              author: { id: `person:${person.id}`, name: person.name },
            },
    },
    signal,
  );
  if (reply.kind !== "answer" || reply.result.op !== undo) throw new BindingError("mismatch");
}

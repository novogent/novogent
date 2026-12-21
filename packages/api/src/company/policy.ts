import { activeBinding } from "./bindings";
import { botIdOf, profileName } from "./identity";
import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { auditEntry, decision, operatingPolicy } from "@novogent/db/schema/company";
import { company, routines, type HermesHub } from "@novogent/hermes";
import { desc, eq } from "drizzle-orm";

import {
  BUILT_IN_TOPICS,
  operatingPolicySchema,
  type Advice,
  type ApprovalMode,
  POLICY_FIELDS,
  POLICY_MAX_CHARS,
  type BuiltInTopic,
  type OperatingPolicy,
  type PolicyApplied,
  type PolicyField,
} from "../schemas/company";
import { writePromptFile } from "./files";
import { syncReviews } from "./reports";

/** The id of the policy's one row; the audit log names the policy by it. */
export const POLICY_ID = "company";

/** Who made a company-layer change: a person (user id), a Bot (company ID) or the server. */
export type Actor = { kind: "person" | "bot"; id: string } | { kind: "system"; id: null };

/** The policy a company starts with (plan 5.4): Bots decide, and these topics go to a person. */
export const DEFAULT_POLICY: OperatingPolicy = {
  levels: { act: null, record: null },
  spendLimitCents: 5_000,
  closedList: BUILT_IN_TOPICS.map((id) => ({ id, text: null, on: true })),
  approvalMode: "off",
  fileSnapshots: true,
  holdSends: false,
  advice: "matters",
  reviewBot: null,
};

/** The fields only a Hermes setting of every Bot carries; no Bot's prompt reads them. */
const SETTING_ONLY: ReadonlySet<PolicyField> = new Set(["fileSnapshots"]);

// Rebuilding every running prompt for a field no Bot's prompt reads would only cost prompt caches.
const reachesPrompts = (fields: readonly PolicyField[]): boolean =>
  fields.some((field) => !SETTING_ONLY.has(field));

/** What applying a change that does not reach the Bots did: nothing, so nothing was missed. */
export const NOTHING_TO_APPLY: PolicyApplied = { written: true, everyBot: true, failed: [] };

/** A policy whose rendered prompt section Hermes would skip as too long. */
export class PolicyTooLong extends Error {
  override name = "PolicyTooLong";
  constructor(readonly chars: number) {
    super(`The operating policy renders to ${chars} characters; Hermes takes ${POLICY_MAX_CHARS}`);
  }
}

const STRICTNESS: Record<ApprovalMode, number> = { off: 0, smart: 1, manual: 2 };

/**
 * A Bot's change that loosens the approval mode. Hermes asks a person before its own agent changes
 * its approval rules, so a Bot may make the mode stricter but only a person makes it looser.
 */
export class ApprovalsNeedAPerson extends Error {
  override name = "ApprovalsNeedAPerson";
  constructor() {
    super(
      "Only a person makes the approval mode looser: they change it on the operating policy page. A Bot may make it stricter.",
    );
  }
}

// Bot-facing text stays English (AGENTS.md "No literal UI text"); the company's own words are
// written as they typed them.
const TOPIC_TEXT: Record<BuiltInTopic, string> = {
  spending:
    "Spending above the limit, and any recurring commitment: a subscription, a contract, a retainer.",
  legal:
    "Legal and identity matters: contracts, terms, signatures, and anything said in the company's or a person's name for the first time.",
  "account-health": "Anything that could suspend, lock or damage one of the company's accounts.",
  "goal-conflict":
    "A conflict between two of the company's goals, or between a goal and what a person asked for.",
};

const ACT_TEXT =
  "Choices inside your own work that can be undone and spend nothing beyond your usual model use. Decide and carry on.";
const RECORD_TEXT =
  "Choices other people or Bots will notice, or that spend money within the limit. Decide, carry on, and record the decision with the record_decision tool: what you chose and why.";

const ADVICE_TEXT: Record<Advice, string> = {
  asked:
    "Do the work the way the person said and stop there: add no tip, note or other way to do it unless they ask for your view.",
  matters:
    "When a person's approach has an error, a cost, a risk of loss or a clearly better form, say so once, in one sentence, before you start. Then do what they decide and do not raise it again. Leave matters of taste alone.",
  always:
    "Whenever you see a better way than the one a person asked for, say so in one sentence before you start, then do what they decide.",
};

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/**
 * The policy as every Bot reads it in its system prompt (Novogent's Hermes plugin adds it to each
 * new session). It must stay within Hermes's limit for a plugin section.
 */
export function renderPolicy(policy: OperatingPolicy): string {
  const topics = policy.closedList
    .filter((item) => item.on)
    .map((item) => `- ${item.text ?? TOPIC_TEXT[item.id as BuiltInTopic]}`);
  const spend =
    policy.spendLimitCents > 0
      ? `You may spend up to ${dollars(policy.spendLimitCents)} on one decision without a person.`
      : "You may not spend money on a decision without a person.";
  return [
    "# Operating policy",
    "This is the company's operating policy, set by its people in Novogent. It applies to every Bot of the company. A person's direct instruction in a conversation comes first.",
    "## Decision rights",
    [
      `1. Act: ${policy.levels.act ?? ACT_TEXT}`,
      `2. Act and record: ${policy.levels.record ?? RECORD_TEXT}`,
      "3. A person decides: anything on the closed list. Finish everything else first, then bring the decision to a person with the escalate tool, as a record rather than a question: what you did, the options, your recommendation, what waiting costs, and what you will do if nobody answers by a deadline you name. Carry on with the rest of the work; the answer arrives in your Bot Chat.",
    ].join("\n"),
    `${spend} Before you escalate, look for a similar case with the find_precedent tool: when a person has already decided one, follow that decision one level lower.`,
    ...(policy.holdSends
      ? [
          "A message you send to someone outside the company waits as a draft until a person sends or cancels it. When a send is held, carry on with the rest of the work; you are told in your Bot Chat what the person chose.",
        ]
      : []),
    "## Closed list",
    topics.length > 0
      ? ["These always go to a person:", ...topics].join("\n")
      : "The company keeps no topics for a person beyond spending above the limit.",
    "## When something fails",
    [
      "Work down this ladder before you bring it to a person:",
      "1. Try again.",
      "2. Try another method.",
      "3. Use another source.",
      "4. Research the problem.",
      "5. Hand the part to the Bot that owns it with the assign_work tool; naming a Bot in a message hands it nothing.",
      "6. Deliver the part that works and say what is missing.",
      "7. Ask a person.",
    ].join("\n"),
  ].join("\n\n");
}

/** The plugin's limit for the conduct section (`CONDUCT_MAX_CHARS` in hermes-plugin/company.py). */
export const CONDUCT_MAX_CHARS = 1500;

/**
 * How every Bot works with people, as a prompt section of its own beside the policy: what people
 * mean, saying what is true, and what to add when the company lacks something. It is Novogent's
 * wording, with the policy's advice level in it, so it takes no room from the company's own words.
 */
export function renderConduct(policy: OperatingPolicy): string {
  return [
    "# Working with people",
    "## What people mean",
    "People write short and do not know your tools. Before you ask, look for what they mean in the chat, your memory and the company's records; ask one short question only when a wrong guess would cost them work or cannot be undone. Before you act on a request or pass it on, check that what it relies on is there, such as a connection, a file or an account; when it is not, say so first. When a person asks for the same kind of job a second time, save how you did it as a skill in that turn, without being asked.",
    "## Saying what you think",
    `Say what is true. When work or a plan has an error, name it; when it has none, say it has none. Do not praise or agree to please. ${ADVICE_TEXT[policy.advice]}`,
    "## When the company lacks something",
    [
      "Take the first that fits:",
      "1. A one-off side job: a subagent (delegate_task).",
      "2. Another Bot's area: ask it, or assign_work.",
      "3. A method you will repeat: a skill.",
      "4. A lasting change in how a Bot works: your own goes to your memory, another Bot's to its instructions.",
      "5. A missing tool or service: a plugin or a connection.",
      "6. Ongoing work no Bot owns: a new Bot.",
      "Do 1 to 4 and say what you changed. Before 5 or 6, say why in one sentence and wait for the person's yes. Before 3 to 6 read references/extend.md of your guide.",
    ].join("\n"),
  ].join("\n\n");
}

/** The file the plugin's send check reads: whether a send to someone outside waits as a draft. */
export const heldSendsFile = (policy: OperatingPolicy): string =>
  `${JSON.stringify({ hold: policy.holdSends })}\n`;

/** Refuses a policy Hermes would drop from the prompt; returns its rendered length otherwise. */
export function checkLength(policy: OperatingPolicy): number {
  const chars = renderPolicy(policy).length;
  if (chars > POLICY_MAX_CHARS) throw new PolicyTooLong(chars);
  return chars;
}

export interface StoredPolicy {
  policy: OperatingPolicy;
  updatedAt: Date | null;
  updatedBy: string | null;
}

type Reader = Pick<Database, "select">;

/** The company's policy, or the defaults while nobody has changed it. */
export async function readPolicy(db: Reader): Promise<StoredPolicy> {
  const [row] = await db
    .select()
    .from(operatingPolicy)
    .where(eq(operatingPolicy.id, POLICY_ID))
    .limit(1);
  if (!row) return { policy: DEFAULT_POLICY, updatedAt: null, updatedBy: null };
  return {
    policy: operatingPolicySchema.parse({
      levels: row.levels,
      spendLimitCents: row.spendLimitCents,
      closedList: row.closedList,
      approvalMode: row.approvalMode,
      fileSnapshots: row.fileSnapshots,
      holdSends: row.holdSends,
      advice: row.advice,
      reviewBot: row.reviewBot,
    }),
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

/** The fields two policies differ in. */
export function changedFields(before: OperatingPolicy, after: OperatingPolicy): PolicyField[] {
  return POLICY_FIELDS.filter(
    (field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]),
  );
}

export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * The moment of a new audit entry: now, or just after the latest entry of any record, so no two
 * entries share a moment and the change log reads newest first even for changes in the same ms.
 */
export async function entryMoment(tx: Pick<Database, "select">, now = Date.now()): Promise<Date> {
  const [latest] = await tx
    .select({ at: auditEntry.at })
    .from(auditEntry)
    .orderBy(desc(auditEntry.at))
    .limit(1);
  return new Date(Math.max(now, (latest?.at.getTime() ?? 0) + 1));
}

/**
 * Writes the audit entry of one company-layer change inside the caller's transaction, and marks the
 * entry it undoes. Returns the new entry's id.
 */
export async function recordChange(
  tx: Pick<Database, "insert" | "update">,
  change: {
    actor: Actor;
    at: Date;
    subject: string;
    subjectId: string;
    before: unknown;
    after: unknown;
    undoes: string | null;
    /** The entry of a change this one is a part of (a team's hand-over). */
    partOf?: string | null;
  },
): Promise<string> {
  const entry = newId();
  await tx.insert(auditEntry).values({
    id: entry,
    at: change.at,
    actorKind: change.actor.kind,
    actorId: change.actor.id,
    subject: change.subject,
    subjectId: change.subjectId,
    before: change.before,
    after: change.after,
    undoes: change.undoes,
    partOf: change.partOf ?? null,
  });
  if (change.undoes)
    await tx.update(auditEntry).set({ undoneBy: entry }).where(eq(auditEntry.id, change.undoes));
  return entry;
}

export interface PolicyChange {
  before: OperatingPolicy;
  after: OperatingPolicy;
  fields: PolicyField[];
  /** The audit entry, absent when nothing changed. */
  entry: string | null;
}

export class PolicyConflict extends Error {
  override name = "PolicyConflict";
  constructor() {
    super("The policy has changed. Read the current policy before saving.");
  }
}

const newId = () => randomBytes(12).toString("base64url");

/**
 * Writes the policy with its audit entry, and a decision record when the approval mode changes,
 * inside the caller's transaction. `undoes` names the entry this write reverses.
 */
export async function writePolicy(
  tx: Tx,
  actor: Actor,
  next: OperatingPolicy,
  guard: { updatedAt: number | null } | { undoes: string },
): Promise<PolicyChange> {
  const { policy: before, updatedAt } = await readPolicy(tx);
  if ("updatedAt" in guard && (updatedAt?.getTime() ?? null) !== guard.updatedAt)
    throw new PolicyConflict();
  const undoes = "undoes" in guard ? guard.undoes : null;
  const fields = changedFields(before, next);
  if (fields.length === 0) return { before, after: before, fields, entry: null };
  if (actor.kind === "bot" && STRICTNESS[next.approvalMode] < STRICTNESS[before.approvalMode])
    throw new ApprovalsNeedAPerson();

  if (fields.includes("reviewBot") && next.reviewBot) await activeBinding(tx, next.reviewBot);
  const at = await entryMoment(tx);
  const person = actor.kind === "person" ? actor.id : null;

  await tx
    .insert(operatingPolicy)
    .values({ id: POLICY_ID, ...next, updatedAt: at, updatedBy: person })
    .onConflictDoUpdate({
      target: operatingPolicy.id,
      set: { ...next, updatedAt: at, updatedBy: person },
    });
  const entry = await recordChange(tx, {
    actor,
    at,
    subject: "policy",
    subjectId: POLICY_ID,
    before,
    after: next,
    undoes,
  });
  if (fields.includes("approvalMode")) {
    await tx.insert(decision).values({
      id: newId(),
      kind: "change",
      actorKind: actor.kind,
      actorId: actor.id,
      data: { field: "approvalMode", before: before.approvalMode, after: next.approvalMode, entry },
      status: "settled",
      choice: next.approvalMode,
      settledByKind: actor.kind,
      settledBy: actor.id,
      settledAt: at,
      createdAt: at,
    });
  }
  return { before, after: next, fields, entry };
}

/** Changes the policy as one transaction; a policy too long for the prompt is refused first. */
export async function changePolicy(
  db: Database,
  actor: Actor,
  next: OperatingPolicy,
  updatedAt: number | null,
): Promise<PolicyChange> {
  checkLength(next);
  return db.transaction((tx) => writePolicy(tx, actor, next, { updatedAt }), {
    behavior: "immediate",
  });
}

/**
 * Brings the company's Hermes in line with a policy: the file every Bot's prompt reads, the
 * approval mode of every Bot, and the review routines and the Bot that writes the company's
 * know-how when the review Bot changed, and a rebuilt prompt for
 * running Bot Chats. The record is already written; what did not reach Hermes is reported, not undone,
 * and the change's entry keeps how many of the Bots it reached.
 */
export async function applyPolicy(
  db: Pick<Database, "update">,
  hub: HermesHub,
  change: Pick<PolicyChange, "after" | "fields" | "entry">,
): Promise<PolicyApplied> {
  if (change.fields.length === 0) return NOTHING_TO_APPLY;
  const of = await hub
    .listBots()
    .then((bots) => bots.length)
    .catch(() => null);
  const prompts = reachesPrompts(change.fields);
  const written = prompts
    ? await writePromptFile(hub, "operating-policy.md", renderPolicy(change.after))
        .then(() => writePromptFile(hub, "conduct.md", renderConduct(change.after)))
        .then(() => writePromptFile(hub, "held-sends.json", heldSendsFile(change.after)))
        .then(() => true)
        .catch(() => false)
    : true;
  const failed = new Set<string>();
  let everyBot = true;
  const each = async (work: Promise<string[]>) => {
    try {
      for (const name of await work) failed.add(botIdOf(hub, name));
    } catch {
      everyBot = false;
    }
  };
  if (change.fields.includes("approvalMode"))
    await each(company.setEveryApprovalMode(hub, change.after.approvalMode));
  if (change.fields.includes("fileSnapshots"))
    await each(company.setEveryFileSnapshots(hub, change.after.fileSnapshots));
  if (change.fields.includes("reviewBot")) {
    const reviewer = change.after.reviewBot ? profileName(hub, change.after.reviewBot) : null;
    await each(syncReviews(new routines.HermesRoutines(hub.api), reviewer).then(() => []));
    await each(company.keepCompanySkills(hub, reviewer));
  }
  if (prompts && written) await each(company.refreshEveryPrompt(hub));
  // A Bot counts as reached only when every step reached it; a failed listing leaves it unknown.
  if (change.entry && of !== null && everyBot)
    await db
      .update(auditEntry)
      .set({ reach: { reached: written ? Math.max(0, of - failed.size) : 0, of } })
      .where(eq(auditEntry.id, change.entry));
  return { written, everyBot, failed: [...failed].sort() };
}

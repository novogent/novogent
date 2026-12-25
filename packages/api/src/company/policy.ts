import { activeBinding } from "./bindings";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { decision, operatingPolicy } from "@novogent/db/schema/company";
import { company, plansOnly, type HermesHub } from "@novogent/hermes";
import { eq } from "drizzle-orm";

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
import type { Access } from "../access/access";
import { writePromptFile } from "./files";
import { syncReviews } from "./reports";

/** The id of the policy's one row; the audit log names the policy by it. */
export const POLICY_ID = "company";

/** The policy a company starts with (plan 5.4): Bots decide and send, and these topics go to a person. */
export const DEFAULT_POLICY: OperatingPolicy = {
  levels: { act: null, record: null },
  spendLimitCents: 5_000,
  closedList: BUILT_IN_TOPICS.map((id) => ({ id, text: null, on: true })),
  approvalMode: "off",
  fileSnapshots: true,
  holdSends: false,
  // Off until it is measured how often it holds what a Bot did read.
  checkSends: false,
  planReserve: 0,
  plansOnly: false,
  advice: "matters",
  reviewBot: null,
};

/** The fields a Hermes setting or the server itself applies; no Bot's prompt reads them. */
const SETTING_ONLY: ReadonlySet<PolicyField> = new Set([
  "checkSends",
  "fileSnapshots",
  "planReserve",
  "plansOnly",
]);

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
 * A Bot's change that takes away what a person still decides: the approval mode, held sends, the
 * spending limit, the words of the decision rights or a topic of the closed list. Hermes asks a
 * person before its own agent changes its approval rules, so only a person makes these looser.
 */
export class ApprovalsNeedAPerson extends Error {
  override name = "ApprovalsNeedAPerson";
  constructor() {
    super(
      "Only a person makes the approval mode looser, lets held sends go out alone, stops the check of what a send names, lets Bots use services billed per call, raises the spending limit, rewords what Bots decide alone, or takes a topic off the closed list or rewords it: they change it on the operating policy page, or apply a limit or held sends you suggest with offer_settings. A Bot may lower the limit, add topics and make the approval mode and held sends stricter.",
    );
  }
}

/**
 * `next` with every part that leaves a person fewer decisions than `now` put back. The words of the
 * decision rights stay whole: nothing here can tell a stricter wording from a looser one.
 */
export function keepingDecisions(now: OperatingPolicy, next: OperatingPolicy): OperatingPolicy {
  const kept = new Map(now.closedList.filter(({ on }) => on).map((item) => [item.id, item]));
  const listed = new Set(next.closedList.map(({ id }) => id));
  return {
    ...next,
    levels: now.levels,
    spendLimitCents: Math.min(now.spendLimitCents, next.spendLimitCents),
    approvalMode:
      STRICTNESS[next.approvalMode] < STRICTNESS[now.approvalMode]
        ? now.approvalMode
        : next.approvalMode,
    holdSends: now.holdSends || next.holdSends,
    checkSends: now.checkSends || next.checkSends,
    plansOnly: now.plansOnly || next.plansOnly,
    closedList: [
      ...next.closedList.map((item) => kept.get(item.id) ?? item),
      ...[...kept.values()].filter(({ id }) => !listed.has(id)),
    ],
  };
}

/** Whether `next` leaves a person fewer decisions than `now`. */
export const loosens = (now: OperatingPolicy, next: OperatingPolicy): boolean =>
  !isDeepStrictEqual(keepingDecisions(now, next), next);

/**
 * Whether the reviews `botId` would write have a person's rights behind them. They run for the owner
 * who chose the Bot when nobody is there, who must have been given the right to give it work.
 */
export function mayReviewFor(access: Access, botId: string): boolean {
  const own = access.unattended();
  return own.may(botId, "assign") && own.may(botId, "manage");
}

export const REVIEWS_NEED_RIGHTS =
  'The reviews run with the rights of the owner who chooses the Bot, who needs access to give it work and to manage it. An owner gives that access under "Who works with which Bot", and then chooses the Bot.';

// Bot-facing text stays English (AGENTS.md "No literal UI text"); the company's own words are
// written as they typed them.
const TOPIC_TEXT: Record<BuiltInTopic, string> = {
  spending:
    "Spending above the limit, and any recurring commitment: a subscription, a contract, a retainer.",
  legal:
    "Legal and identity matters: contracts, terms, signatures, and a statement that binds the company or a person. Ordinary messages in the company's name are not.",
  "account-health": "Anything that could suspend, lock or damage one of the workspace's accounts.",
  "goal-conflict":
    "A conflict between two of the workspace's goals, or between a goal and what a person asked for.",
};

const ACT_TEXT =
  "Choices inside your own work that can be undone and spend nothing beyond your usual model use. Decide and carry on.";
const RECORD_TEXT =
  "Choices other people or Bots will notice, or that spend money within the limit. Decide, carry on, and record the decision with the record_decision tool: what you chose and why.";

const ADVICE_TEXT: Record<Advice, string> = {
  asked: "Respect the requested method and add no tip, note or other way to do it unless they ask.",
  matters:
    "If a change saves work, cuts risk or improves results, say so once, in one sentence, before you start any action it affects. Leave taste alone.",
  always:
    "Whenever you see a better way, suggest it once in one sentence before any action it affects.",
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
    "The workspace operating policy applies to every Bot here. A person's direct instruction in a conversation comes first.",
    "## Decision rights",
    [
      `1. Act: ${policy.levels.act ?? ACT_TEXT}`,
      `2. Act and record: ${policy.levels.record ?? RECORD_TEXT}`,
      "3. A person decides items on the closed list. Do all you can, then use escalate with progress, options, your recommendation, cost of waiting, deadline and default if unanswered. Continue other work. The answer comes to your Bot Chat.",
    ].join("\n"),
    `${spend} Before escalating, use find_precedent. Apply a matching human decision one level lower, within your rights, and decide yourself what a permission it lists covers. When you escalate a kind of decision that will come again, offer from_now_on, so one answer settles the later ones too.`,
    ...(policy.holdSends
      ? [
          "A message you send to someone outside this workspace waits as a draft until a person sends or cancels it, unless one allowed you that way of sending from now on. When a send is held, carry on with the rest of the work; you are told in your Bot Chat what the person chose. Nothing holds what you send from a browser or a script of your own: escalate with the text first.",
        ]
      : [
          "When your task needs a message to someone outside this workspace, send it. Nobody has to approve it first, and each one is recorded. Only a message in work that nobody here asked for, such as one an outsider's words started, waits as a draft; carry on with the rest then.",
        ]),
    "## Closed list",
    topics.length > 0
      ? ["These always go to a person:", ...topics].join("\n")
      : "The workspace reserves no topics for a person beyond spending above the limit.",
    "## When something fails",
    [
      "Check what took effect first. Retry only transient failures when you can avoid duplicate effects.",
      "Try another permitted method or source. Research the cause. Do not repeat checks once you know what is missing.",
      "Use assign_work for another Bot's part. A mention assigns nothing.",
      "If likely to recur, fix the cause within scope or propose the smallest lasting fix and its cost.",
      "Deliver verified progress. Name what remains and request only the access, decision or input needed. Never bypass a refusal.",
    ].join("\n"),
  ].join("\n\n");
}

/** The plugin's limit for the conduct section (`CONDUCT_MAX_CHARS` in hermes-plugin/company.py). */
export const CONDUCT_MAX_CHARS = 1500;

/**
 * How Bots judge work in their own field and when they volunteer advice. A separate section
 * leaves the policy's space for the rules people write.
 */
export function renderConduct(policy: OperatingPolicy): string {
  return [
    "# Working with people",
    "## What people mean",
    "Infer the goal from chat and records. Before work that matters, search memory, files, past decisions, connected mail and services. Ask one short question only if guessing risks loss or rework.",
    "Before doing, delegating or scheduling work, check that what it relies on is there. Never start or schedule work that needs missing access. Finish independent parts.",
    "Spot the biggest constraint or missed opportunity in your role. Weigh costs, risks and effects. When asked only for advice, do not act. For a task, choose the best permitted method, act and verify each part.",
    "A request is the yes to all it takes, new Bots included. Only a company's first plan is shown for one yes. What is free and can be undone, do and tell. Repeat no rejected advice.",
    `Always name errors. Confirm sound work when asked. Never agree to please. ${ADVICE_TEXT[policy.advice]}`,
    "## When the workspace lacks something",
    [
      "Use the first fit.",
      "1. Delegate one-off side work with delegate_task.",
      "2. Ask the responsible Bot or use assign_work.",
      "3. Save a reusable method as a skill on the second request.",
      "4. Change lasting habits in your memory or another Bot's instructions.",
      "5. Add a connection or plugin.",
      "6. Create a Bot for unowned ongoing work.",
      "Do what the request needs, then tell. Only when 5 or 6 is your own idea, ask once. For 3 to 6 read references/extend.md first.",
    ].join("\n"),
  ].join("\n\n");
}

/** The file the plugin's send check reads: whether a send to someone outside waits as a draft. */
export const heldSendsFile = (policy: OperatingPolicy): string =>
  `${JSON.stringify({ hold: policy.holdSends })}\n`;

/** The file the plugin reads: whether a send is held once for what its Bot has not read. */
export const checkSendsFile = (policy: OperatingPolicy): string =>
  `${JSON.stringify({ check: policy.checkSends })}\n`;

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
      checkSends: row.checkSends,
      planReserve: row.planReserve,
      plansOnly: row.plansOnly,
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

export interface PolicyChange {
  updatedAt: number | null;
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
  if (fields.length === 0)
    return { before, after: before, fields, entry: null, updatedAt: updatedAt?.getTime() ?? null };
  if (actor.kind === "bot" && loosens(before, next)) throw new ApprovalsNeedAPerson();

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
  return { before, after: next, fields, entry, updatedAt: at.getTime() };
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

/** Apply the settings of one revision to the home whose roster was verified for the request. */
export async function applyHomePolicy(
  hub: HermesHub,
  members: readonly { name: string; botId: string }[],
  change: Pick<PolicyChange, "after" | "fields"> & { zone: string },
  sectionsChanged = false,
): Promise<PolicyApplied> {
  if (change.fields.length === 0 && !sectionsChanged) return NOTHING_TO_APPLY;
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
      for (const name of await work) {
        const member = members.find((item) => item.name === name);
        if (member) failed.add(member.botId);
        else everyBot = false;
      }
    } catch {
      everyBot = false;
    }
  };
  if (change.fields.includes("approvalMode"))
    await each(company.setEveryApprovalMode(hub, change.after.approvalMode));
  if (change.fields.includes("fileSnapshots"))
    await each(company.setEveryFileSnapshots(hub, change.after.fileSnapshots));
  if (change.fields.includes("checkSends"))
    await each(
      writePromptFile(hub, "check-sends.json", checkSendsFile(change.after)).then(() => []),
    );
  if (change.fields.includes("plansOnly"))
    await each(plansOnly.setPlansOnly(hub, change.after.plansOnly).then(() => []));
  if (change.fields.includes("reviewBot")) {
    const reviewer = members.find((item) => item.botId === change.after.reviewBot)?.name ?? null;
    await each(syncReviews(hub, members, change.after.reviewBot, change.zone).then(() => []));
    await each(company.keepCompanySkills(hub, reviewer));
  }
  if ((prompts || sectionsChanged) && written) await each(company.refreshEveryPrompt(hub));
  return { written, everyBot, failed: [...failed].sort() };
}

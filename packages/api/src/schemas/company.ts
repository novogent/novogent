import { botIdSchema } from "@novogent/api/schemas/bots";
import { kindValuesSchema } from "@novogent/api/schemas/kind-values";
import { workLimitValuesSchema } from "@novogent/api/schemas/limit-values";
import { neverRuleValuesSchema } from "@novogent/api/schemas/never-rules";
import { permissionsSchema } from "@novogent/api/schemas/people";
import { pictureSchema } from "@novogent/api/schemas/picture";
import { planPriceSchema } from "@novogent/api/schemas/plan-prices";
import { routineEditFieldSchema } from "@novogent/api/schemas/routine-edit";
import { timezoneSchema } from "@novogent/api/schemas/time-zone";
import { NOVOGENT_UPDATE, updateChangeSchema } from "@novogent/api/schemas/updates";
import { workPlaceValueSchema } from "@novogent/api/schemas/work-place";
import { BOT_HUES } from "@novogent/tokens";
import { z } from "zod";

/** The closed-list topics every company starts with (plan 5.4); each is worded by its id. */
export const BUILT_IN_TOPICS = ["spending", "legal", "account-health", "goal-conflict"] as const;
export type BuiltInTopic = (typeof BUILT_IN_TOPICS)[number];

/** Hermes's approval modes for a Bot's dangerous commands. */
export const approvalModeSchema = z.enum(["off", "smart", "manual"]);
export type ApprovalMode = z.infer<typeof approvalModeSchema>;

/**
 * When a Bot gives its view of a person's approach without being asked: only when asked
 * (`asked`), when it changes the result (`matters`: an error, a cost, a loss, a clearly better
 * way) or whenever it sees a better way (`always`). At every level it names an error it sees.
 */
export const adviceSchema = z.enum(["asked", "matters", "always"]);
export type Advice = z.infer<typeof adviceSchema>;

/** Hermes skips a plugin prompt section longer than this, so a longer policy is refused. */
export const POLICY_MAX_CHARS = 4000;

const ownText = z.string().trim().min(1).max(200);
const levelText = z.string().trim().min(1).max(300).nullable();

/** A company's own closed-list topic carries an id of this shape; a built-in carries its own. */
export const OWN_TOPIC = /^own-[a-z0-9]{6,16}$/;

const closedListItemSchema = z.union([
  z.object({ id: z.enum(BUILT_IN_TOPICS), text: z.null(), on: z.boolean() }),
  z.object({ id: z.string().regex(OWN_TOPIC), text: ownText, on: z.boolean() }),
]);

/** The shares of a subscription, in percent, the policy can keep back; 0 keeps none. */
export const PLAN_RESERVES = [0, 10, 25, 50] as const;

/**
 * The company's operating policy (plan 5.4) as people edit it. Every built-in topic appears once,
 * switched on or off; the company's own topics follow it.
 */
export const operatingPolicySchema = z.object({
  levels: z.object({ act: levelText, record: levelText }),
  /** What a Bot may spend on one decision without a person, in US cents. */
  spendLimitCents: z.number().int().min(0).max(100_000_000),
  closedList: z
    .array(closedListItemSchema)
    .max(BUILT_IN_TOPICS.length + 16)
    .superRefine((items, ctx) => {
      const ids = items.map((item) => item.id);
      if (new Set(ids).size !== ids.length)
        ctx.addIssue({ code: "custom", message: "Duplicate topic" });
      for (const topic of BUILT_IN_TOPICS)
        if (!ids.includes(topic)) ctx.addIssue({ code: "custom", message: `Missing ${topic}` });
    }),
  approvalMode: approvalModeSchema,
  /** Every Bot's Hermes snapshots the files its turns change, so a chat can put them back. */
  fileSnapshots: z.boolean(),
  /** A Bot's message to someone outside the company waits as a draft a person sends or cancels. */
  holdSends: z.boolean(),
  /** A send that names a link, address or number its Bot has not read is held once, to look again. */
  checkSends: z.boolean().default(false),
  /**
   * The percent of every subscription Bots leave unused: a Bot whose own model runs on one stops
   * when no more than this is left, until the subscription starts again.
   */
  planReserve: z.literal(PLAN_RESERVES),
  /** Bots use only services a plan covers, so no model call is billed on its own. */
  plansOnly: z.boolean().default(false),
  advice: adviceSchema,
  /** The Bot that runs the weekly and nightly reviews (the learning loop); null when none does. */
  reviewBot: botIdSchema.nullable(),
});
export type OperatingPolicy = z.infer<typeof operatingPolicySchema>;
export type PolicyField = keyof OperatingPolicy;
/** Every field of the policy, in the order the schema declares them. */
export const POLICY_FIELDS: readonly PolicyField[] = operatingPolicySchema.keyof().options;

/** One of the Bot hues in packages/tokens: their contrast holds in both themes. */
export const companyHueSchema = z
  .number()
  .int()
  .refine((hue) => (BOT_HUES as readonly number[]).includes(hue), "Not a palette hue");

/**
 * How the company looks in every app: a palette hue, and a colour of the owner's own, which the apps
 * show exactly in its place while it is set.
 */
export const appearanceSchema = z.object({
  hue: companyHueSchema,
  // Lowercase `#rrggbb`, as `botColorSchema` in ./bots, which this module may not import.
  colour: z
    .string()
    .regex(/^#[0-9a-f]{6}$/)
    .nullable(),
});
export type Appearance = z.infer<typeof appearanceSchema>;

/** What the company is called; the apps write their own generic word while it has none. */
export const companyNameSchema = z.string().trim().min(1).max(80);

/** How the company looks in every app: its name, its colour, and its logo once the owner gave one. */
export const companyLookSchema = appearanceSchema.extend({
  name: companyNameSchema.nullable(),
  logo: pictureSchema.nullable(),
});
export type CompanyLook = z.infer<typeof companyLookSchema>;

/** The owner's name for the company, or null to take it away. */
export const nameInputSchema = z.object({ name: companyNameSchema.nullable() });

/** The time zone the company's weeks, reviews and new routines are on. */
export const timeZoneInputSchema = z.object({ timeZone: timezoneSchema });

/** The server's time zone, and the company's, which is the server's until the owner picks one. */
export const clockSchema = z.object({ zone: z.string(), company: z.string() });

/** The owner's new logo for the company, or null to show its initial on its colour again. */
export const logoInputSchema = z.object({ logo: pictureSchema.nullable() });

/** The policy as a person sees it, with who changed it last and how much of the prompt it fills. */
export const policyViewSchema = z.object({
  policy: operatingPolicySchema,
  updatedAt: z.number().nullable(),
  updatedBy: z.string().nullable(),
  chars: z.number().int(),
});
export type PolicyView = z.infer<typeof policyViewSchema>;

/**
 * What reaching the Bots did after a change: whether the policy file was written, whether the
 * Bots could be listed at all, and the Bots whose approval setting or running prompt was missed.
 */
export const policyAppliedSchema = z.object({
  written: z.boolean(),
  everyBot: z.boolean(),
  failed: z.array(z.string()),
});
export type PolicyApplied = z.infer<typeof policyAppliedSchema>;

export const ACTOR_KINDS = ["person", "bot", "system"] as const;

/** A budget's monthly limit in US cents: at least a cent, at most a million dollars. */
export const budgetLimitSchema = z.number().int().min(1).max(100_000_000);
/** The share of a budget's limit at which people are told, in percent. */
export const warnPercentSchema = z.number().int().min(1).max(99);

/** A budget's values as the change log records them before and after a change. */
export const budgetValuesSchema = z.object({
  limitCents: budgetLimitSchema,
  warnPercent: warnPercentSchema,
});
export type BudgetValues = z.infer<typeof budgetValuesSchema>;

/** How far Bots decide alone, from the least to the most. */
export const AUTONOMY_LEVELS = ["guided", "standard", "independent"] as const;
export const autonomyLevelSchema = z.enum(AUTONOMY_LEVELS);
export type AutonomyLevel = z.infer<typeof autonomyLevelSchema>;
/** A level as the change log records it; null where none was set. */
export const autonomyValuesSchema = z.object({ level: autonomyLevelSchema.nullable() });

// A check rather than a pattern: JSON Schema readers without Unicode classes misread `\p{Cc}`.
const isOneLine = (text: string) => !/[\p{Cc}\u2028\u2029]/u.test(text);
const ONE_LINE = "One line without control characters";

/** A goal's or project's title, as people and Bots read it, on one line. */
export const goalTitleSchema = z.string().trim().min(1).max(200).refine(isOneLine, ONE_LINE);
/** The words a goal's number is counted in: `USD`, `customers`, `%`. */
export const goalUnitSchema = z.string().trim().min(1).max(40).refine(isOneLine, ONE_LINE);
/** A goal's number: a target or a measured value. */
export const goalNumberSchema = z.number().finite().min(-1e12).max(1e12);

/** A file in the company's working folder, named by its path inside it: `finance/revenue.md`. */
export const sourceFileSchema = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine(
    (path) =>
      !path.startsWith("/") &&
      !path.includes("\\") &&
      ![...path].some((char) => char.charCodeAt(0) < 0x20) &&
      path.split("/").every((part) => part !== "" && part !== "." && part !== ".."),
    "A path inside the working folder, such as finance/revenue.md",
  );

/** What makes a goal's number good: at least it, at most it, between two, or a plain yes. */
export const goalKindSchema = z.enum(["atLeast", "atMost", "between", "yesNo"]);
export type GoalKind = z.infer<typeof goalKindSchema>;
/** How often a goal's number is expected. */
export const goalRhythmSchema = z.enum(["day", "week", "month"]);
export type GoalRhythm = z.infer<typeof goalRhythmSchema>;
export const goalStateSchema = z.enum(["onTrack", "atRisk", "behind"]);
export type GoalState = z.infer<typeof goalStateSchema>;

/** A state a person gave a goal by hand, why, and by which account and when. */
export const goalHandSchema = z.object({
  state: goalStateSchema,
  note: z.string().max(300),
  by: z.string().nullable(),
  at: z.number(),
});

/**
 * What a goal aims at, as the change log and a settings file keep it. What was written before a goal
 * said which way is better lacks those fields.
 */
export const goalAimSchema = z.object({
  title: goalTitleSchema,
  target: goalNumberSchema,
  unit: goalUnitSchema,
  sourceFile: sourceFileSchema.nullable(),
  kind: goalKindSchema.nullable().default(null),
  /** The upper end of a `between` goal. */
  targetTo: goalNumberSchema.nullable().default(null),
  dueDay: z.iso.date().nullable().default(null),
  rhythm: goalRhythmSchema.default("week"),
});

/** A goal's values as the change log records them; an archived goal is hidden, not deleted. */
export const goalValuesSchema = goalAimSchema.extend({
  hand: goalHandSchema.nullable().default(null),
  archived: z.boolean(),
});
export type GoalValues = z.infer<typeof goalValuesSchema>;

/** A project's values as the change log records them. */
export const projectValuesSchema = z.object({
  goalId: z.string().min(1).max(64),
  title: goalTitleSchema,
  archived: z.boolean(),
});
export type ProjectValues = z.infer<typeof projectValuesSchema>;

/** A dataset's values as the change log records them; an archived one is hidden, not deleted. */
export const datasetValuesSchema = z.object({
  title: goalTitleSchema,
  /** What it holds and who uses it, in a sentence or two. */
  about: z.string().trim().min(1).max(500),
  /** A file or a folder of the working folder. */
  file: sourceFileSchema.nullable(),
  /** The app whose records it is, by its name. */
  app: z.string().trim().min(1).max(64).nullable(),
  /** Where its facts come from. */
  source: z.string().trim().min(1).max(300),
  /** The Bot that keeps it, by company ID. */
  keeper: z.string().min(1).max(64),
  /** The hours after which it is out of date; null when it does not age. */
  validHours: z.number().int().min(1).max(8784).nullable(),
  /** Its keeper gets a card when somebody else changes it. */
  wakes: z.boolean(),
  archived: z.boolean(),
});
export type DatasetValues = z.infer<typeof datasetValuesSchema>;

/** Organization references belong to the same Bot ID namespace as policy and audit records. */
export const memberKeySchema = z
  .string()
  .refine(
    (key) =>
      key.startsWith("bot:")
        ? botIdSchema.safeParse(key.slice(4)).success
        : /^person:[A-Za-z0-9_-]{1,64}$/.test(key),
    "A member is person:<user id> or bot:<bot id>",
  );
/** A person's title in the organization. */
export const memberTitleSchema = z.string().trim().min(1).max(80);

/** The most a Bot's directory entry holds, so every Bot's entry fits the prompt section. */
export const MEMBER_KEEPS_MAX = 600;
/** What a Bot keeps for the company, one thing per line, as its directory entry. */
export const memberKeepsSchema = z.string().trim().min(1).max(MEMBER_KEEPS_MAX);

/** A member's place in the organization as the change log records it. */
export const memberValuesSchema = z.object({
  title: memberTitleSchema.nullable(),
  reportsTo: memberKeySchema.nullable(),
  /** A Bot's directory entry; a person's is always null. */
  keeps: memberKeepsSchema.nullable(),
});
export type MemberValues = z.infer<typeof memberValuesSchema>;

/** Whether a person is an owner of the installation (a superadmin), as the change log records it. */
export const ownerValuesSchema = z.object({ owner: z.boolean() });
export type OwnerValues = z.infer<typeof ownerValuesSchema>;

/** Whether somebody on a messaging channel runs every command and approves the steps that wait. */
export const channelOwnerValuesSchema = z.object({
  named: z.boolean(),
  /** The person whose own account it is, when one of them said so. */
  account: z.string().nullable().default(null),
});

/** What a person may do with one Bot (ADR-029); none of the four implies another. */
export const botRightsSchema = z.object({
  /** Talk with it in their own conversation. */
  message: z.boolean(),
  /** Bring it into a conversation with other people. */
  share: z.boolean(),
  /** Give it tasks and routines. */
  assign: z.boolean(),
  /** Change its settings; opens nobody's conversation. */
  manage: z.boolean(),
});

export type BotRights = z.infer<typeof botRightsSchema>;

/** The rights in the order every screen lists them. */
export const BOT_RIGHTS = botRightsSchema.keyof().options;

/** What a Bot may use in conversations (ADR-029); the computer reaches the other two as well. */
export const chatReachSchema = z.object({
  /** Commands, scripts, the browser and the screen. */
  computer: z.boolean(),
  /** The services the Bot is signed in to. */
  accounts: z.boolean(),
  /** The company's working folder. */
  files: z.boolean(),
});
export type ChatReach = z.infer<typeof chatReachSchema>;

/** The parts in the order every screen lists them. */
export const CHAT_REACH = chatReachSchema.keyof().options;

/** A reply view as the change log records it: the version that was current and its title. */
export const viewValuesSchema = z.object({ version: z.string(), title: z.string() });
export type ViewValues = z.infer<typeof viewValuesSchema>;

/** A company app as the change log records it: the version that was current and its title. */
export const appValuesSchema = z.object({ version: z.string(), title: z.string() });
export type AppValues = z.infer<typeof appValuesSchema>;

/** Who an app is open to, as the change log records it, by account id. */
export const appAudienceValuesSchema = z.object({
  /** The person the app belongs to, who asked for it; null once their account is gone. */
  person: z.string().nullable(),
  everyone: z.boolean(),
  /** The people it was opened to by name, besides its person. */
  people: z.array(z.string()),
});
export type AppAudienceValues = z.infer<typeof appAudienceValuesSchema>;

/** What an app's page may spend a day on model calls, in US cents. */
export const appAskLimitsSchema = z.object({
  personCents: z.number().int().min(0).max(100_000),
  appCents: z.number().int().min(0).max(1_000_000),
});
export type AppAskLimits = z.infer<typeof appAskLimitsSchema>;

/** A record an app keeps, as the change log records it: its data, which an undo writes back. */
export const appRecordValuesSchema = z.object({ data: z.unknown() });
export type AppRecordValues = z.infer<typeof appRecordValuesSchema>;

/** Where a file put into an app is kept, as the change log records it. */
export const appUploadValuesSchema = z.object({ app: z.string(), collection: z.string() });

/** What every audit entry carries, whatever it changed. */
const auditEntryBase = {
  id: z.string(),
  at: z.number(),
  actor: z.object({
    kind: z.enum(ACTOR_KINDS),
    id: z.string().nullable(),
    /** A person's name or a Bot's company ID; empty for the server itself. */
    name: z.string().nullable(),
  }),
  /** The change this one undid. */
  undoes: z.string().nullable(),
  undone: z.boolean(),
  /** Only the latest change of a record can be undone. */
  undoable: z.boolean(),
};

/**
 * One change in the audit log, with who made it and whether it can still be undone: the operating
 * policy, with the fields it touched, or a budget, a goal, a project, a member of the organization,
 * the installation's owner or a reply view, with its values before and after (null where there was
 * none).
 */
export const auditEntrySchema = z.discriminatedUnion("subject", [
  z.object({
    ...auditEntryBase,
    subject: z.literal("policy"),
    fields: z.array(z.string()),
    /** How many of the Bots the change reached once applied; null when Hermes did not answer. */
    reach: z.object({ reached: z.number().int().min(0), of: z.number().int().min(0) }).nullable(),
  }),
  /**
   * A Bot's instructions (its SOUL), how it answers or its starters changed, or several of them;
   * the texts stay in the log and are not listed.
   */
  z.object({
    ...auditEntryBase,
    subject: z.literal("instructions"),
    botId: botIdSchema,
    parts: z.array(z.enum(["soul", "answerStyle", "starters"])),
  }),
  /** A skill written, changed or removed; the texts stay in the log and are not listed. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("skill"),
    /** The Bot whose skill it is; null for the company's. */
    botId: botIdSchema.nullable(),
    skill: z.string(),
    kind: z.enum(["created", "changed", "removed"]),
  }),
  /** One setting of a Bot's Hermes config, by its dotted key, with its values before and after. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("hermesSetting"),
    botId: botIdSchema,
    key: z.string(),
    before: z.unknown(),
    after: z.unknown(),
  }),
  /** Who decides on a Bot's messaging channel: one person named or removed. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("channelOwner"),
    botId: botIdSchema,
    platform: z.string(),
    /** The platform's own id of the person. */
    userId: z.string(),
    before: channelOwnerValuesSchema,
    after: channelOwnerValuesSchema,
  }),
  /** Where Bots may work: the rule before and after (ADR-031). */
  z.object({
    ...auditEntryBase,
    subject: z.literal("workPlace"),
    before: workPlaceValueSchema,
    after: workPlaceValueSchema,
  }),
  /**
   * A person allowed or turned off a Bot on their own computer, or a turn of theirs used it
   * (ADR-031). What ran there is not in the log.
   */
  z.object({
    ...auditEntryBase,
    subject: z.literal("personComputer"),
    botId: botIdSchema,
    kind: z.enum(["allowed", "turnedOff", "used"]),
  }),
  /** Novogent's own version: what an owner decided about its updates and how each one ended. */
  z.object({
    ...auditEntryBase,
    subject: z.literal(NOVOGENT_UPDATE),
    change: updateChangeSchema,
  }),
  z.object({
    ...auditEntryBase,
    subject: z.literal("budget"),
    /** The Bot the budget limits, by company ID; null for the company's and a team's. */
    botId: botIdSchema.nullable(),
    /** The member whose team the budget limits; null for the company's and a Bot's. */
    team: z.string().nullable(),
    /** A person's name for a team led by a person, by member key; a Bot's comes from the roster. */
    names: z.record(z.string(), z.string()),
    before: budgetValuesSchema.nullable(),
    after: budgetValuesSchema.nullable(),
  }),
  z.object({
    ...auditEntryBase,
    /** What a plan costs each month; null while no price is set. */
    subject: z.literal("planPrice"),
    before: planPriceSchema.omit({ service: true }).nullable(),
    after: planPriceSchema.omit({ service: true }).nullable(),
  }),
  z.object({
    ...auditEntryBase,
    /** What Bots never do: a rule added or taken away; null when it can no longer be read. */
    subject: z.literal("neverRule"),
    added: z.boolean(),
    rule: neverRuleValuesSchema.nullable(),
  }),
  z.object({
    ...auditEntryBase,
    /** What one use of a connection's tools costs; null while none has a price. */
    subject: z.literal("toolPrice"),
    botId: z.string(),
    connection: z.string(),
    /** How many of its tools have a price now. */
    tools: z.number().int().nonnegative(),
  }),
  z.object({
    ...auditEntryBase,
    /** A limit on work: on starts without a person, or on the use of whom `botId` or `team` names. */
    subject: z.literal("limit"),
    of: z.enum(["starts", "use"]),
    botId: botIdSchema.nullable(),
    team: z.string().nullable(),
    names: z.record(z.string(), z.string()),
    before: workLimitValuesSchema.nullable(),
    after: workLimitValuesSchema.nullable(),
  }),
  z.object({
    ...auditEntryBase,
    subject: z.literal("autonomy"),
    /** Whose level, as a budget names it. */
    botId: z.string().nullable(),
    team: memberKeySchema.nullable(),
    names: z.record(z.string(), z.string()),
    before: autonomyValuesSchema,
    after: autonomyValuesSchema,
  }),
  /** The model a team works with; null while it has none of its own. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("teamModel"),
    team: memberKeySchema,
    names: z.record(z.string(), z.string()),
    model: z.string().nullable(),
  }),
  z.object({
    ...auditEntryBase,
    subject: z.literal("teamPause"),
    team: memberKeySchema,
    names: z.record(z.string(), z.string()),
    paused: z.boolean(),
  }),
  /** What a Bot brings up by itself; its texts stay in the log and are not listed. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("initiative"),
    botId: z.string(),
    parts: z.array(z.enum(["advice", "wishes", "learned"])),
  }),
  z.object({
    ...auditEntryBase,
    subject: z.literal("goal"),
    goalId: z.string(),
    before: goalValuesSchema.nullable(),
    after: goalValuesSchema.nullable(),
  }),
  z.object({
    ...auditEntryBase,
    subject: z.literal("project"),
    projectId: z.string(),
    before: projectValuesSchema.nullable(),
    after: projectValuesSchema.nullable(),
  }),
  z.object({
    ...auditEntryBase,
    subject: z.literal("workKind"),
    kindId: z.string(),
    before: kindValuesSchema.nullable(),
    after: kindValuesSchema.nullable(),
  }),
  z.object({
    ...auditEntryBase,
    subject: z.literal("dataset"),
    datasetId: z.string(),
    before: datasetValuesSchema.nullable(),
    after: datasetValuesSchema.nullable(),
  }),
  z.object({
    ...auditEntryBase,
    subject: z.literal("member"),
    member: memberKeySchema,
    /** A person's name for each member key the entry names; a Bot's name comes from the roster. */
    names: z.record(z.string(), z.string()),
    before: memberValuesSchema.nullable(),
    after: memberValuesSchema.nullable(),
  }),
  /**
   * A team handed from one lead to another, or that hand-over undone: what it moved is counted from
   * its parts, which the log does not list on their own.
   */
  z.object({
    ...auditEntryBase,
    subject: z.literal("handover"),
    from: memberKeySchema,
    to: memberKeySchema,
    /** A person's name for each member key the entry names; a Bot's name comes from the roster. */
    names: z.record(z.string(), z.string()),
    /** Members whose line moved. */
    members: z.number().int().nonnegative(),
    /** Whether a team budget moved. */
    budget: z.boolean(),
    /** Memory facts moved. */
    facts: z.number().int().nonnegative(),
  }),
  z.object({
    ...auditEntryBase,
    subject: z.literal("owner"),
    /** The person made an owner or a member again, and their name when the account still exists. */
    userId: z.string(),
    person: z.string().nullable(),
    before: ownerValuesSchema.nullable(),
    after: ownerValuesSchema.nullable(),
  }),
  /** What a person may do in the company beside their Bots. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("permissions"),
    userId: z.string(),
    person: z.string().nullable(),
    before: permissionsSchema,
    after: permissionsSchema,
  }),
  /** A person's account closed, or opened again. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("account"),
    userId: z.string(),
    person: z.string().nullable(),
    open: z.boolean(),
  }),
  /** What a person may do with a Bot, changed by an owner or given to a company's only account. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("botAccess"),
    botId: z.string(),
    userId: z.string(),
    /** The person's name while the account still exists. */
    person: z.string().nullable(),
    before: botRightsSchema,
    after: botRightsSchema,
  }),
  /** Whether one Bot may write to another. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("botLink"),
    from: z.string(),
    to: z.string(),
    allowed: z.boolean(),
  }),
  /** Whether a person may read what others write to a Bot in messaging apps. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("channelReader"),
    botId: z.string(),
    /** The person's name while the account still exists. */
    person: z.string().nullable(),
    allowed: z.boolean(),
  }),
  /** The access a restore on a new computer closed until an owner gives it back. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("restoredAccess"),
    /** How many people lost Bots. */
    people: z.number().int().nonnegative(),
  }),
  /**
   * What a restore closed outside Novogent: the approved senders of messaging apps, the allowlist
   * settings that lost a name or an open door, and the webhooks. An owner lets each in again.
   */
  z.object({
    ...auditEntryBase,
    subject: z.literal("restoredSenders"),
    senders: z.array(z.object({ profile: z.string(), platform: z.string(), userId: z.string() })),
    /** By environment name or path in the Hermes config, such as `platforms.telegram.extra.allow_from`. */
    settings: z.array(z.object({ profile: z.string(), key: z.string() })),
    webhooks: z.array(z.string()),
  }),
  /**
   * An answer to a Bot that outlasts its turn: a step it may take without asking from now on, or a
   * key or login it keeps. The value itself is in no log.
   */
  z.object({
    ...auditEntryBase,
    subject: z.literal("answer"),
    botId: botIdSchema,
    kind: z.enum(["approval", "value"]),
    /** The step allowed for good, or the name of the key or login. */
    asked: z.string().nullable(),
  }),
  /** What a Bot may use in conversations. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("botReach"),
    botId: z.string(),
    after: chatReachSchema,
  }),
  /** Who takes part in a conversation several people read: opened, people added, or one out of it. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("sharedConversation"),
    kind: z.enum(["group", "topic"]),
    botIds: z.array(z.string()),
    /** The names of the people in it after the change, as far as their accounts still exist. */
    people: z.array(z.string()),
    /** Who is out of it; null for any other change. */
    left: z.string().nullable(),
    /** Who its host added. */
    joined: z.array(z.string()).optional(),
    /** The change gave a group other Bots; `botIds` are the ones it has since. */
    otherBots: z.literal(true).optional(),
  }),
  /** The notes of a group: who changed them and when. Neither the group nor a word of them is here. */
  z.object({ ...auditEntryBase, subject: z.literal("groupNotes") }),
  /** A working rule of the company, a team or a Bot; its text stays in the log and is not listed. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("rule"),
    title: z.string(),
    /** The lead of the team it is for, or the Bot; neither for the company's. */
    team: z.string().nullable(),
    bot: botIdSchema.nullable(),
    /** A person's name for a team led by a person, by member key; a Bot's comes from the roster. */
    names: z.record(z.string(), z.string()),
    kind: z.enum(["created", "changed", "removed"]),
  }),
  /** A view Bots draw replies with, saved or removed; null before its first save or after removal. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("view"),
    name: z.string(),
    before: viewValuesSchema.nullable(),
    after: viewValuesSchema.nullable(),
  }),
  /** A company app published, removed or put back; null before its first publish or after removal. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("app"),
    name: z.string(),
    before: appValuesSchema.nullable(),
    after: appValuesSchema.nullable(),
  }),
  /** Who an app is open to. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("appAudience"),
    app: z.string(),
    everyone: z.boolean(),
    /** The names of the people who open it after the change, as far as their accounts exist. */
    people: z.array(z.string()),
  }),
  /** What an app may spend a day on the model calls its page asks for, after the change. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("appAskLimits"),
    app: z.string(),
    ...appAskLimitsSchema.shape,
  }),
  /** A record of an app written or removed; its data stays in the log and is not listed. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("appRecord"),
    app: z.string(),
    collection: z.string(),
    recordId: z.string(),
    kind: z.enum(["created", "changed", "removed"]),
  }),
  /** A routine Novogent paused because it kept failing for one cause, or the undo of that. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("routine"),
    botId: z.string(),
    routineId: z.string(),
    name: z.string(),
    on: z.boolean(),
    times: z.number().int().nullable(),
  }),
  /** A Bot changed a routine, or its change was taken back; `fields` names what differs. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("routineEdit"),
    botId: z.string(),
    routineId: z.string(),
    name: z.string(),
    fields: z.array(routineEditFieldSchema),
  }),
  /** Finished tasks the server put into the archive, or the ones brought back by the undo of that. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("cardsArchived"),
    titles: z.array(z.string()),
  }),
  /** A file put into an app or taken away; its name may be private and is not listed. */
  z.object({
    ...auditEntryBase,
    subject: z.literal("appUpload"),
    ...appUploadValuesSchema.shape,
    kind: z.enum(["created", "removed"]),
  }),
]);
export type AuditEntry = z.infer<typeof auditEntrySchema>;
export type AuditSubject = AuditEntry["subject"];

/** Every kind of record the change log lists. */
export const AUDIT_SUBJECTS: readonly AuditSubject[] = auditEntrySchema.options.map(
  (option) => option.shape.subject.value,
);

export const auditPageSchema = z.object({
  entries: z.array(auditEntrySchema),
  /** The cursor for the older page; empty at the oldest. */
  next: z.string().nullable(),
});
export type AuditPage = z.infer<typeof auditPageSchema>;

/** Who recorded or settled a decision, with the name a person sees. */
const actorViewSchema = z.object({
  kind: z.enum(ACTOR_KINDS),
  id: z.string().nullable(),
  /** A person's name or a Bot's company ID; empty for the server itself. */
  name: z.string().nullable(),
});

export const DECISION_KINDS = [
  "escalation",
  "decision",
  "draft",
  "change",
  "reversal",
  "takeover",
  "review",
  "rule",
] as const;

/** One option of an escalation, by the id an answer names. */
export const decisionOptionSchema = z.object({ id: z.string(), label: z.string() });

/**
 * The money a decision spends or commits: a sum, its ISO 4217 currency code and, when its Bot gave
 * them, a few words on what it covers ("2 weeks, 2 channels").
 */
export const decisionAmountSchema = z.object({
  value: z.number().nonnegative().max(1e12),
  currency: z.string().regex(/^[A-Z]{3}$/),
  note: z.string().trim().min(1).max(80).optional(),
});
export type DecisionAmount = z.infer<typeof decisionAmountSchema>;
export type DecisionOptionView = z.infer<typeof decisionOptionSchema>;

export const REVIEW_VERDICTS = ["approve", "change", "skip"] as const;
export const reviewVerdictSchema = z.enum(REVIEW_VERDICTS);
export type ReviewVerdict = z.infer<typeof reviewVerdictSchema>;

/** One option of a review: the Bot's words, and what a person said of it once answered. */
export const reviewItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  detail: z.string().nullable(),
  verdict: reviewVerdictSchema.nullable(),
  note: z.string().nullable(),
});
export type ReviewItem = z.infer<typeof reviewItemSchema>;

/**
 * A decision as people see it: a Bot's escalation waiting for a person or answered, a decision a
 * Bot made itself, a policy change, a reversal, a held draft, or a Bot's request for a person to
 * take its computer over for one step (`takeover`, whose `data.takenBy` names who has it), or a
 * review of options a person approves, changes or skips one by one (`review`), or a changed working
 * rule that applies already and that its owner or lead keeps or undoes, or one a Bot proposes
 * (`rule`, whose `data` is `ruleChangeSchema` in ./rules). Option ids name the
 * recommendation, the silence default and the choice.
 */
export const decisionViewSchema = z.object({
  id: z.string(),
  kind: z.enum(DECISION_KINDS),
  status: z.enum(["pending", "settled"]),
  /** The Bot it concerns, by company ID. */
  bot: botIdSchema.nullable(),
  cardId: z.string().nullable(),
  topic: z.string().nullable(),
  /**
   * The board task the decision holds, by its title and the goal it serves, when a Bot handed it
   * over with `assign_work`; null for a decision on no task or on a task Novogent did not record.
   */
  work: z.object({ title: z.string(), goal: z.string().nullable() }).nullable(),
  title: z.string().nullable(),
  detail: z.string().nullable(),
  level: z.number().int().nullable(),
  options: z.array(decisionOptionSchema),
  recommendation: z.string().nullable(),
  costOfWaiting: z.string().nullable(),
  /** The money it spends or commits, when its Bot named any. */
  amount: decisionAmountSchema.nullable(),
  /** What applies when nobody answers by the deadline; null when the question then stays open. */
  silenceDefault: z.string().nullable(),
  deadline: z.number().nullable(),
  /** What a kind needs beyond the shared fields, such as a policy change's values. */
  data: z.record(z.string(), z.unknown()).nullable(),
  choice: z.string().nullable(),
  note: z.string().nullable(),
  actor: actorViewSchema,
  settledBy: actorViewSchema.nullable(),
  settledAt: z.number().nullable(),
  /** The decision this one reverses, and the latest reversal of this one. */
  reverses: z.string().nullable(),
  reversedBy: z.string().nullable(),
  /** The answer reached the Bot's work. */
  delivered: z.boolean(),
  createdAt: z.number(),
  /** A review's options with their verdicts; null for every other kind. */
  review: z.array(reviewItemSchema).nullable(),
  /**
   * The waiting drafts that send the same message, this one included and the oldest first, by whom
   * each goes to; null for a decision that stands alone. A list holds the oldest of them.
   */
  copies: z.array(z.object({ id: z.string(), to: z.string() })).nullable(),
});
export type DecisionView = z.infer<typeof decisionViewSchema>;

export const decisionsPageSchema = z.object({
  decisions: z.array(decisionViewSchema),
  /** The cursor for the older page; empty at the oldest. */
  next: z.string().nullable(),
  /**
   * How many decisions every page together holds, by status: every filter but `status` narrows
   * them, so a filter can name the count of each status at once.
   */
  counts: z.object({
    pending: z.number().int().nonnegative(),
    settled: z.number().int().nonnegative(),
  }),
});
export type DecisionsPage = z.infer<typeof decisionsPageSchema>;

/** Every decision waiting for a person, newest first: what For you, the Hub and the badges count. */
export const waitingDecisionsSchema = z.object({ decisions: z.array(decisionViewSchema) });
export type WaitingDecisions = z.infer<typeof waitingDecisionsSchema>;

/**
 * Which decisions a page lists, newest first: newest created, or newest settled when it lists only
 * settled ones (`status: "settled"`, `settledSince` or `settledBy`).
 */
export const decisionsInputSchema = z.object({
  status: z.enum(["pending", "settled"]).optional(),
  /** Words every listed decision holds in its title, detail or note: the precedent search. */
  query: z.string().trim().max(200).optional(),
  bot: botIdSchema.optional(),
  /** Only the decisions settled at or after this time, in milliseconds. */
  settledSince: z.number().int().nonnegative().optional(),
  /** Only the decisions this person settled, by their account id. */
  settledBy: z.string().min(1).max(64).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.number().int().min(1).max(100).default(30),
});

/**
 * The choice of a person who answers an escalation in their own words instead of picking one of its
 * options; the note then holds the answer.
 */
export const OWN_ANSWER = "own";

/**
 * The answer to an owner's action, a held send or a question with `lastingSchema` that says yes to
 * this one and to the Bot's later ones of the same kind, until its days end or it is reversed.
 */
export const FROM_NOW_ON = "always";

/**
 * What a Bot asks to be allowed from now on beside its question: the kind of decision it may then
 * make itself, the owner's actions that takes, the most each may spend and for how many days.
 */
export const lastingSchema = z.object({
  covers: z.string(),
  actions: z.array(z.string()),
  each: decisionAmountSchema.nullable(),
  days: z.number().int().positive(),
});
export type Lasting = z.infer<typeof lastingSchema>;

export const lastingOf = (view: { data?: unknown }): Lasting | null =>
  z.object({ lasting: lastingSchema }).safeParse(view.data).data?.lasting ?? null;

const DAY_MS = 86_400_000;

/** When what was allowed at `from` ends, in milliseconds; null when it holds until it is taken back. */
export function lastsUntil(view: { data?: unknown }, from: number): number | null {
  const lasting = lastingOf(view);
  return lasting ? from + lasting.days * DAY_MS : null;
}

/** An option's id, or `OWN_ANSWER` with the answer itself in the note. */
const choiceSchema = z
  .string()
  .min(1)
  .max(16)
  .describe(
    `An option's id, or "${OWN_ANSWER}" on an escalation to answer in other words, given in note.`,
  );

/** A person's answer to a waiting escalation, and where they gave it. */
export const answerInputSchema = z.object({
  id: z.string().min(1).max(64),
  choice: choiceSchema,
  note: z.string().trim().max(1000).optional(),
  via: z.enum(["notification", "app"]).default("app"),
  notificationDevice: z.uuid().optional(),
  callShown: z
    .literal(true)
    .optional()
    .describe(
      `The screen showed the whole call or message; needed to allow an owner's action and for "${FROM_NOW_ON}".`,
    ),
  copies: z
    .array(z.string().min(1).max(64))
    .max(200)
    .optional()
    .describe(
      "The other drafts of the same message shown with this one, which get the same answer.",
    ),
});

/** A person's verdict on every option of a waiting review; a change says what to change. */
export const answerReviewInputSchema = z.object({
  id: z.string().min(1).max(64),
  verdicts: z
    .array(
      z
        .object({
          id: z.string().min(1).max(16),
          verdict: reviewVerdictSchema,
          note: z.string().trim().max(1000).optional(),
        })
        .refine((each) => each.verdict !== "change" || Boolean(each.note), {
          message: "a change says what to change",
          path: ["note"],
        }),
    )
    .min(1)
    .max(8),
});
export type AnswerReviewInput = z.infer<typeof answerReviewInputSchema>;

/** A reversal: another answer for an escalation, or a reason for undoing a Bot's own decision. */
export const reverseInputSchema = z.object({
  id: z.string().min(1).max(64),
  choice: choiceSchema.optional(),
  note: z.string().trim().max(1000).optional(),
});

/** A company record that changed, named so an open screen reads it again. */
export const companyChangeSchema = z.object({
  topic: z.enum([
    "decisions",
    "budget",
    "goals",
    "organization",
    "reports",
    "board",
    "cards",
    "views",
    "apps",
    "rules",
    "data",
    "repairs",
    "repeats",
    /** What people shared with their colleagues. */
    "shares",
    /** What Bots wait for in their chats. */
    "waits",
    /** A person's own, told to their devices alone. */
    "reminders",
    "later",
    "colleagues",
    /** A Bot's mail address, what it got and the addresses people write from. */
    "mail",
    /** Who may work with which Bot, or which Bots write to each other: any list can be another. */
    "access",
  ]),
});
export type CompanyChange = z.infer<typeof companyChangeSchema>;

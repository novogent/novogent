import { languages } from "@novogent/i18n/languages";
import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { callChoicesSchema, callSettingsSchema } from "./calls.ts";
import type { Ask } from "./chat.ts";
import type { LaterProblem } from "./later.ts";
import { conversationSchema } from "./conversation.ts";
import type { Repair } from "./repairs.ts";
import { routineIdSchema } from "./routines.ts";
import type { RuleScope } from "./rules.ts";
import { isZone, wallClock } from "./time-zone.ts";

const base64url = (bytes: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+={0,2}$/, "base64url")
    .refine((value) => decodedLength(value) === bytes, `${bytes} bytes`);

/** The byte length of a base64url string, without decoding it. */
function decodedLength(value: string): number {
  const bare = value.replace(/=+$/, "");
  return Math.floor((bare.length * 3) / 4);
}

/** A browser's push subscription as `PushSubscription.toJSON()` gives it. */
export const pushSubscriptionSchema = z.object({
  endpoint: z.url().max(2048),
  keys: z.object({ p256dh: base64url(65), auth: base64url(16) }),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

/** A registration ID belongs to one device and one authenticated session. */
export const deviceIdSchema = z
  .string()
  .min(8)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "A device id");

export const noteLanguageSchema = z.enum(languages);
export type NoteLanguage = z.infer<typeof noteLanguageSchema>;

/** Minutes after midnight. */
const minuteOfDaySchema = z
  .number()
  .int()
  .min(0)
  .max(24 * 60 - 1);

/** Quiet hours on the person's wall clock: notes still arrive, without sound. */
export const quietHoursSchema = z
  .object({
    start: minuteOfDaySchema,
    end: minuteOfDaySchema,
  })
  .refine((hours) => hours.start !== hours.end, "Quiet hours start and end at different times");
export type QuietHours = z.infer<typeof quietHoursSchema>;

/** Quiet hours with the zone the person reads in now, whose clock they are on. */
export type ClockedQuietHours = QuietHours & { timeZone: string };

/** Whether `at` falls inside the quiet hours; they may run past midnight. */
export function inQuietHours(hours: ClockedQuietHours | null, at: number): boolean {
  if (!hours || !isZone(hours.timeZone)) return false;
  const { h, mi } = wallClock(at, hours.timeZone);
  const now = h * 60 + mi;
  return hours.start < hours.end
    ? now >= hours.start && now < hours.end
    : now >= hours.start || now < hours.end;
}

/** How much a person hears from one Bot. */
export const botNotifyLevelSchema = z.enum(["all", "needs", "off"]);
export type BotNotifyLevel = z.infer<typeof botNotifyLevelSchema>;

/** Bot choices: the level of each Bot chosen for, and `default` for every other Bot. */
export const botChoicesSchema = z.object({
  default: botNotifyLevelSchema,
  bots: z.record(botIdSchema, botNotifyLevelSchema),
});
export type BotChoices = z.infer<typeof botChoicesSchema>;

/** How much `choices` hear from a Bot; a company-wide note (no Bot) is heard whatever they say. */
export const levelOf = (choices: BotChoices, botId: string): BotNotifyLevel =>
  botId ? (choices.bots[botId] ?? choices.default) : "all";

export const notificationDeviceSchema = z.object({
  id: z.string(),
  label: z.string(),
  enabled: z.boolean(),
  createdAt: z.number(),
  /** The device the asking browser signed up as. */
  current: z.boolean(),
  /** The device's own Bot choices; null while it follows the person's. */
  bots: botChoicesSchema.nullable(),
});
export type NotificationDevice = z.infer<typeof notificationDeviceSchema>;

export const notificationsOverviewSchema = z.object({
  /** The installation's public push key, for `PushManager.subscribe`. */
  publicKey: z.string(),
  /** Whether the server still knows the asking browser's device, and whether it is on. */
  device: z.object({ known: z.boolean(), enabled: z.boolean() }),
  devices: z.array(notificationDeviceSchema),
  hideContent: z.boolean(),
  /** `timeZone` is the person's own as the server knows it now, not a choice kept with the hours. */
  quietHours: z.object({ start: z.number(), end: z.number(), timeZone: z.string() }).nullable(),
  /** The person's Bot choices, which every device without its own follows. */
  bots: botChoicesSchema,
  /** Routines whose results this person muted. */
  mutedRoutines: z.array(z.object({ botId: botIdSchema, routineId: z.string() })),
  /** Whether and why Bots may call this person inside the app. */
  calls: callSettingsSchema,
});
export type NotificationsOverview = z.infer<typeof notificationsOverviewSchema>;

export const registerDeviceInputSchema = z.object({
  subscription: pushSubscriptionSchema,
  /** The push address a renewed subscription replaces. */
  previous: z.url().max(2048).optional(),
  language: noteLanguageSchema,
  label: z.string().trim().min(1).max(80),
});

export const updateNotificationsInputSchema = z.object({
  hideContent: z.boolean().optional(),
  quietHours: quietHoursSchema.nullable().optional(),
  calls: callChoicesSchema.partial().optional(),
});

/**
 * One Bot's level, for the person or, with `device`, for that device alone, and whether the Bot may
 * call the person, for the reasons they switched on and on its own judgment.
 */
export const setBotNotifyInputSchema = z
  .object({
    botId: botIdSchema,
    level: botNotifyLevelSchema.optional(),
    device: deviceIdSchema.optional(),
    mayCall: z.boolean().optional(),
    callsWhenAsked: z.boolean().optional(),
    callsOnItsOwn: z.boolean().optional(),
  })
  .refine(
    ({ level, mayCall, callsWhenAsked, callsOnItsOwn }) =>
      [level, mayCall, callsWhenAsked, callsOnItsOwn].some((each) => each !== undefined),
    "Nothing to set",
  )
  .refine((input) => input.device === undefined || input.level !== undefined, "A device's level");

/** The level of every Bot not chosen for, for the person or, with `device`, for that device. */
export const setBotDefaultInputSchema = z.object({
  level: botNotifyLevelSchema,
  device: deviceIdSchema.optional(),
});

/**
 * One device's settings: whether it gets notes at all, and whether it keeps its own Bot choices
 * (made from the person's at that moment) or follows the person's.
 */
export const setDeviceInputSchema = z
  .object({
    device: deviceIdSchema,
    enabled: z.boolean().optional(),
    ownBots: z.boolean().optional(),
  })
  .refine((input) => input.enabled !== undefined || input.ownBots !== undefined, "Nothing to set");

export const setRoutineNotifyInputSchema = z.object({
  botId: botIdSchema,
  routineId: routineIdSchema,
  muted: z.boolean(),
});

/** Whether the asking phone shows the progress of long replies on its lock screen. */
export const setProgressInputSchema = z.object({ device: deviceIdSchema, shows: z.boolean() });

/** What the push service said about a test note: taken for the device, or not. */
export const testNoteSchema = z.object({ sent: z.boolean() });

const tabIdSchema = z
  .string()
  .min(8)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "A tab id");

/** A tab's count of its messages; each is its own request, so the server drops one that arrives late. */
const presenceSeqSchema = z.number().int().nonnegative();

/**
 * Where the person is, as one tab of the app says it on every change and every 20 seconds:
 * `active` while it is in front, focused and touched lately; `here` while the person is at that
 * device; `viewing` the conversation open in front, about which nobody hears meanwhile; `onCall`
 * while the person talks with a Bot there, so no other Bot rings.
 */
export const presenceInputSchema = z.union([
  z.object({
    tab: tabIdSchema,
    seq: presenceSeqSchema,
    device: deviceIdSchema.optional(),
    active: z.boolean(),
    here: z.boolean(),
    viewing: conversationSchema.optional(),
    onCall: z.literal(true).optional(),
  }),
  z.object({ tab: tabIdSchema, seq: presenceSeqSchema, gone: z.literal(true) }),
]);
export type PresenceInput = z.infer<typeof presenceInputSchema>;

/**
 * Something worth a notification, as the server's watcher noticed it, before it is put into
 * words for a device's language. Each kind is about one Bot, except a company budget's, whose
 * empty `botId` reaches everyone.
 */
/** Whom a request or a card is for, when not for everyone who works with the Bot. */
type About = {
  /** The person whose own conversation it came from. */
  forUser?: string;
  /** It is about a card, which only whoever may give the Bot work sees. */
  onCard?: true;
};

/**
 * The conversation with one Bot a note is about: a person's own main one by its `session`, a
 * `topic` by its id, or the Bot Chat with neither.
 */
type InChat = { session?: string; topic?: string };

export type NoteFact =
  /**
   * The Bot finished a reply in a conversation with a person; `text` is the reply's Markdown.
   * `routineId` names the routine whose result, delivered to the Bot Chat, started the turn.
   * `rowId` is the stored row the note opens the chat at: the reply's last message, else the
   * message it answered.
   */
  | (InChat & {
      kind: "reply";
      botId: string;
      botName: string;
      text: string;
      routineId?: string;
      rowId?: number;
    })
  /** A reply ended by itself without an answer; one a person stopped is never told. */
  | (InChat & {
      kind: "replyFailed";
      botId: string;
      botName: string;
      reason: string;
      rowId?: number;
    })
  /** The Bot waits on the person in their conversation. */
  | (InChat & { kind: "ask"; botId: string; botName: string; ask: Ask })
  /**
   * A reply that takes long, as it stands. It is no news, so only a phone that keeps one quiet line
   * for it gets it. `done` and `total` count the steps of the Bot's plan, both 0 without one.
   * `forUser` is the person whose message it answers, when that is known.
   */
  | (InChat & {
      kind: "working";
      botId: string;
      botName: string;
      forUser?: string;
      done: number;
      total: number;
      step: string | null;
      waiting: boolean;
    })
  /** The Bot wrote in a group. `room` is what decides who takes part in it. */
  | {
      kind: "groupReply";
      botId: string;
      botName: string;
      group: string;
      room: { id: string; botIds: string[]; createdAt: number };
      text: string;
    }
  /** The Bot waits in a group for the OK of anyone who takes part in it. */
  | {
      kind: "groupAsk";
      botId: string;
      botName: string;
      group: string;
      room: { id: string; botIds: string[]; createdAt: number };
      ask: Ask;
    }
  /** `who` named the person in the message `at` of a group, for whoever takes part in it. */
  | {
      kind: "named";
      botId: "";
      botName: "";
      forUser: string;
      who: string;
      group: string;
      room: { id: string; botIds: string[]; createdAt: number };
      at: string;
      text: string;
    }
  /** The person asked for one note, to see that notes reach their device. */
  | { kind: "test"; botId: ""; botName: "" }
  /** A routine whose results stay on the server found something. */
  | {
      kind: "routine";
      botId: string;
      botName: string;
      routineId: string;
      routine: string;
      text: string;
      /** The run used up its steps, so `text` is how far it came. */
      cut?: true;
    }
  /**
   * A Bot's escalation waits for a person's decision. `actions` are the answer buttons a note
   * offers: the recommendation and one other option, by option id.
   */
  | (About & {
      kind: "decision";
      botId: string;
      botName: string;
      decisionId: string;
      title: string;
      recommendation: string | null;
      actions: { id: string; label: string }[];
      /** Only the installation's owner answers it, so only the owner is told. */
      forOwner?: true;
      /** The one reminder before its deadline, with the option silence takes, or null for none. */
      reminder?: { silence: string | null };
    })
  /** The Bot asks a person to approve, change or skip each option of a review titled `title`. */
  | (About & {
      kind: "review";
      botId: string;
      botName: string;
      decisionId: string;
      title: string;
    })
  /**
   * A working rule somebody else changed, which applies already and which this person keeps or
   * undoes. `botId` is empty: it is about the rule, whichever Bot wrote it down.
   */
  | {
      kind: "rule";
      botId: "";
      botName: "";
      decisionId: string;
      title: string;
      /** Who asked for it, or the Bot that proposes it. */
      person: string | null;
      scope: RuleScope;
      /** `proposed` holds for nobody until this person accepts it. */
      change: "added" | "changed" | "removed" | "proposed";
      /** Whoever answers for it; an owner with `forOwner`. */
      forUser?: string;
      forOwner?: true;
    }
  /** Rules that wait for the person since days, changed or proposed. */
  | {
      kind: "rulesWaiting";
      botId: "";
      botName: "";
      count: number;
      forUser?: string;
      forOwner?: true;
    }
  /** What became of a rule the person changed; `note` is what the answer said. */
  | {
      kind: "ruleSettled";
      botId: "";
      botName: "";
      forUser: string;
      title: string;
      outcome: "keep" | "undo" | "edit";
      note: string | null;
    }
  /**
   * A Bot was deleted: what of its work went to `to`, or that `lead` was given the rest to hand on.
   */
  | {
      kind: "botLeft";
      botId: "";
      botName: "";
      name: string;
      to: string | null;
      lead: string | null;
      routines: number;
      cards: number;
    }
  /** The time of a message the person asked to be reminded of; `chat` is its conversation's name. */
  | {
      kind: "reminder";
      botId: "";
      botName: "";
      forUser: string;
      id: string;
      chat: string;
      rowId: number | null;
      text: string;
    }
  /**
   * What `who` asks of the person and several colleagues, new or still open a day before its time,
   * or, `closed`, the person's own request: everybody settled it, or its time came.
   */
  | ({
      kind: "colleagues";
      botId: "";
      botName: "";
      forUser: string;
      id: string;
      title: string;
    } & (
      | { event: "asked" | "remind"; who: string }
      | { event: "closed"; people: number; answered: number }
    ))
  /** A message the person wrote for later could not go. */
  | {
      kind: "unsent";
      botId: "";
      botName: "";
      forUser: string;
      id: string;
      problem: LaterProblem;
      text: string;
    }
  /** A card the Bot raised shows on the Hub: just raised, or back after being postponed. */
  | (About & {
      kind: "card";
      botId: string;
      botName: string;
      cardId: string;
      card: "brief" | "follow_up" | "deadline";
      title: string;
    })
  /** A card's run got no further for `minutes`, and no Bot stands above to look; told once for each. */
  | {
      kind: "cardQuiet";
      botId: string;
      botName: string;
      forUser: string;
      cardId: string;
      title: string;
      minutes: number;
    }
  /** The Bot asks a person to take its computer over for `step`, until it is handed back. */
  | (About & {
      kind: "takeover";
      botId: string;
      botName: string;
      decisionId: string;
      step: string;
    })
  /**
   * A monthly budget reached its warning share, or its limit and stopped its Bots. `botId` and
   * `botName` are empty for the company's budget and a team's; `team` (the member's key) and
   * `teamName` are empty except for a team's. Amounts are US cents. With `plan`, a subscription is
   * down to the share the policy keeps back and stopped the Bots on it: the rest is empty then.
   */
  | {
      kind: "budget";
      botId: string;
      botName: string;
      team: string;
      teamName: string;
      event: "warned" | "stopped" | "waits";
      spentCents: number;
      limitCents: number;
      /** With `waits`: a limit on work was reached, and unattended work waits for it. */
      limit?: { of: "starts" | "day" | "week"; used: number; allowed: number };
      plan: { name: string; left: number } | null;
    }
  /**
   * The Bot called the person `forUser` and nobody took the call, or, with `rang` false, a setting
   * or a limit held it back. `ifWaits` is what a Bot that called on its own says waiting costs.
   */
  | {
      kind: "call";
      botId: string;
      botName: string;
      forUser: string;
      topic?: string;
      text: string;
      ifWaits: string | null;
      /** The Bot said that the person asked for it. */
      asked: boolean;
      rang: boolean;
    }
  /** A routine started failing; told once per run of failures. */
  | {
      kind: "routineFailed";
      botId: string;
      botName: string;
      routineId: string;
      routine: string;
      reason: string;
      /** Set once it is paused: how often it failed for the same cause. */
      paused?: number;
      /** Set for a run that had nothing to say but could not read this source; empty: the web. */
      unchecked?: string;
    }
  /**
   * An AI account, a connection or an everyday app has to be put right by a person; told for the
   * person who connected it, else for the owners. `waits`: the names of the routines that cannot run
   * until then.
   */
  | {
      kind: "repair";
      botId: string;
      botName: "";
      forUser?: string;
      forOwner?: true;
      repairId: string;
      about: Repair["kind"];
      /** The app by its name in Hermes's catalog, for `app`. */
      app?: string;
      cause: Repair["cause"];
      /** What a person calls the account or the app, or the connection as Hermes names it. */
      name: string;
      /** A backup model does the work meanwhile. */
      covered: boolean;
      waits: string[];
    }
  /**
   * The person `who` asks the owners to let a stopped Bot work again; told for the first who asks.
   * `botId` and `botName` are empty while the whole workspace is paused.
   */
  | { kind: "plea"; botId: string; botName: string; who: string; forOwner: true };

/** What a person hears at the `needs` level: what only a person can give, and the risks. */
const NEEDS: ReadonlySet<NoteFact["kind"]> = new Set([
  "ask",
  "groupAsk",
  "replyFailed",
  "decision",
  "takeover",
  "review",
  "rule",
  "rulesWaiting",
  "budget",
  "routineFailed",
  "cardQuiet",
  "colleagues",
  "repair",
  "plea",
  "call",
]);

/** Whether a Bot set to `level` tells the person a note of `kind`. */
export function levelHears(level: BotNotifyLevel, kind: NoteFact["kind"]): boolean {
  return level === "all" || (level === "needs" && NEEDS.has(kind));
}

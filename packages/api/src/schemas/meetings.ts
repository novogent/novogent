import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { cardIdSchema } from "./cards.ts";

/** How long the words of a call are kept for the person who asked. */
export const MEETING_WORDS_DAYS = 30;
/** Not let in within this time, the Bot leaves. */
export const MEETING_LOBBY_MINUTES = 10;
/** The longest a Bot stays in one call. */
export const MEETING_HOURS = 4;

/** A call's own address as Google Meet writes it, with or without what follows it. */
const LINK = /^(?:https?:\/\/)?meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})(?:[/?#].*)?$/i;
/** The plain address in what somebody pasted, or null when it is no Google Meet call. */
export function meetLink(pasted: string): string | null {
  const code = LINK.exec(pasted.trim())?.[1];
  return code ? `https://meet.google.com/${code.toLowerCase()}` : null;
}

/** The languages whose captions a person can ask for, with Meet's own English name of each. */
export const CALL_LANGUAGES = {
  en: "English",
  tr: "Turkish",
  ar: "Arabic",
  nl: "Dutch",
  fr: "French",
  de: "German",
  it: "Italian",
  ja: "Japanese",
  ko: "Korean",
  pl: "Polish",
  pt: "Portuguese",
  ro: "Romanian",
  ru: "Russian",
  es: "Spanish",
  uk: "Ukrainian",
} as const;
export type CallLanguage = keyof typeof CALL_LANGUAGES;
export const callLanguageSchema = z.enum(
  Object.keys(CALL_LANGUAGES) as [CallLanguage, ...CallLanguage[]],
);

/** The language of the call to offer first to a person who reads in `language`. */
export const callLanguageFor = (language: string): CallLanguage =>
  callLanguageSchema.safeParse(language.split("-")[0]).data ?? "en";

export const meetingIdSchema = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/) });

/**
 * Why a call ended. `nobody`: not let in within ten minutes; `refused`: Google Meet or the host
 * turned the Bot away; `notice`: the notice could not be sent, so no note was taken; `over`:
 * everybody left; `long`: the longest stay passed; `unfit`: this version of the meeting plugin
 * cannot be held to the notice.
 */
export const meetingEndSchema = z.enum([
  "nobody",
  "refused",
  "notice",
  "over",
  "left",
  "removed",
  "long",
  "unfit",
  "failed",
]);
export type MeetingEnd = z.infer<typeof meetingEndSchema>;

/**
 * Why no notes were written. `held`: the company or the Bot is paused or over its budget; `signedOut`:
 * the Bot's model service has no sign-in for this; `interrupted`: its computer did not answer.
 */
export const notesTroubleSchema = z.enum(["held", "signedOut", "model", "interrupted"]);
export type NotesTrouble = z.infer<typeof notesTroubleSchema>;

/** One of the person's own calls, as a list and its card show it. */
export const meetingSchema = z.object({
  id: z.string(),
  botId: z.string(),
  /** Empty until the calendar or the notes give one. */
  title: z.string(),
  /** `joined`: in the call, and it writes the notice before anything else. */
  state: z.enum(["starting", "waiting", "joined", "noting", "ended"]),
  reason: meetingEndSchema.nullable(),
  startedAt: z.number(),
  noticeAt: z.number().nullable(),
  endedAt: z.number().nullable(),
  /** `off`: Google's captions did not come on; `language`: they stay in another language. */
  captions: z.enum(["off", "language"]).nullable(),
  notes: z.enum(["none", "writing", "done", "failed"]),
  trouble: notesTroubleSchema.nullable(),
});

export type Meeting = z.infer<typeof meetingSchema>;

export const meetingTaskSchema = z.object({
  text: z.string(),
  who: z.string(),
  when: z.string(),
  /** Whether a person of the workspace has that name; null when nobody was named. */
  here: z.boolean().nullable(),
  cardId: cardIdSchema.nullable(),
});
export type MeetingTask = z.infer<typeof meetingTaskSchema>;

export const meetingNotesSchema = meetingSchema.extend({
  summary: z.string(),
  decisions: z.array(z.string()),
  tasks: z.array(meetingTaskSchema),
  /** Null once they were deleted, or when none came. */
  words: z
    .object({
      lines: z.array(z.object({ who: z.string(), said: z.string(), at: z.number() })),
      forgetAt: z.number(),
    })
    .nullable(),
});
export type MeetingNotes = z.infer<typeof meetingNotesSchema>;

export const meetingBotSchema = z.object({ botId: botIdSchema });

export const meetingsPageSchema = z.object({
  /**
   * `missing`: an owner's press brings what a call needs; `unfit`: this computer or the installed
   * version cannot take notes; `away`: the Bot's computer did not answer.
   */
  ready: z.enum(["ready", "missing", "settingUp", "failed", "unfit", "away"]),
  /** The caller may set it up. */
  setsUp: z.boolean(),
  /** The caller may send this Bot to a call. */
  starts: z.boolean(),
  /** The person's calls with this Bot, the newest first. */
  meetings: z.array(meetingSchema),
});
export type MeetingsPage = z.infer<typeof meetingsPageSchema>;

export const upcomingMeetingsSchema = z.object({
  /** The person has a calendar of their own on this Bot's computer. */
  connected: z.boolean(),
  meetings: z.array(z.object({ title: z.string(), link: z.string(), startsAt: z.number() })),
});
export type UpcomingMeeting = z.infer<typeof upcomingMeetingsSchema>["meetings"][number];

export const startMeetingSchema = meetingBotSchema.extend({
  link: z.string().trim().max(500),
  /** The name of the event in the calendar. */
  title: z.string().trim().max(100).default(""),
  language: callLanguageSchema,
});
/**
 * `link`: no Google Meet call; `busy`: a Bot is in a call for somebody here already; `held`: the
 * company or the Bot is paused or over its budget; `notReady`: the set-up is missing.
 */
export const startedMeetingSchema = z.object({
  id: z.string().nullable(),
  refused: z.enum(["link", "busy", "held", "notReady"]).nullable(),
});
export type MeetingRefusal = NonNullable<z.infer<typeof startedMeetingSchema>["refused"]>;

export const addMeetingTasksSchema = meetingIdSchema.extend({
  /** The places of the tasks in the notes. */
  tasks: z.array(z.number().int().min(0).max(100)).min(1).max(100),
});

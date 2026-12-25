import { botAvatarSchema, BOT_NAME_MAX, botIdSchema } from "@novogent/api/schemas/bots";
import { budgetScopeSchema } from "@novogent/api/schemas/budget";
import { GROUP_ID_PATTERN } from "@novogent/api/schemas/group-id";
import { topicIdSchema } from "@novogent/api/schemas/topics";
import type { Notification } from "electron";
import { z } from "zod";

import { botChatPath } from "./deep-link.ts";

/**
 * Text from the page goes into native menus and notifications: one line, no control characters,
 * cut to `max`. A last message can be long, so length is cut, not refused, up to a sane bound.
 */
const line = (max: number) =>
  z
    .string()
    .max(20_000)
    .transform((text) => {
      const flat = text
        .replace(/\p{Cc}/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
      return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
    });

const botSchema = z.object({ id: botIdSchema, name: line(BOT_NAME_MAX).pipe(z.string().min(1)) });
const itemSchema = botSchema.extend({
  line: line(120),
  topic: topicIdSchema.nullish(),
  // Its face in the menu bar's panel. A server of another version may know looks this app does
  // not; its Bot still counts and wears the drawing its id picks.
  hue: z.number().int().min(0).max(359).nullish().catch(null),
  avatar: botAvatarSchema.nullish().catch(null),
  image: z
    .string()
    .max(300)
    .regex(/^\/bot-images\/[\w~%-]+\?v=[\w.-]+$/)
    .nullish()
    .catch(null),
});

/**
 * What waits for the person, as the company's Novogent reports it from its roster: Bots that wait
 * on an answer, Bots with a reply the person has not read, and the Bot quick chat opens: the
 * company's main Bot.
 */
export const attentionSchema = z.object({
  waiting: z.array(itemSchema).max(1000),
  unread: z.array(itemSchema).max(1000),
  quickChat: botSchema.nullable(),
});
export type Attention = z.infer<typeof attentionSchema>;
export type AttentionItem = Attention["waiting"][number];

export const EMPTY_ATTENTION: Attention = { waiting: [], unread: [], quickChat: null };

/**
 * A note the page asks the shell to show while its window is not in front. The page applies the
 * person's notification choices; `silent` is quiet hours, when a note still shows, without sound.
 */
const noteBase = {
  title: line(BOT_NAME_MAX).pipe(z.string().min(1)),
  body: line(240),
  silent: z.boolean().optional(),
  eventId: z.string().min(1).max(512).optional(),
};

export const noteSchema = z.union([
  z.strictObject({
    ...noteBase,
    botId: botIdSchema,
    topic: topicIdSchema.nullish(),
    /**
     * A decision waiting for the person: its id and up to two answer buttons (the recommendation
     * and one other option), which answer it without opening the window.
     */
    decision: z
      .object({
        id: z.string().regex(/^[\w-]{1,64}$/),
        actions: z
          .array(
            z.object({
              id: z.string().regex(/^[\w-]{1,16}$/),
              label: line(40).pipe(z.string().min(1)),
            }),
          )
          .max(2),
      })
      .optional(),
    /** The button of a call's note that says the person had not asked for it. */
    notAsked: line(40).pipe(z.string().min(1)).optional(),
  }),
  /** A budget told people or stopped Bots: a Bot's (`botId`), a team's (`team`) or the company's. */
  z.strictObject({ ...noteBase, budget: budgetScopeSchema }),
  /** A message of a group the person asked to be reminded of. */
  z.strictObject({ ...noteBase, groupId: z.string().regex(GROUP_ID_PATTERN) }),
  /** What a colleague asks (null, in For you) or the person's own request, by its id. */
  z.strictObject({
    ...noteBase,
    colleagues: z
      .string()
      .regex(/^[\w-]{1,64}$/)
      .nullable(),
  }),
]);
export type Note = z.infer<typeof noteSchema>;

/** A Bot's ringing call as the page or the follower tells it; null once it stopped. */
export const ringSchema = z
  .strictObject({
    id: z.uuid(),
    botId: botIdSchema,
    topic: topicIdSchema.nullable(),
    title: noteBase.title,
    body: noteBase.body,
    answer: line(40).pipe(z.string().min(1)),
    decline: line(40).pipe(z.string().min(1)),
    silent: z.boolean(),
  })
  .nullable();
export type Ring = NonNullable<z.infer<typeof ringSchema>>;

/** The conversation a call is about; with `answer`, the page answers the call as it opens. */
export const ringPath = (ring: Ring, answer: boolean): string =>
  `${botChatPath(ring.botId, ring.topic)}${answer ? `#call=${ring.id}` : ""}`;

/** What a page says about closing while its window is hidden (`setRest` in the web app). */
export const restSchema = z.object({
  seen: z.record(z.string().max(200), z.number()).nullable(),
  busy: z.boolean(),
});
export type Rest = z.infer<typeof restSchema>;

/** The page is constructed from validated fields, never a renderer-supplied URL. */
export function notePath(note: Note): string {
  if ("budget" in note) return "/company/budget";
  if ("colleagues" in note)
    return note.colleagues === null ? "/waiting" : `/colleagues?open=${note.colleagues}`;
  if ("groupId" in note) return `/groups/${encodeURIComponent(note.groupId)}`;
  if (note.decision) return `/company/decisions/${encodeURIComponent(note.decision.id)}`;
  return botChatPath(note.botId, note.topic);
}

/** One window's notices. Replacement and sign-out invalidate old operating-system callbacks. */
export class CompanyNotes {
  private readonly active = new Map<string, Pick<Notification, "close">>();
  private readonly recent = new Set<string>();

  register(note: Note, shown: Pick<Notification, "close">) {
    const key =
      "budget" in note
        ? `budget:${note.budget.team ? `team:${note.budget.team}` : (note.budget.botId ?? "company")}`
        : notePath(note);
    if (note.eventId) {
      const event = JSON.stringify([key, note.eventId]);
      if (this.recent.has(event)) return null;
      this.recent.add(event);
      // Remember only bounded event identities across wake and roster replay, never preview text.
      if (this.recent.size > 512) this.recent.delete(this.recent.values().next().value!);
    }
    const previous = this.active.get(key);
    this.active.set(key, shown);
    previous?.close();
    return () => this.active.get(key) === shown && this.active.delete(key);
  }

  clear(): void {
    const shown = [...this.active.values()];
    this.active.clear();
    this.recent.clear();
    for (const note of shown) note.close();
  }
}

/** The Bots in need, waiting ones first, each once. */
export function attentionItems(attention: Attention): AttentionItem[] {
  const seen = new Set<string>();
  const items: AttentionItem[] = [];
  for (const item of [...attention.waiting, ...attention.unread]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
  }
  return items;
}

/** The number on the tray icon and the Dock or taskbar badge: Bots that need the person. */
export function attentionCount(attention: Attention): number {
  return attentionItems(attention).length;
}

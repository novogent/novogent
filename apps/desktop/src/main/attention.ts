import { BOT_NAME_MAX, botIdSchema } from "@novogent/api/schemas/bots";
import { budgetScopeSchema } from "@novogent/api/schemas/budget";
import { z } from "zod";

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
const itemSchema = botSchema.extend({ line: line(120) });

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
};

export const noteSchema = z.union([
  z.object({
    ...noteBase,
    botId: botIdSchema,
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
  }),
  /** A budget told people or stopped Bots: a Bot's (`botId`), a team's (`team`) or the company's. */
  z.object({ ...noteBase, budget: budgetScopeSchema }),
]);
export type Note = z.infer<typeof noteSchema>;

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

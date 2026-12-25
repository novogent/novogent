import {
  deliverables,
  type BotConnection,
  type HermesInstall,
  type TranscriptRow,
} from "@novogent/hermes";
import { posix, win32 } from "node:path";
import { z } from "zod";

import { rowText, toHistoryItems } from "../live/mapping";
import type { HistoryItem } from "../schemas/chat";
import { ASKED_TEXT_MAX, askedMessageSchema, chatFindsSchema } from "../schemas/chat-finds";

// What a person looks for in a long chat, read from its stored rows on the Bot's own machine, so a
// chat of thousands of messages answers in short lists and never travels whole.

const PAGE_ROWS = 500;
/** A list is long enough for one answer. */
const ENOUGH = 40;
/** Rows one request reads at most; the cursor goes on from there. */
const MAX_PAGES = 12;
const MAX_HEADINGS = 30;

type Message = Extract<HistoryItem, { kind: "message" }>;

/** Everything a page of rows shows, newest first, each with its own row. */
function newestFirst(rows: readonly TranscriptRow[]): { item: HistoryItem; row: TranscriptRow }[] {
  return rows
    .flatMap((row, index) => toHistoryItems(row, index).map((item) => ({ item, row })))
    .reverse();
}

/** Words a person wrote or said themselves; every other `via` is a routine's, the board's or the server's. */
const byPerson = (item: Message) =>
  item.role === "user" && (item.via === undefined || item.via === "voice");

/** Takes fenced code out of a message, whose lines are neither headings nor links to follow. */
const withoutCode = (text: string) =>
  text.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^\1[^\n]*$|$(?![\s\S]))/gm, "");

/** The headings of a reply, as written after their marks. */
export function headingsOf(text: string): string[] {
  return [...withoutCode(text).matchAll(/^ {0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm)].flatMap(
    ([, words]) => (words ? [words.slice(0, 200)] : []),
  );
}

const NAMED =
  /\[([^\]\n]{1,300})\]\((https?:\/\/(?:[^\s()<>]|\([^\s()<>]*\))+)(?:\s+"[^"\n]*")?\)/g;
const BARE = /https?:\/\/(?:[^\s()<>"'`\]]|\([^\s()<>"'`]*\))+/g;

/** The web addresses a message names, once each, with the words of the link where it has them. */
export function linksOf(text: string): { url: string; title?: string }[] {
  const found = new Map<string, string | undefined>();
  const rest = withoutCode(text).replace(NAMED, (_all, title: string, url: string) => {
    const words = title.replace(/[*_`]/g, "").trim();
    found.set(url, found.get(url) ?? (words && words !== url ? words : undefined));
    return " ";
  });
  for (const [raw] of rest.matchAll(BARE)) {
    const url = raw.replace(/[.,;:!?*_]+$/, "");
    if (!found.has(url)) found.set(url, undefined);
  }
  return [...found].map(([url, title]) => ({ url, ...(title ? { title } : {}) }));
}

const extracted = z.object({
  results: z.array(
    z.object({ url: z.string(), title: z.string().nullish(), error: z.string().nullish() }),
  ),
});

/**
 * The web pages a finished step read, as its own result says page by page. The Bot's browser is
 * driven by code whose result names no page, so what it opened is not among them.
 */
export function pagesOf(tool: string, result: string): { url: string; title?: string }[] {
  if (tool !== "web_extract") return [];
  let read: z.infer<typeof extracted> | undefined;
  try {
    read = extracted.safeParse(JSON.parse(result)).data;
  } catch {
    return [];
  }
  return (read?.results ?? []).flatMap(({ url, title, error }) =>
    !error && /^https?:\/\//.test(url) ? [{ url, ...(title ? { title } : {}) }] : [],
  );
}

/** A person as their messages name them. */
export const askerSchema = z.strictObject({ id: z.string().max(210), name: z.string().max(200) });

export const askedResult = z.strictObject({
  messages: z.array(askedMessageSchema),
  cursor: z.string().nullable(),
});

/** Whether `asker` wrote it: by its account when the row has one, else by its name; unsigned counts. */
const wrote = ({ author }: Message, asker: z.infer<typeof askerSchema> | null) =>
  !asker ||
  !author ||
  (author.id !== undefined ? author.id === asker.id : author.name === asker.name);

/**
 * The messages people wrote in a chat, newest first: those of `asker`, or everyone's when null, from
 * before `until` (ms).
 */
export async function askedIn(
  bot: Pick<BotConnection, "history">,
  {
    topic,
    cursor: from,
    asker,
    until,
  }: {
    topic: string | null;
    cursor?: string | undefined;
    asker: z.infer<typeof askerSchema> | null;
    until: number | null;
  },
): Promise<z.infer<typeof askedResult>> {
  const messages: z.infer<typeof askedMessageSchema>[] = [];
  let cursor = from ?? null;
  let headings: { rowId: number; text: string }[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { rows, nextCursor } = await bot.history({
      limit: PAGE_ROWS,
      topic,
      ...(cursor ? { cursor } : {}),
    });
    for (const { item } of newestFirst(rows)) {
      if (item.kind !== "message") continue;
      const { rowId } = item;
      if (item.role === "assistant") {
        if (rowId !== null && item.via === undefined)
          headings = [...headingsOf(item.text).map((text) => ({ rowId, text })), ...headings];
        continue;
      }
      const under = headings;
      headings = [];
      if (rowId === null || !byPerson(item) || !wrote(item, asker)) continue;
      if (until !== null && (item.at === null || item.at * 1000 >= until)) continue;
      const file = item.attachments?.[0]?.name;
      if (!item.text.trim() && !file) continue;
      messages.push({
        rowId,
        text: item.text.trim().slice(0, ASKED_TEXT_MAX),
        at: item.at,
        ...(item.author ? { author: item.author.name } : {}),
        ...(file ? { file } : {}),
        headings: under.slice(0, MAX_HEADINGS),
      });
    }
    cursor = nextCursor;
    if (!cursor || messages.length >= ENOUGH) break;
  }
  return { messages, cursor };
}

const made = chatFindsSchema.shape.made.element;

/**
 * `files` are the stored messages that hold files, without their words, and the steps that worked on
 * one later, which the server signs the addresses by as it does a page of the chat.
 */
export const findsResult = z.strictObject({
  gone: z.array(made.pick({ rowId: true, at: true, name: true })),
  files: z.array(
    z.discriminatedUnion("kind", [
      z.strictObject({
        kind: z.literal("message"),
        id: z.string(),
        rowId: z.number(),
        role: z.enum(["user", "assistant"]),
        text: z.literal(""),
        at: z.number().nullable(),
        attachments: chatFindsSchema.shape.sent.element.shape.file.array().optional(),
        files: made.shape.file.unwrap().array().optional(),
      }),
      z.strictObject({
        kind: z.literal("step"),
        id: z.string(),
        tool: z.string(),
        at: z.number().nullable(),
        ok: z.boolean(),
        args: z.record(z.string(), z.string()),
      }),
    ]),
  ),
  links: chatFindsSchema.shape.links,
  pages: chatFindsSchema.shape.pages,
  cursor: z.string().nullable(),
});
export type FindsResult = z.infer<typeof findsResult>;

const nameOf = (path: string) => posix.basename(win32.basename(path));

/** The files, links and pages of a chat, newest first. */
export async function findsIn(
  bot: BotConnection,
  install: HermesInstall,
  { topic, cursor: from }: { topic: string | null; cursor?: string | undefined },
): Promise<FindsResult> {
  const found: FindsResult = { gone: [], files: [], links: [], pages: [], cursor: from ?? null };
  const steps: { id: string; tool: string; at: number | null; ok: boolean; words: string }[] = [];
  /** The reply a step belongs to, which the chat can show; the steps read before it wait for one. */
  let reply: number | null = null;
  let waiting: { url: string; title?: string; at: number | null }[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { rows, nextCursor } = await bot.history({
      limit: PAGE_ROWS,
      topic,
      ...(found.cursor ? { cursor: found.cursor } : {}),
    });
    for (const { item, row } of newestFirst(rows)) {
      if (item.kind === "step") {
        const { id, tool, at, ok } = item;
        if (item.args || item.changes)
          steps.push({ id, tool, at, ok, words: JSON.stringify([item.args, item.changes]) });
        if (!ok) continue;
        const opens = pagesOf(tool, rowText(row)).map((each) => ({ ...each, at }));
        if (reply === null) waiting.push(...opens);
        else for (const each of opens) found.pages.push({ ...each, rowId: reply });
        continue;
      }
      if (item.kind !== "message" || item.rowId === null) continue;
      const { rowId, role, at, id } = item;
      const mine = byPerson(item);
      found.pages.push(...waiting.map((each) => ({ ...each, rowId })));
      waiting = [];
      reply = role === "assistant" && item.text ? rowId : role === "user" ? null : reply;
      const kept = { kind: "message" as const, id, rowId, role, text: "" as const, at };
      if (role === "user") {
        if (!mine) continue;
        if (item.attachments?.length) found.files.push({ ...kept, attachments: item.attachments });
        for (const link of linksOf(item.text))
          found.links.push({ ...link, rowId, at, by: "person" });
        continue;
      }
      const { files, unserved, text } = await deliverables.findDeliverables(
        install,
        bot,
        item.text,
      );
      if (files.length) found.files.push({ ...kept, files });
      for (const path of unserved) found.gone.push({ rowId, at, name: nameOf(path) });
      for (const link of linksOf(text)) found.links.push({ ...link, rowId, at, by: "bot" });
    }
    found.cursor = nextCursor;
    const count = found.files.length + found.links.length + found.pages.length;
    if (!nextCursor || count >= ENOUGH) break;
  }
  const names = found.files.flatMap((item) =>
    item.kind === "message"
      ? [...(item.files ?? []), ...(item.attachments ?? [])].map(({ path }) => nameOf(path))
      : [],
  );
  for (const { words, ...step } of steps) {
    const about = names.filter((name) => words.includes(JSON.stringify(name).slice(1, -1)));
    if (about.length)
      found.files.push({ kind: "step", ...step, args: { about: about.join("\n") } });
  }
  return found;
}

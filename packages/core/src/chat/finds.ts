import type { AskedMessage, ChatFinds } from "@novogent/api/schemas/chat-finds";
import { fileRefKey } from "@novogent/api/schemas/file-ref";

import { dayKey } from "../reader-clock.ts";
import { safeHref } from "./markdown.ts";
import type { TimelineEntry } from "./timeline.ts";

/** A web address of a chat: how many messages name it and the newest one that does. */
export interface FoundLink {
  /** The address as it opens. */
  href: string;
  /** Its page's or the link's own words, else the address without its protocol. */
  title: string;
  host: string;
  count: number;
  rowId: number;
  at: number | null;
}

/** The addresses of a chat once each, the one named last first. */
export function foundLinks(
  links: readonly { url: string; title?: string | undefined; rowId: number; at: number | null }[],
): FoundLink[] {
  const found = new Map<string, FoundLink>();
  const named = new Set<string>();
  for (const { url, title, rowId, at } of links) {
    const href = safeHref(url);
    if (!href) continue;
    const known = found.get(href);
    const names = Boolean(title) && !named.has(href);
    if (names) named.add(href);
    if (known) {
      if (known.rowId !== rowId) known.count += 1;
      if (names && title) known.title = title;
      if (rowId > known.rowId) Object.assign(known, { rowId, at });
      continue;
    }
    const { host, pathname } = new URL(href);
    const plain = `${host}${pathname === "/" ? "" : pathname}`;
    found.set(href, {
      href,
      title: title || plain,
      host: host.replace(/^www\./, ""),
      count: 1,
      rowId,
      at,
    });
  }
  return [...found.values()].sort((a, b) => b.rowId - a.rowId);
}

/** Each thing once, at the newest message that holds it. */
function newest<T extends { rowId: number }>(items: readonly T[], keyOf: (item: T) => string): T[] {
  const kept = new Map<string, T>();
  for (const item of [...items].sort((a, b) => b.rowId - a.rowId)) {
    const key = keyOf(item);
    if (!kept.has(key)) kept.set(key, item);
  }
  return [...kept.values()];
}

/** The pages of a chat's files, links and web pages as its lists show them. */
export function mergeFinds(pages: readonly ChatFinds[]) {
  return {
    made: newest(
      pages.flatMap(({ made }) => made),
      ({ file, name }) => (file ? fileRefKey(file.path) : `gone:${name}`),
    ),
    sent: newest(
      pages.flatMap(({ sent }) => sent),
      ({ file }) => fileRefKey(file.path),
    ),
    links: foundLinks(pages.flatMap(({ links }) => links)),
    pages: foundLinks(pages.flatMap((page) => page.pages)),
  };
}

/** A person's messages under the reader's days, in the order they came: newest first. */
export function askedDays(
  messages: readonly AskedMessage[],
): { key: string; at: number | null; messages: AskedMessage[] }[] {
  const days: { key: string; at: number | null; messages: AskedMessage[] }[] = [];
  for (const message of messages) {
    const at = message.at === null ? null : message.at * 1000;
    const key = at === null ? "" : dayKey(at);
    const last = days.at(-1);
    if (last?.key === key) last.messages.push(message);
    else days.push({ key, at, messages: [message] });
  }
  return days;
}

/**
 * The stored row of the message a reply answers: the nearest one above it. Null when something else
 * stands between, such as a routine's result, which no question of a person led to.
 */
export function questionBefore(entries: readonly TimelineEntry[], entryId: string): number | null {
  const at = entries.findIndex((entry) => entry.id === entryId);
  for (let index = at - 1; index >= 0; index--) {
    const entry = entries[index];
    if (entry?.kind === "user") return entry.rowId;
    if (entry?.kind === "routine" || entry?.kind === "teammate" || entry?.kind === "wake")
      return null;
  }
  return null;
}

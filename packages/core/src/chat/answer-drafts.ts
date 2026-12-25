import { keptAnswersSchema, type AnswerFile, type KeptAnswer } from "@novogent/api/schemas/drafts";

import type { DraftStorage } from "./drafts.ts";

export type { AnswerFile, KeptAnswer };

/** No conversation's key holds a `#`, so no draft of a chat lands here. */
const KEY = "novogent:draft:#answers";
const KEPT_MS = 30 * 86_400_000;
const KEPT_MOST = 30;

export interface AnswerDrafts {
  /** Every answer kept here, newest first; the same list until one changes. */
  list(): readonly KeptAnswer[];
  /** Keeps the answer in place of the one it was; one without words or files is let go. */
  write(answer: KeptAnswer): void;
  drop(key: string): void;
  /** Leaves an answer on its way out of `list` until the returned call. */
  hold(key: string): () => void;
  subscribe(listener: () => void): () => void;
}

/**
 * Answers a person began to a Bot's question or a blocked task, kept on this device until they are
 * sent, so leaving the page costs nothing and a question that closed meanwhile does not take the
 * words with it. Each is kept under the very question it answers, never under another. Storage that
 * refuses keeps them for this visit only.
 */
export function answerDrafts(
  storage: DraftStorage | null,
  now: () => number = Date.now,
): AnswerDrafts {
  const listeners = new Set<() => void>();
  const sending = new Set<string>();
  let memory: string | null = null;
  let refused = storage === null;
  let last: { raw: string | null; all: readonly KeptAnswer[] } = { raw: null, all: [] };
  let shown: readonly KeptAnswer[] = [];

  const read = (): readonly KeptAnswer[] => {
    let raw = memory;
    if (!refused)
      try {
        raw = storage?.getItem(KEY) ?? null;
      } catch {
        refused = true;
      }
    if (raw === last.raw) return last.all;
    let all: readonly KeptAnswer[] = [];
    try {
      all = keptAnswersSchema.safeParse(JSON.parse(raw ?? "[]")).data ?? [];
    } catch {
      // What is not a list of answers holds none.
    }
    last = { raw, all };
    shown = all.filter(({ key }) => !sending.has(key));
    return all;
  };
  const told = () => {
    shown = read().filter(({ key }) => !sending.has(key));
    for (const listener of listeners) listener();
  };
  const save = (answers: readonly KeptAnswer[]) => {
    const kept = answers.filter(({ at }) => at > now() - KEPT_MS).slice(0, KEPT_MOST);
    memory = kept.length ? JSON.stringify(kept) : null;
    if (!refused)
      try {
        if (memory === null) storage?.removeItem(KEY);
        else storage?.setItem(KEY, memory);
      } catch {
        refused = true;
      }
    told();
  };

  return {
    list() {
      read();
      return shown;
    },
    write(answer) {
      const rest = read().filter(({ key }) => key !== answer.key);
      save(answer.text.trim() ? [answer, ...rest] : rest);
    },
    drop(key) {
      const all = read();
      if (all.some((each) => each.key === key)) save(all.filter((each) => each.key !== key));
    },
    hold(key) {
      sending.add(key);
      told();
      return () => {
        if (sending.delete(key)) told();
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

const FILE_LINE = "Attached file in the working folder: ";

/**
 * The words a Bot reads with one line for each file given, naming its path in the working folder
 * so the Bot finds it. Text sent to Bots stays English.
 */
export const withFiles = (words: string, paths: readonly string[]): string =>
  paths.length
    ? [words, paths.map((path) => `${FILE_LINE}${path}`).join("\n")].filter(Boolean).join("\n\n")
    : words;

/** The same words as a person reads them back: each file by its name alone. */
export const readableAnswer = (answer: string): string =>
  answer
    .split("\n")
    .map((line) =>
      line.startsWith(FILE_LINE) ? line.slice(FILE_LINE.length).split("/").at(-1) : line,
    )
    .join("\n");

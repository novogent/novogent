import type { Ask } from "@novogent/api/schemas/chat";
import type { BlockedCard } from "@novogent/api/schemas/hub";
import { useTranslation } from "@novogent/i18n";
import { useMutation } from "@tanstack/react-query";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";

import {
  answerDrafts,
  type AnswerDrafts,
  type AnswerFile,
  type DraftStorage,
  type KeptAnswer,
  type RosterState,
} from "../index.ts";
import { useApi } from "./api.ts";
import { useHubBoard } from "./hub-board.ts";

/** The question an answer is written to: its own key, what it was about and where it was asked. */
export type AnswerPlace = Pick<KeptAnswer, "key" | "title" | "botId" | "topic">;

/** What stands in an answer's fields: the words and the files by field. */
export interface Written {
  words: Record<string, string>;
  files: Record<string, AnswerFile[]>;
}

const NOTHING: Written = { words: {}, files: {} };

/** A task that blocks again asks something new, so when it stopped is part of the question. */
export const cardAnswerKey = (id: string, since: number | null): string =>
  `card:${id}:${since ?? ""}`;
export const askAnswerKey = (botId: string, askId: string): string => `ask:${botId}:${askId}`;

/** Where the answer to a chat's question is kept; none for what is not answered in words. */
export const askPlace = (ask: Ask, botId: string, topic: string | null): AnswerPlace | undefined =>
  ask.kind === "question"
    ? { key: askAnswerKey(botId, ask.id), title: ask.questions[0]?.text ?? "", botId, topic }
    : undefined;

const stores = new WeakMap<DraftStorage, AnswerDrafts>();
const memory = answerDrafts(null);

function useAnswerDrafts(): AnswerDrafts {
  const { storage } = useApi();
  if (!storage) return memory;
  let store = stores.get(storage);
  if (!store) stores.set(storage, (store = answerDrafts(storage)));
  return store;
}

/**
 * The answer being written at `place`, kept on this device until it was taken. `say` puts the
 * fields into the words that are sent. A form belongs to one question, so it is keyed by the place.
 */
export function useAnswerDraft(
  place: AnswerPlace | undefined,
  say: (written: Written) => string,
): {
  written: Written;
  change: (next: (written: Written) => Written) => void;
  /** Sends through `run`, whose false or failure leaves the answer kept. */
  send: (run: () => Promise<boolean>) => Promise<void>;
} {
  const store = useAnswerDrafts();
  const [written, setWritten] = useState<Written>(() => {
    const kept = place && store.list().find((each) => each.key === place.key);
    return kept ? { words: kept.words, files: kept.files } : NOTHING;
  });
  // Read by the writer below, which may run twice before the next render.
  const now = useRef(written);
  const latest = useRef({ place, say });
  latest.current = { place, say };
  const change = useCallback(
    (next: (written: Written) => Written) => {
      now.current = next(now.current);
      setWritten(now.current);
      const { place: at, say: words } = latest.current;
      if (at) store.write({ ...at, ...now.current, text: words(now.current), at: Date.now() });
    },
    [store],
  );
  const send = useCallback(
    async (run: () => Promise<boolean>) => {
      const key = latest.current.place?.key;
      const release = key ? store.hold(key) : undefined;
      try {
        if ((await run()) && key) store.drop(key);
      } finally {
        release?.();
      }
    },
    [store],
  );
  return { written, change, send };
}

/**
 * The answers whose question closed while they were written. `isOpen` says whether the question
 * still stands, and null for one this screen cannot know about.
 */
export function useSettledAnswers(
  isOpen: (answer: KeptAnswer) => boolean | null,
): readonly KeptAnswer[] {
  const store = useAnswerDrafts();
  return useSyncExternalStore(store.subscribe, store.list, store.list).filter(
    (answer) => isOpen(answer) === false,
  );
}

/** The same for the lists of what waits: Bots' questions in their chats and blocked tasks. */
export function useSettledWaits(
  roster: Pick<RosterState, "rows" | "status" | "waiting">,
): readonly KeptAnswer[] {
  const board = useHubBoard();
  const blocked = new Set(
    (board.data?.blocked ?? []).map((card: BlockedCard) => cardAnswerKey(card.id, card.since)),
  );
  const asked = new Set(roster.waiting.map(({ bot, ask }) => askAnswerKey(bot.id, ask.id)));
  return useSettledAnswers(({ key, botId, topic }) => {
    if (key.startsWith("card:")) return board.data?.boardRead ? blocked.has(key) : null;
    // A topic's question stands in its topic, and a Bot out of reach may still be waiting.
    const row = roster.rows.find(({ id }) => id === botId);
    if (topic !== null || roster.status !== "ready" || !row || row.face === "offline") return null;
    if (asked.has(key)) return true;
    // The roster names only the first of a Bot's questions; the others are still open behind it.
    return row.now.chat?.kind === "ask" && row.now.chat.more > 0 ? null : false;
  });
}

/** What a person does with an answer nobody waits for any more: send it to the Bot, or let it go. */
export function useKeptAnswer(answer: KeptAnswer, botName: string) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const store = useAnswerDrafts();
  const { botId, key, text, title } = answer;
  const send = useMutation({
    mutationFn: async () => {
      if (!botId) return;
      await client.bots.send({
        botId,
        topic: null,
        text: t("asks.settled.message", { title, text }),
      });
    },
    onSuccess: () => {
      store.drop(key);
      tell({ tone: "success", text: t("asks.settled.sent", { name: botName }) });
    },
    onError: () => tell({ tone: "error", text: t("asks.settled.sendFailed", { name: botName }) }),
  });
  return {
    busy: send.isPending,
    send: () => send.mutate(),
    letGo: () => {
      store.drop(key);
      tell({
        text: t("asks.settled.gone"),
        action: { label: t("asks.settled.undo"), onPress: () => store.write(answer) },
      });
    },
  };
}

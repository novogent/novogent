import type { ReplyFact, ReplyNote } from "@novogent/api/schemas/memory";
import { useTranslation } from "@novogent/i18n";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

import { notesByReply, type NotesOfReply, type ReplySpan } from "../chat/reply-notes.ts";
import { errorCode } from "../voice/problems.ts";
import { useApi } from "./api.ts";
import type { NameOfBot } from "./decisions.ts";
import { rereadMemories } from "./memory-learned.ts";
import { useMemoryService } from "./memory.ts";

/** What a conversation knows about the memory behind its replies. */
export interface ReplyNotes {
  byReply: ReadonlyMap<string, NotesOfReply>;
  /** Has the Bot answer again, for the reply it can do so for; null when none. */
  again: {
    reply: string;
    run: () => void;
    /** The way there from the reply's own menu; null in a topic several people write in. */
    menu: {
      /** Picks another model first; null for whoever may not change it. */
      withModel: (() => void) | null;
      /** What the reply changed or sent stays. */
      leaves: boolean;
    } | null;
  } | null;
}

/** Null outside a conversation that keeps such notes. */
export const ReplyNotesContext = createContext<ReplyNotes | null>(null);

const HOUR = 3_600_000;

/**
 * The notes about memory under a conversation's replies, read again as each reply ends. Nothing is
 * asked while the company has no memory service.
 */
export function useReplyNotes(
  place: { botId: string; topic: string | null } | { groupId: string },
  replies: readonly ReplySpan[],
): ReadonlyMap<string, NotesOfReply> {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const on = useMemoryService().data?.on === true;
  const first = replies[0];
  // By the hour, so a page of older messages asks again and a new reply does not.
  const oldest = first?.asked ?? first?.end ?? null;
  const since = oldest === null ? 0 : Math.max(0, Math.floor(oldest / HOUR) - 1) * HOUR;
  const inGroup = "groupId" in place;
  const enabled = on && replies.length > 0;
  const quiet = { placeholderData: keepPreviousData, meta: { ownErrorState: true } } as const;
  const chat = useQuery({
    ...orpc.memory.replyNotes.queryOptions({
      input: inGroup ? { botId: "", since } : { ...place, since },
    }),
    ...quiet,
    enabled: enabled && !inGroup,
  });
  const group = useQuery({
    ...orpc.memory.groupReplyNotes.queryOptions({
      input: { groupId: inGroup ? place.groupId : "", since },
    }),
    ...quiet,
    enabled: enabled && inGroup,
  });
  const ended = replies.findLast((reply) => reply.end !== null)?.id ?? null;
  const seen = useRef(ended);
  useEffect(() => {
    if (seen.current === ended) return;
    seen.current = ended;
    void queryClient.invalidateQueries({ queryKey: orpc.memory.replyNotes.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.memory.groupReplyNotes.key() });
  }, [ended, orpc, queryClient]);
  const notes = (inGroup ? group : chat).data?.notes;
  return useMemo(() => notesByReply(replies, notes ?? []), [replies, notes]);
}

type Wrote = Extract<ReplyNote, { kind: "wrote" }>;

/** A change under a reply in words: what the Bot remembered, and what became of it since. */
export function useWroteWords() {
  const { t } = useTranslation();
  return ({ act, state, text }: Wrote): string => {
    if (state === "undone") return t("chat.memory.undone");
    if (state === "forgotten") return t("chat.memory.forgotten");
    if (act === "forgot" && state === "latest") return t("chat.memory.forgot");
    return t(state === "changed" ? "chat.memory.changedSince" : `chat.memory.${act}`, {
      text: text ?? "",
    });
  };
}

/**
 * Takes a change under a reply back. One that came too late says so, and `onLate` opens the fact.
 */
export function useUndoWrote(onLate: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const undo = async (change: string) => {
    if (busy) return;
    setBusy(change);
    try {
      await client.memory.undoChange({ id: change });
      tell({ text: t("memory.learned.undone") });
    } catch (error) {
      const late = errorCode(error) === "CHANGE_NOT_UNDOABLE";
      tell({ tone: "error", text: t(late ? "chat.memory.late" : "memory.learned.undoFailed") });
      if (late) onLate();
    }
    await rereadMemories(orpc, queryClient);
    setBusy(null);
  };
  return { busy, undo: (change: string) => void undo(change) };
}

/**
 * The facts behind notes under a reply as they stand now, read once the reader opens them, and the
 * way to have the last reply written again once one of them was corrected or forgotten.
 */
export function useReplyFacts(reply: string, notes: readonly string[]) {
  const { orpc } = useApi();
  const context = useContext(ReplyNotesContext);
  const facts: UseQueryResult<{ facts: ReplyFact[] }> = useQuery({
    ...orpc.memory.replyFacts.queryOptions({ input: { notes: [...notes] } }),
    staleTime: 0,
    meta: { ownErrorState: true },
  });
  const words = facts.data?.facts.map((each) => each.fact?.text ?? null).join("\n");
  const [before, setBefore] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (before === undefined && words !== undefined && !facts.isFetching) setBefore(words);
  }, [before, words, facts.isFetching]);
  const corrected = before !== undefined && words !== undefined && before !== words;
  const again = context?.again?.reply === reply ? context.again.run : null;
  return { facts, again: corrected ? again : null };
}

/** Where a fact is kept and who noted it, in words. */
export function useFactOrigin(botName: NameOfBot) {
  const { t } = useTranslation();
  return ({ memory, by }: ReplyFact): { place: string; who: string } => {
    const colon = memory.indexOf(":");
    const kind = colon < 0 ? memory : memory.slice(0, colon);
    const id = memory.slice(colon + 1);
    const place =
      kind === "bot"
        ? t("memory.learned.title.bot", { name: botName(id) })
        : kind === "person"
          ? t("memory.learned.title.you")
          : kind === "group"
            ? t("memory.group.title")
            : kind === "team"
              ? id.startsWith("bot:")
                ? t("memory.team.title", { name: botName(id.slice(4)) })
                : t("memory.team.plain")
              : t("memory.company.title");
    const who =
      by?.kind === "bot"
        ? t("chat.memory.notedBy", { who: botName(by.id) })
        : by?.kind === "person"
          ? t("chat.memory.notedBy", { who: by.name ?? t("memory.learned.someone") })
          : t("chat.memory.concluded");
    return { place, who };
  };
}

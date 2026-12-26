import type { LearnedFact, MemoryChange } from "@novogent/api/schemas/memory";
import { dayStart } from "@novogent/api/schemas/time-zone";
import { useTranslation } from "@novogent/i18n";
import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  type UseInfiniteQueryResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useState } from "react";

import { dateFormat, dayKey, memberOf, orgOrder } from "../index.ts";
import { errorCode } from "../voice/problems.ts";
import { type Api, useApi } from "./api.ts";
import type { NameOfBot } from "./decisions.ts";

/** Which memory a screen shows, for the words that change with it. */
export type LearnedKind = "company" | "bot" | "group" | "person" | "team";

/** Whether memory is off for this installation, so the screen can hide its memory sections. */
const isMemoryOff = (error: unknown) => errorCode(error) === "MEMORY_OFF";

type FactPages = UseInfiniteQueryResult<InfiniteData<{ facts: LearnedFact[]; pages: number }>>;

const PAGED = {
  initialPageParam: 1,
  getNextPageParam: (last: { pages: number }, all: unknown[]) =>
    all.length < last.pages ? all.length + 1 : undefined,
  retry: (count: number, error: unknown) => !isMemoryOff(error) && count < 1,
  meta: { ownErrorState: true },
};

/** A fact list's search: the typed query and the words being searched. */
function useFactSearch() {
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState<string | null>(null);
  return {
    query,
    searched,
    change: (value: string) => {
      setQuery(value);
      if (!value) setSearched(null);
    },
    search: () => setSearched(query.trim() || null),
    clear: () => {
      setQuery("");
      setSearched(null);
    },
  };
}

/** The facts to show: the search's, or the loaded pages when nothing is searched. */
const shownFacts = (
  facts: { pages: { facts: LearnedFact[] }[] } | undefined,
  found: { facts: LearnedFact[] } | undefined,
  searched: string | null,
): LearnedFact[] =>
  searched !== null ? (found?.facts ?? []) : (facts?.pages.flatMap((page) => page.facts) ?? []);

/** The facts one memory keeps in the company's memory service (ADR-026), page by page or searched. */
export function useLearnedFacts(memory: string) {
  const { orpc } = useApi();
  const search = useFactSearch();
  const { searched } = search;
  const facts: FactPages = useInfiniteQuery({
    ...orpc.memory.facts.infiniteOptions({
      input: (page: number) => ({ memory, page }),
      initialPageParam: PAGED.initialPageParam,
      getNextPageParam: PAGED.getNextPageParam,
    }),
    retry: PAGED.retry,
    meta: PAGED.meta,
  });
  const found: UseQueryResult<{ facts: LearnedFact[] }> = useQuery({
    ...orpc.memory.searchFacts.queryOptions({ input: { memory, query: searched ?? "" } }),
    enabled: searched !== null,
    meta: PAGED.meta,
  });
  return {
    search,
    facts,
    found,
    off: facts.isError && isMemoryOff(facts.error),
    shown: shownFacts(facts.data, found.data, searched),
  };
}

/** The facts of a memory linked from another computer, which nobody changes from here. */
export function useLinkedFacts(space: string) {
  const { orpc } = useApi();
  const search = useFactSearch();
  const { searched } = search;
  const facts: FactPages = useInfiniteQuery({
    ...orpc.memory.linkedFacts.infiniteOptions({
      input: (page: number) => ({ space, page }),
      initialPageParam: PAGED.initialPageParam,
      getNextPageParam: PAGED.getNextPageParam,
    }),
    retry: PAGED.retry,
    meta: PAGED.meta,
  });
  const found: UseQueryResult<{ facts: LearnedFact[] }> = useQuery({
    ...orpc.memory.linkedSearch.queryOptions({ input: { space, query: searched ?? "" } }),
    enabled: searched !== null,
    meta: PAGED.meta,
  });
  return {
    search,
    facts,
    found,
    off: facts.isError && isMemoryOff(facts.error),
    shown: shownFacts(facts.data, found.data, searched),
  };
}

/** Why facts did not load, in words: the memory service is out of reach, or something else. */
export function useFactsFailure(from: "learned" | "linked"): (error: unknown) => string {
  const { t } = useTranslation();
  return (error) =>
    t(
      errorCode(error) === "SERVICE_UNAVAILABLE"
        ? `memory.${from}.unreachable`
        : `memory.${from}.loadFailed`,
    );
}

/**
 * Rereads every view of what memories hold after a change to them: the lists, a search, the
 * history, what people shared and Settings' summary.
 */
export function rereadMemories(orpc: Api["orpc"], queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: orpc.memory.facts.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.endedFacts.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.searchFacts.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.changes.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.summary.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.replyNotes.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.groupReplyNotes.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.replyFacts.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.shared.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.newShares.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.shareAsk.key() }),
  ]);
}

/** Who made a recorded memory change, and what it did to its note. */
export function useChangeWords(botName: NameOfBot) {
  const { t } = useTranslation();
  return (change: MemoryChange) => ({
    who:
      change.actor.kind === "system"
        ? t("memory.learned.history.server")
        : change.actor.kind === "bot"
          ? botName(change.actor.id)
          : (change.actor.name ?? t("memory.learned.someone")),
    what: change.undoes
      ? ("undid" as const)
      : change.before === null
        ? ("added" as const)
        : change.after === null
          ? ("forgot" as const)
          : change.dated
            ? change.until
              ? ("dated" as const)
              : ("undated" as const)
            : ("changed" as const),
  });
}

/** A fact's last day in words, with the year once it is another one than now. */
export function useDayName(): (day: string) => string {
  const { i18n } = useTranslation();
  return (day) => {
    const other = day.slice(0, 4) !== dayKey(Date.now()).slice(0, 4);
    return dateFormat(i18n.language, {
      day: "numeric",
      month: "long",
      ...(other ? { year: "numeric" } : {}),
      timeZone: "UTC",
    }).format(dayStart(day, "UTC"));
  };
}

/** The facts of a memory whose last day has passed; no Bot is given them. */
export function useEndedFacts(memory: string): UseQueryResult<{ facts: LearnedFact[] }> {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.memory.endedFacts.queryOptions({ input: { memory } }),
    retry: PAGED.retry,
    meta: PAGED.meta,
  });
}

/**
 * Settles a fact's last day: `keep` takes the day away, so an ended fact comes back and one that
 * asks stays; `end` lets the fact end on the day it has.
 */
export function useSettleFact(memory: string, fact: LearnedFact) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const undo = useUndoMemoryChange();
  const [busy, setBusy] = useState<"keep" | "end" | null>(null);
  const settle = async (choice: "keep" | "end") => {
    if (busy) return;
    setBusy(choice);
    try {
      const { change } = await client.memory.editFact({
        memory,
        id: fact.id,
        text: fact.text,
        until: choice === "keep" ? null : fact.until,
      });
      tell({
        text: t(`memory.learned.settled.${choice}`),
        action: { label: t("memory.undo"), onPress: () => void undo(change) },
      });
      await rereadMemories(orpc, queryClient);
    } catch {
      tell({ tone: "error", text: t("memory.learned.failed") });
    }
    setBusy(null);
  };
  return { busy, settle: (choice: "keep" | "end") => void settle(choice) };
}

/** Whom a Bot's fact is about: a person by name, a Bot by the roster's name, anyone else as such. */
export function useAboutName(botName: NameOfBot) {
  const { t } = useTranslation();
  return (about: NonNullable<LearnedFact["about"]>): string => {
    if (about.name) return about.name;
    if (about.key.startsWith("bot:")) return botName(about.key.slice(4));
    return t("memory.learned.someone");
  };
}

/** Undoes a recorded change, saying so either way. */
export function useUndoMemoryChange(): (change: string) => Promise<void> {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return async (change) => {
    try {
      await client.memory.undoChange({ id: change });
      tell({ text: t("memory.learned.undone") });
    } catch (error) {
      tell({
        tone: "error",
        text:
          errorCode(error) === "CHANGE_NOT_UNDOABLE"
            ? t("memory.learned.notLatest")
            : t("memory.learned.undoFailed"),
      });
    }
    await rereadMemories(orpc, queryClient);
  };
}

/** Adding a fact to a memory, with its undo. */
export function useAddFact(memory: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const undo = useUndoMemoryChange();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  const ready = text.trim().length > 0 && state !== "saving";
  const save = async () => {
    if (!ready) return;
    setState("saving");
    try {
      const saved = await client.memory.saveFact({ memory, text });
      setText("");
      setState("idle");
      tell({
        text: t("memory.learned.added"),
        action: { label: t("memory.undo"), onPress: () => void undo(saved.change) },
      });
      await rereadMemories(orpc, queryClient);
    } catch {
      setState("failed");
    }
  };
  return {
    text,
    setText: (next: string) => {
      setText(next);
      if (state === "failed") setState("idle");
    },
    ready,
    failed: state === "failed",
    save: () => void save(),
  };
}

/** Forgetting a fact; `onForgotten` shows the notice with the undo it is given. */
export function useForgetFact(
  memory: string,
  fact: LearnedFact,
  onForgotten: (undo: () => void) => void,
) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const undo = useUndoMemoryChange();
  const [forgetting, setForgetting] = useState(false);
  const forget = async () => {
    setForgetting(true);
    try {
      const { change } = await client.memory.forgetFact({ memory, id: fact.id });
      onForgotten(() => void undo(change));
      await rereadMemories(orpc, queryClient);
    } catch {
      setForgetting(false);
      tell({ tone: "error", text: t("memory.learned.failed") });
    }
  };
  return { forgetting, forget: () => void forget() };
}

/** One fact's text while a person changes it in place; `onDone` leaves the editor. */
export function useEditFact(memory: string, fact: LearnedFact, onDone: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const undo = useUndoMemoryChange();
  const [text, setText] = useState(fact.text);
  const [until, setUntil] = useState(fact.until);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const empty = text.trim().length === 0;
  const save = async () => {
    if (saving || empty) return;
    const moved = until !== fact.until;
    if (text.trim() === fact.text && !moved) return onDone();
    setSaving(true);
    setFailed(false);
    try {
      const saved = await client.memory.editFact({
        memory,
        id: fact.id,
        text,
        ...(moved ? { until } : {}),
      });
      tell({
        text: t("memory.saved"),
        action: { label: t("memory.undo"), onPress: () => void undo(saved.change) },
      });
      onDone();
      await rereadMemories(orpc, queryClient);
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };
  return {
    text,
    setText: (next: string) => {
      setText(next);
      setFailed(false);
    },
    until,
    setUntil: (next: string | null) => {
      setUntil(next);
      setFailed(false);
    },
    empty,
    saving,
    failed,
    save: () => void save(),
  };
}

/** A memory's latest changes by people and Bots, read once the reader opens them. */
export function useMemoryChanges(memory: string, open: boolean) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.memory.changes.queryOptions({ input: { memory } }),
    enabled: open,
    meta: { ownErrorState: true },
  });
}

/** Every team of the organization chart in chart order, each with its lead's name. */
export function useMemoryTeams(botName: NameOfBot) {
  const { orpc } = useApi();
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const leads = new Set(chart.data?.teams);
  return {
    chart,
    teams: orgOrder(chart.data?.members ?? []).flatMap(({ member }) => {
      if (!leads.has(member.key)) return [];
      const parts = memberOf(member.key);
      return {
        member,
        bot: member.kind === "bot" ? bots.data?.find((each) => each.id === member.ref) : undefined,
        name: parts?.kind === "bot" ? botName(parts.ref) : member.name,
      };
    }),
  };
}

/**
 * Whose team a memory is, by the lead's member key: `known` is false for a key that names nobody
 * and `name` null until the chart is read. A member who no longer leads a team keeps what its team
 * remembered here, read by no Bot.
 */
export function useTeamOfMemory(lead: string, botName: NameOfBot) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const parts = memberOf(lead);
  const member = chart.data?.members.find((each) => each.key === lead);
  return {
    known: parts !== null,
    name:
      parts?.kind === "bot"
        ? botName(parts.ref)
        : (member?.name ?? (chart.isPending ? null : t("memory.team.someone"))),
    leading: chart.data ? chart.data.teams.includes(lead) : true,
  };
}

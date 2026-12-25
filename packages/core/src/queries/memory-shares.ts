import type { SharedFact, ShareChoice, ShareOutcome } from "@novogent/api/schemas/memory-shares";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { shareCardView } from "../index.ts";
import { LOOK_EVERY_MS, LOOKS, type RequestAt } from "./answers-requests.ts";
import { useApi } from "./api.ts";
import type { NameOfBot } from "./decisions.ts";
import { rereadMemories, useMemoryTeams, useUndoMemoryChange } from "./memory-learned.ts";

/** The name of the team a shared memory is for, by the memory's key; null for the company's. */
export function useTeamOfShare(botName: NameOfBot): (memory: string) => string | null {
  const { t } = useTranslation();
  const { teams } = useMemoryTeams(botName);
  return (memory) => {
    if (!memory.startsWith("team:")) return null;
    const lead = memory.slice("team:".length);
    return teams.find(({ member }) => member.key === lead)?.name ?? t("memory.team.someone");
  };
}

/** A Bot's question whether others may know one sentence, and the person's yes or no. */
export function useShareAsk({ botId, topic, callId }: RequestAt) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const input = { botId, topic, callId };
  const ask = useQuery({
    ...orpc.memory.shareAsk.queryOptions({ input }),
    refetchInterval: (query) =>
      query.state.data?.state === "missing" && query.state.dataUpdateCount < LOOKS
        ? LOOK_EVERY_MS
        : false,
    meta: { ownErrorState: true },
  });
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const answer = useMutation({
    mutationFn: (sent: { revision: string; share: boolean }) =>
      client.memory.answerShare({ ...input, ...sent }),
    onSuccess: (result) => {
      setOutcome(result.outcome);
      void rereadMemories(orpc, queryClient);
    },
    onError: () => {
      void ask.refetch();
      tell({ tone: "error", text: t("asks.share.failed") });
    },
  });
  const view = shareCardView(ask.data, outcome);
  return {
    view,
    /** The answer being sent, so the pressed button alone shows it. */
    sending: answer.isPending ? answer.variables.share : null,
    answer: (share: boolean) => {
      if (view.kind === "ask" && !answer.isPending)
        answer.mutate({ revision: view.revision, share });
    },
  };
}

const NONE: readonly SharedFact[] = [];

/** What people shared into one memory, newest first; empty until it is read. */
export function useSharedFacts(memory: string): readonly SharedFact[] {
  const { orpc } = useApi();
  const shared = useQuery({
    ...orpc.memory.shared.queryOptions({ input: { memory } }),
    meta: { ownErrorState: true },
  });
  return shared.data?.shares ?? NONE;
}

/** What people shared that no owner has seen yet, and what waits for a choice; empty for others. */
export function useNewShares() {
  const { orpc } = useApi();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const shares = useQuery({
    ...orpc.memory.newShares.queryOptions(),
    enabled: access.data?.superadmin === true,
    meta: { ownErrorState: true },
  });
  const all = shares.data?.shares ?? NONE;
  const waiting = all.filter(({ fact }) => fact === null);
  const fresh = all.filter(({ fact }) => fact !== null);
  // The new ones are one list to look through; each contradiction is a decision of its own.
  return { waiting, fresh, count: waiting.length + (fresh.length > 0 ? 1 : 0) };
}

/** Marks the shared sentences an owner looked through as seen. */
export function useSeeShares(shares: readonly SharedFact[]) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const see = useMutation(
    orpc.memory.seeShares.mutationOptions({
      onSettled: () => queryClient.invalidateQueries({ queryKey: orpc.memory.newShares.key() }),
      onError: () => tell({ tone: "error", text: t("memory.learned.failed") }),
    }),
  );
  return { busy: see.isPending, see: () => see.mutate({ ids: shares.map(({ id }) => id) }) };
}

/** Takes a shared sentence back for everybody. */
export function useUndoShare({ change }: SharedFact) {
  const undo = useUndoMemoryChange();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    /** Null once the fact changed since, when its own editor is the way to change it. */
    undo: change
      ? async () => {
          setBusy(true);
          await undo(change);
          setBusy(false);
        }
      : null,
  };
}

/** An owner's choice between a shared fact and the sentence that contradicts it. */
export function useChooseShare({ id }: SharedFact) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const choose = useMutation(
    orpc.memory.chooseShare.mutationOptions({
      onSuccess: (_, { choice }) => tell({ text: t(`memory.shares.chosen.${choice}`) }),
      onError: () => tell({ tone: "error", text: t("memory.learned.failed") }),
      onSettled: () => rereadMemories(orpc, queryClient),
    }),
  );
  return {
    sending: choose.isPending ? choose.variables.choice : null,
    choose: (choice: ShareChoice) => choose.mutate({ id, choice }),
  };
}

import type { WorthItem } from "@novogent/api/schemas/worth";
import { BY_HAND_MAX, WORTH_DAYS } from "@novogent/api/schemas/worth";
import { latinDigits } from "@novogent/api/schemas/fold-text";
import type { ListedRun } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { useApi } from "./api.ts";
import { useChatWords } from "./chat-words.ts";
import type { NameOfBot } from "./decisions.ts";
import { useNumbers } from "./settings-numbers.ts";
import { useAccessStatus } from "./settings.ts";
import { useCostWords } from "./work-cost.ts";

/** Work that costs and nobody seems to use, for the owners. */
export function useWorthALook() {
  const { orpc } = useApi();
  const { owner } = useAccessStatus();
  return useQuery({
    ...orpc.budget.worthALook.queryOptions(),
    enabled: owner,
    meta: { ownErrorState: true },
  });
}

/** One finding in words, with the message for its Bot, its pause and the way to leave it alone. */
export function useWorthItem(item: WorthItem, botName: NameOfBot) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const words = useCostWords();
  const { id, kind, botId, routine, count, pauses } = item;
  const cost = words.detailed(item.cost);
  const fact = t(`company.usage.worth.${kind}`, { count, days: WORTH_DAYS });
  const name = routine?.name ?? botName(botId);
  const onSettled = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.budget.worthALook.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
  };
  const failed = () => tell({ tone: "error", text: t("company.usage.worth.failed") });
  const undo = (put: () => Promise<unknown>) => ({
    label: t("company.cards.undo"),
    onPress: () => void put().then(onSettled, failed),
  });
  const turn = (on: boolean) =>
    Promise.all(pauses.map((routineId) => client.routines.setOn({ botId, routineId, on })));
  const pause = useMutation({
    mutationFn: () => turn(false),
    onError: failed,
    onSuccess: () =>
      tell({ text: t("company.usage.worth.paused", { name }), action: undo(() => turn(true)) }),
    onSettled,
  });
  const leave = useMutation({
    mutationFn: () => client.budget.leaveWorth({ id, leave: true }),
    onError: failed,
    onSuccess: () =>
      tell({
        text: t("company.usage.worth.left", { days: WORTH_DAYS }),
        action: undo(() => client.budget.leaveWorth({ id, leave: false })),
      }),
    onSettled,
  });
  return {
    name,
    /** The Bot under a routine's name; nothing for a finding about the Bot itself. */
    bot: routine ? botName(botId) : null,
    line: t("company.usage.worth.line", { fact, cost }),
    message: routine
      ? t("company.usage.worth.fixRoutine", { name: routine.name.slice(0, 200), fact, cost })
      : t("company.usage.worth.fixBot", { fact, cost }),
    busy: pause.isPending || leave.isPending,
    pausing: pause.isPending,
    pause: () => pause.mutate(),
    leave: () => leave.mutate(),
  };
}

/** Records that a run's result was opened, once; it never says by whom. */
export function useOpenedResult(run: ListedRun | undefined): void {
  const { client } = useApi();
  const read =
    run && (run.outcome === "ok" || run.outcome === "undelivered") && run.output ? run : null;
  const { botId, routineId, id: runId } = read ?? {};
  useEffect(() => {
    if (botId && routineId && runId)
      void client.routines.opened({ botId, routineId, runId }).catch(() => undefined);
  }, [client, botId, routineId, runId]);
}

/** What a person says a routine is worth: that it is needed, and its time by hand. */
export function useRoutineWorth(botId: string, routineId: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const numbers = useNumbers();
  const { duration } = useChatWords();
  const read = useQuery({
    ...orpc.routines.worth.queryOptions({ input: { botId, routineId } }),
    meta: { ownErrorState: true },
  });
  const save = useMutation(
    orpc.routines.setWorth.mutationOptions({
      onSuccess: (next) => {
        queryClient.setQueryData(
          orpc.routines.worth.queryKey({ input: { botId, routineId } }),
          next,
        );
        void queryClient.invalidateQueries({ queryKey: orpc.budget.worthALook.key() });
      },
      onError: () => tell({ tone: "error", text: t("routines.saveFailed") }),
    }),
  );
  const minutes = read.data?.byHandMinutes ?? null;
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (minutes === null ? "" : String(minutes));
  const digits = latinDigits(shown).trim();
  const typed = /^\d{1,4}$/.test(digits) ? Number(digits) : null;
  const valid = digits === "" || (typed !== null && typed >= 1 && typed <= BY_HAND_MAX);
  const opened = read.data?.opened ?? 0;
  return {
    ready: read.isSuccess,
    needed: read.data?.needed ?? false,
    saving: save.isPending,
    setNeeded: (needed: boolean) => save.mutate({ botId, routineId, needed }),
    text: shown,
    setText,
    error: valid ? null : t("routines.detail.worth.invalid", { max: numbers.count(BY_HAND_MAX) }),
    /** Saves what was typed when the field is left; an empty field takes the figure away. */
    saveMinutes: () => {
      if (!valid || text === null || typed === minutes) return;
      save.mutate({ botId, routineId, byHandMinutes: typed });
    },
    saved:
      minutes !== null && opened > 0
        ? t("routines.detail.worth.saved", {
            count: opened,
            time: duration(opened * minutes * 60),
          })
        : null,
  };
}

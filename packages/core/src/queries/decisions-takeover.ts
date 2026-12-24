import type { DecisionView } from "@novogent/api/schemas/company";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { takeoverState } from "../index.ts";
import { useApi } from "./api.ts";
import { refreshDecisionLists } from "./company-live.ts";
import { useAnswerDecision, useDecisionCard, type NameOfBot } from "./decisions.ts";

const codeOf = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";

/**
 * A Bot's request for a person to take its computer over for one step: where it stands, the line
 * that says so, and its answers. `viewer` is this screen's name on the computer and `open` shows
 * the computer once the person has it.
 */
export function useTakeover({
  decisionId,
  initial,
  viewer,
  botName,
  ruleError,
  open,
}: {
  decisionId: string;
  initial?: DecisionView;
  viewer: string;
  botName: NameOfBot;
  ruleError: (error: unknown) => string;
  open: (botId: string) => void;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const view = useDecisionCard(decisionId, initial);
  const botId = view?.bot ?? "";
  const waiting = view?.status === "pending";
  const input = { botId, viewer };
  const computer = useQuery({
    ...orpc.computer.status.queryOptions({ input }),
    enabled: waiting && botId !== "",
    refetchInterval: 4000,
    meta: { ownErrorState: true },
  });
  const state = takeoverState(view, computer.data);
  const name = botName(view?.bot ?? null);
  const answer = useAnswerDecision({ id: decisionId }, { botName, ruleError });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.computer.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.company.decision.key() });
    refreshDecisionLists(orpc, queryClient);
  };
  const failed = (fallback: string) => (error: unknown) => {
    const code = codeOf(error);
    tell({
      tone: "error",
      text:
        code === "COMPUTER_IN_USE"
          ? t("computer.toast.inUse")
          : code === "COMPUTER_OFF"
            ? t("computer.toast.off")
            : fallback,
    });
    refresh();
  };
  const take = useMutation({
    mutationFn: async (start: boolean) => {
      if (start) await client.computer.start(input);
      return client.computer.takeOver(input);
    },
    onSuccess: (next) => {
      queryClient.setQueryData(orpc.computer.status.queryKey({ input }), next);
      open(botId);
    },
    onError: failed(t("computer.toast.takeOverFailed")),
  });
  const giveBack = useMutation({
    mutationFn: () => client.computer.giveBack({ ...input, force: false }),
    onSuccess: () => {
      tell({ text: t("computer.toast.handedBack", { name }) });
      refresh();
    },
    onError: failed(t("computer.toast.giveBackFailed")),
  });
  const line = (() => {
    switch (state.kind) {
      case "yours":
        return t("computer.ask.yours", { name });
      case "someone":
        return state.name
          ? t("computer.ask.someone", { person: state.name })
          : t("computer.ask.someoneElse");
      case "off":
        return state.blocked ? t("computer.off.blocked") : t("computer.ask.off");
      case "unavailable":
        return t("computer.ask.unavailable", { name });
      case "handed-back":
        return state.by
          ? t("computer.ask.handedBack", { person: state.by })
          : t("computer.ask.handedBackSomeone", { name });
      case "declined":
        return state.by
          ? t("computer.ask.declined", { person: state.by, name })
          : t("computer.ask.declinedSomeone", { name });
      case "waiting":
      case "loading":
        return null;
    }
  })();
  return {
    view,
    waiting,
    state,
    name,
    line,
    busy: take.isPending || giveBack.isPending || answer.isPending,
    /** Takes the computer over, turning it on first when `start` says so. */
    take: (start: boolean) => take.mutate(start),
    open: () => open(botId),
    giveBack: () => giveBack.mutate(),
    decline: () => answer.mutate({ choice: "declined" }),
  };
}

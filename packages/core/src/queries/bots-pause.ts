import type { BudgetState, CompanyPause } from "@novogent/api/schemas/budget";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import { useFileTime } from "./files.ts";
import { useAccessStatus } from "./settings.ts";

/** Whether every Bot of the workspace is paused, and the two presses that change it, an owner's. */
export function usePause(): {
  paused: CompanyPause | null;
  delivery: BudgetState["pauseDelivery"] | undefined;
  pause: () => void;
  resume: () => void;
  busy: boolean;
  owner: boolean;
} {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const state = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const { owner } = useAccessStatus();
  const settle = () => void queryClient.invalidateQueries({ queryKey: orpc.budget.state.key() });
  const pause = useMutation({
    mutationFn: () => client.budget.pauseAll(),
    onSuccess: () => {
      settle();
      tell({ text: t("company.pause.paused") });
    },
    onError: () => tell({ tone: "error", text: t("company.pause.pauseFailed") }),
  });
  const resume = useMutation({
    mutationFn: () => client.budget.resumeAll(),
    onSuccess: () => {
      settle();
      tell({ text: t("company.pause.resumed") });
    },
    onError: () => tell({ tone: "error", text: t("company.pause.resumeFailed") }),
  });
  return {
    paused: state.data?.paused ?? null,
    delivery: state.data?.pauseDelivery,
    pause: () => pause.mutate(),
    resume: () => resume.mutate(),
    busy: pause.isPending || resume.isPending,
    owner,
  };
}

/** Who paused the company and when, in a line; what running work does when no one is named. */
function usePauseLine(paused: CompanyPause | null): string {
  const { t } = useTranslation();
  const when = useFileTime();
  if (!paused) return "";
  const name = paused.by?.name;
  const time = paused.since === null ? null : when(paused.since, true);
  if (name && time) return t("company.pause.byAt", { name, time });
  if (name) return t("company.pause.by", { name });
  if (time) return t("company.pause.at", { time });
  return t("company.pause.onServer");
}

/**
 * What a paused workspace says over its pages: a title, then each fact on a line of its own. Null
 * while it runs and every computer confirmed so.
 */
export function usePauseNotice() {
  const { t } = useTranslation();
  const { paused, delivery, resume, busy, owner } = usePause();
  const line = usePauseLine(paused);
  if (!delivery) return null;
  const { total, pending, failed, independent } = delivery;
  const unresolved = pending + failed;
  if (!paused && !unresolved && !independent) return null;
  return {
    title: t(
      !paused
        ? "company.pause.machines"
        : unresolved
          ? "company.pause.requested"
          : "company.pause.title",
    ),
    /** Who paused it and what that holds back; null while the workspace runs. */
    line: paused ? `${line} ${t("company.pause.holds")}` : null,
    unconfirmed: unresolved ? t("company.pause.unconfirmed", { unresolved, total }) : null,
    independent: independent ? t("company.pause.independent", { independent, total }) : null,
    /** Lifts the pause; null while there is none to lift, and for anyone but an owner. */
    resume: paused && owner ? resume : null,
    busy,
  };
}

import type { BudgetState, CompanyPause } from "@novogent/api/schemas/budget";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CirclePause } from "lucide-react";
import { toast } from "sonner";

import { useFileTime } from "@/components/files/shared";
import { Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

export function usePause(): {
  paused: CompanyPause | null;
  delivery: BudgetState["pauseDelivery"] | undefined;
  pause: () => void;
  resume: () => void;
  busy: boolean;
} {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const state = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const settle = () => void queryClient.invalidateQueries({ queryKey: orpc.budget.state.key() });
  const pause = useMutation({
    mutationFn: () => client.budget.pauseAll(),
    onSuccess: () => {
      settle();
      toast(t("company.pause.paused"));
    },
    onError: () => toast.error(t("company.pause.pauseFailed")),
  });
  const resume = useMutation({
    mutationFn: () => client.budget.resumeAll(),
    onSuccess: () => {
      settle();
      toast(t("company.pause.resumed"));
    },
    onError: () => toast.error(t("company.pause.resumeFailed")),
  });
  return {
    paused: state.data?.paused ?? null,
    delivery: state.data?.pauseDelivery,
    pause: () => pause.mutate(),
    resume: () => resume.mutate(),
    busy: pause.isPending || resume.isPending,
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

export function PausedNotice({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { paused, delivery, resume, busy } = usePause();
  const line = usePauseLine(paused);
  if (!delivery) return null;
  const { total, pending, failed, independent } = delivery;
  const unresolved = pending + failed;
  if (!paused && !unresolved && !independent) return null;
  return (
    <section
      role="status"
      aria-labelledby="company-paused"
      data-paused={paused ? true : undefined}
      className={className}
    >
      <Notice
        tone="warning"
        icon={<CirclePause strokeWidth={2} />}
        action={
          paused ? (
            <Button
              size="sm"
              variant="primary"
              data-action="resume-all"
              busy={busy}
              onClick={resume}
            >
              {t("company.pause.resume")}
            </Button>
          ) : null
        }
      >
        <h2 id="company-paused" className="font-semibold">
          {paused
            ? unresolved
              ? t("company.pause.requested")
              : t("company.pause.title")
            : t("company.pause.machines")}
        </h2>
        {paused ? (
          <p className="mt-0.5 text-footnote text-ink-2">
            {line} {t("company.pause.holds")}
          </p>
        ) : null}
        {unresolved ? <p>{t("company.pause.unconfirmed", { unresolved, total })}</p> : null}
        {independent ? <p>{t("company.pause.independent", { independent, total })}</p> : null}
      </Notice>
    </section>
  );
}

/**
 * The Budget page's Pause all: a white pill with its words in the wide frame, a raised disc on a
 * phone. It shows only while the company runs; a paused company shows the notice instead.
 */
export function PauseAllButton({ wide }: { wide: boolean }) {
  const { t } = useTranslation();
  const { paused, pause, busy } = usePause();
  if (paused) return null;
  if (!wide)
    return (
      <IconButton
        variant="raised"
        label={t("company.pause.pauseAll")}
        data-action="pause-all"
        disabled={busy}
        onClick={pause}
      >
        <CirclePause aria-hidden />
      </IconButton>
    );
  return (
    <button
      type="button"
      data-action="pause-all"
      disabled={busy}
      onClick={pause}
      className="pressable flex h-10 items-center gap-2 rounded-full bg-elevated ps-3 pe-4 text-footnote font-medium shadow-card hover:bg-elevated-hover disabled:opacity-60 compact:text-subhead [&_svg]:size-4.5"
    >
      <CirclePause aria-hidden />
      {t("company.pause.pauseAll")}
    </button>
  );
}

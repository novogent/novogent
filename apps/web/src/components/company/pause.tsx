import type { CompanyPause } from "@novogent/api/schemas/budget";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CirclePause } from "lucide-react";
import { toast } from "sonner";

import { useFileTime } from "@/components/files/shared";
import { Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

/**
 * The company-wide pause as the server reads it from Hermes, and the calls that make and end it.
 * Any member may do either. The budget state carries it, so the live budget ticks keep it current
 * on every open screen.
 */
export function usePause(): {
  paused: CompanyPause | null;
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
    pause: () => pause.mutate(),
    resume: () => resume.mutate(),
    busy: pause.isPending || resume.isPending,
  };
}

/** Who paused the company and when, in a line; what running work does when no one is named. */
function usePauseLine(paused: CompanyPause): string {
  const { t } = useTranslation();
  const when = useFileTime();
  const name = paused.by?.name;
  const time = paused.since === null ? null : when(paused.since, true);
  if (name && time) return t("company.pause.byAt", { name, time });
  if (name) return t("company.pause.by", { name });
  if (time) return t("company.pause.at", { time });
  return t("company.pause.onServer");
}

/**
 * The notice a paused company shows where work would start (a chat, a group, the routines, the
 * budget): what holds, who paused it and when, and Resume, which ends the pause for everyone.
 */
export function PausedNotice({ className }: { className?: string }) {
  const { paused, resume, busy } = usePause();
  if (!paused) return null;
  return <PausedLines paused={paused} resume={resume} busy={busy} className={className} />;
}

function PausedLines({
  paused,
  resume,
  busy,
  className,
}: {
  paused: CompanyPause;
  resume: () => void;
  busy: boolean;
  className?: string | undefined;
}) {
  const { t } = useTranslation();
  const line = usePauseLine(paused);
  return (
    <section role="status" aria-labelledby="company-paused" data-paused className={className}>
      <Notice
        tone="warning"
        icon={<CirclePause strokeWidth={2} />}
        action={
          <Button size="sm" variant="primary" data-action="resume-all" busy={busy} onClick={resume}>
            {t("company.pause.resume")}
          </Button>
        }
      >
        <h2 id="company-paused" className="font-semibold">
          {t("company.pause.title")}
        </h2>
        <p className="mt-0.5 text-footnote text-ink-2">
          {line} {t("company.pause.holds")}
        </p>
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

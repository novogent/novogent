import { usePause, usePauseNotice } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { CirclePause } from "lucide-react";
import type { ReactNode } from "react";

import { Notice } from "@/components/states";

/** `children` follow the facts, in a Bot's chat what the pause means for a message. */
export function PausedNotice({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const notice = usePauseNotice();
  if (!notice) return null;
  const { title, line, unconfirmed, independent, resume, busy } = notice;
  return (
    <section
      role="status"
      aria-labelledby="company-paused"
      data-paused={line ? true : undefined}
      className={className}
    >
      <Notice
        tone="warning"
        icon={<CirclePause strokeWidth={2} />}
        action={
          resume ? (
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
          {title}
        </h2>
        {line ? <p className="mt-0.5 text-footnote text-ink-2">{line}</p> : null}
        {unconfirmed ? <p>{unconfirmed}</p> : null}
        {independent ? <p>{independent}</p> : null}
        {children}
      </Notice>
    </section>
  );
}

/**
 * The Budget page's Pause all: a white pill with its words in the wide frame, a raised disc on a
 * phone. It shows an owner while the company runs; a paused company shows the notice instead.
 */
export function PauseAllButton({ wide }: { wide: boolean }) {
  const { t } = useTranslation();
  const { paused, pause, busy, owner } = usePause();
  if (paused || !owner) return null;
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

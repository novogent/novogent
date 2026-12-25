import { useLook, useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { useBotNames } from "@/lib/use-bot-names";

/**
 * What the morning brief and the person's own look saw and did not raise, folded to how many: each
 * with the reason, where it lies and Raise it. While a look is on, who looks and the way to stop it.
 */
export function LeftOut() {
  const { t } = useTranslation();
  const botName = useBotNames();
  const { moment } = useRoutineWords();
  const { look, leftOut, raise, raising, stop, stopping } = useLook();
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (!look && leftOut.length === 0) return null;
  return (
    <section data-left-out={leftOut.length} className="space-y-1">
      {leftOut.length > 0 ? (
        <>
          <Button
            variant="accent"
            size="sm"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((was) => !was)}
          >
            {t("readyJobs.leftOut.title", { count: leftOut.length })}
            <ChevronDown aria-hidden className={cn("transition-transform", open && "rotate-180")} />
          </Button>
          <ul id={listId} hidden={!open} className="card py-1">
            {leftOut.map(({ id, botId, title, reason, source, own, raised, at }) => (
              <li
                key={id}
                data-left-out-line
                className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3.5 py-3 not-first:separator-t"
              >
                <div className="min-w-50 flex-1 text-footnote break-words text-ink-2">
                  <p className="text-subhead font-medium text-ink">
                    {source ? (
                      <a
                        href={source.link}
                        target="_blank"
                        rel="noreferrer"
                        className="underline-offset-2 hover:underline"
                      >
                        {title}
                      </a>
                    ) : (
                      title
                    )}
                  </p>
                  <p className="text-pretty">{reason}</p>
                  <p>
                    {[
                      botName(botId),
                      moment(at),
                      ...(own ? [t("readyJobs.leftOut.own")] : []),
                    ].join(" · ")}
                  </p>
                </div>
                {raised ? (
                  <span className="text-footnote font-medium text-ink-2">
                    {t("readyJobs.leftOut.raisedMark")}
                  </span>
                ) : (
                  <Button
                    size="sm"
                    data-action="raise"
                    aria-label={t("readyJobs.leftOut.raiseThis", { title })}
                    busy={raising === id}
                    disabled={raising !== null}
                    onClick={() => raise(id)}
                  >
                    {t("readyJobs.leftOut.raise")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {look ? (
        <p
          data-look
          className="flex flex-wrap items-center gap-x-3 px-1 text-footnote text-pretty text-ink-2"
        >
          {t("readyJobs.look.on", { bot: botName(look.botId) })}
          <Button size="sm" variant="accent" data-action="stop-look" busy={stopping} onClick={stop}>
            {t("readyJobs.look.stop")}
          </Button>
        </p>
      ) : null}
    </section>
  );
}

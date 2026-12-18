import type { Helper } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { Check, Square, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useChatWords } from "./words";

/** The helpers a Bot sent off: what each one does now, then its summary, or how it ended. */
export function HelperCards({
  helpers,
  onStop,
}: {
  helpers: Helper[];
  onStop: (id: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  if (helpers.length === 0) return null;
  const sorted = [...helpers].sort((a, b) => a.index - b.index);
  return (
    <section aria-label={t("chat.helpers.title")} className="flex flex-col gap-2">
      {sorted.map((helper) => (
        <HelperCard key={helper.id} helper={helper} onStop={onStop} />
      ))}
    </section>
  );
}

function HelperCard({ helper, onStop }: { helper: Helper; onStop: (id: string) => Promise<void> }) {
  const { t, step, duration } = useChatWords();
  const [stopping, setStopping] = useState(false);
  const out = helper.status === "running" || helper.status === "queued";
  const activity =
    helper.status === "queued"
      ? t("chat.helpers.queued")
      : helper.status === "running"
        ? helper.tool
          ? (() => {
              const { words, detail } = step({ tool: helper.tool }, "running");
              return [words, helper.detail ?? detail].filter(Boolean).join(" · ");
            })()
          : t("chat.helpers.thinking")
        : helper.status === "done"
          ? (helper.summary ?? t("chat.helpers.done"))
          : t(helper.status === "failed" ? "chat.helpers.failed" : "chat.helpers.stopped");
  return (
    <div data-helper={helper.id} className="flex items-start gap-3 rounded-xl bg-fill-1 p-3.5">
      <span aria-hidden className="mt-0.5 grid size-5 shrink-0 place-items-center">
        {out ? (
          <Spinner className="text-accent" />
        ) : helper.status === "done" ? (
          <Check className="size-4.5 text-success" />
        ) : (
          <X className="size-4.5 text-ink-2" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-subhead font-medium break-words">{helper.goal}</p>
        <p
          className={`mt-0.5 text-footnote break-words ${out ? "text-shimmer" : helper.status === "done" ? "text-ink-2" : "text-ink-2"}`}
        >
          {activity}
          {!out && helper.seconds !== undefined && helper.seconds >= 1
            ? ` · ${duration(helper.seconds)}`
            : ""}
        </p>
      </div>
      {out ? (
        <IconButton
          disabled={stopping}
          onClick={() => {
            setStopping(true);
            onStop(helper.id)
              .catch(() => toast.error(t("chat.helpers.stopFailed")))
              .finally(() => setStopping(false));
          }}
          label={t("chat.helpers.stop")}
          className="-m-1 [&_svg]:size-3.5"
        >
          <Square aria-hidden className="fill-current" />
        </IconButton>
      ) : null}
    </div>
  );
}

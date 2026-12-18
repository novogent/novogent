import type { ChatInfo } from "@novogent/api/schemas/chat";
import { fullness } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@novogent/ui/components/popover";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { MessageSquarePlus } from "lucide-react";

import { orpc } from "@/utils/orpc";

/** From this share the chat is close to summarizing its earliest messages. */
const NEARLY_FULL = 85;

const tone = (full: number) =>
  full >= NEARLY_FULL ? "text-warning" : full >= 50 ? "text-ink-2" : "text-ink-3";

/** How full the chat is, as a bar. */
export function FullnessBar({ full, label }: { full: number; label: string }) {
  return (
    <span
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={full}
      aria-label={label}
      className="block h-1.5 overflow-hidden rounded-full bg-fill-2"
    >
      <span
        className={cn(
          "block h-full rounded-full",
          full >= NEARLY_FULL ? "bg-warning" : "bg-accent",
        )}
        style={{ width: `${full}%` }}
      />
    </span>
  );
}

/** Summarizes the chat's earlier messages now, once the Bot is free, and says when it could not. */
export function SummarizeNow({
  botId,
  topic,
  busy,
  name,
}: {
  botId: string;
  topic: string | null;
  busy: boolean;
  name: string;
}) {
  const { t } = useTranslation();
  const summarize = useMutation(orpc.bots.summarize.mutationOptions());
  const failed = summarize.data?.summarized === false || summarize.isError;
  return (
    <span className="flex flex-col items-start gap-1">
      <Button
        data-summarize
        disabled={busy}
        busy={summarize.isPending}
        onClick={() => summarize.mutate(topic ? { botId, topic } : { botId })}
      >
        {summarize.isPending ? t("chat.info.summarizing") : t("chat.info.summarize")}
      </Button>
      {busy && !summarize.isPending ? (
        <span className="text-footnote text-ink-2">{t("chat.info.summarizeBusy", { name })}</span>
      ) : failed ? (
        <span role="alert" className="text-footnote text-danger">
          {t("chat.info.summarizeFailed")}
        </span>
      ) : null}
    </span>
  );
}

/**
 * How full the chat is, as a ring in the composer from 900 px, opening what it holds with a way to
 * summarize it now or start a new topic. Nothing shows until Hermes says how full it is.
 */
export function ContextMeter({
  botId,
  topic,
  name,
  busy,
  info,
  onNewTopic,
}: {
  botId: string;
  topic: string | null;
  name: string;
  busy: boolean;
  info: ChatInfo;
  onNewTopic: () => void;
}) {
  const { t, i18n } = useTranslation();
  const full = fullness(info);
  if (full === null) return null;
  const count = new Intl.NumberFormat(i18n.language, { notation: "compact" });
  const label = t("chat.context.label", { percent: full });
  // The ring's circumference is 2πr with r = 6 in its 16-unit box.
  const length = 2 * Math.PI * 6;
  return (
    <Popover>
      <PopoverTrigger
        data-context-meter={full}
        aria-label={label}
        title={label}
        className={cn(
          iconButtonVariants({ size: "md" }),
          "size-9 max-[899px]:hidden [&_svg]:size-4",
        )}
      >
        <svg aria-hidden viewBox="0 0 16 16" className={cn("-rotate-90", tone(full))}>
          <circle cx="8" cy="8" r="6" fill="none" strokeWidth="2.5" className="stroke-fill-3" />
          <circle
            cx="8"
            cy="8"
            r="6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={`${(length * Math.max(full, 2)) / 100} ${length}`}
          />
        </svg>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={8} className="flex flex-col gap-3 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <PopoverTitle className="text-body font-semibold">{t("chat.context.title")}</PopoverTitle>
          <span
            className={cn(
              "text-subhead tabular-nums",
              full >= NEARLY_FULL ? "text-warning" : "text-ink-2",
            )}
          >
            {t("chat.info.fullValue", { percent: full })}
          </span>
        </div>
        <FullnessBar full={full} label={t("chat.info.full")} />
        {info.contextUsed !== undefined && info.contextMax ? (
          <p className="-mt-1 text-footnote text-ink-2 tabular-nums">
            {t("chat.context.tokens", {
              used: count.format(info.contextUsed),
              max: count.format(info.contextMax),
            })}
          </p>
        ) : null}
        <p className="text-footnote text-pretty text-ink-2">{t("chat.info.fullHint", { name })}</p>
        <div className="flex flex-wrap items-start gap-2">
          <SummarizeNow botId={botId} topic={topic} busy={busy} name={name} />
          <Button
            variant="quiet"
            data-context-new-topic
            onClick={onNewTopic}
            icon={<MessageSquarePlus aria-hidden strokeWidth={1.85} />}
          >
            {t("topics.new")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

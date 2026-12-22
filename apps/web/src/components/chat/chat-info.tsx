import type { AskFirstState, ChatInfo } from "@novogent/api/schemas/chat";
import { fullness, prettyModel } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import type { ReactNode } from "react";

import { useNow } from "@/components/messaging/parts";
import { useFormat } from "@/components/settings/format";

import { FullnessBar, SummarizeNow } from "./context-meter";

interface InfoProps {
  botId: string;
  /** The open topic; the Bot Chat when null. */
  topic: string | null;
  busy: boolean;
  name: string;
  info: ChatInfo;
  askFirst: AskFirstState | null;
  /** Absent for a person who does not manage the Bot. */
  onChangeModel?: (() => void) | undefined;
}

/**
 * What the chat runs on and how full it is, with its cost when the model's service reports it and
 * the prompt cache that makes the next message cheaper while it is warm, and a way to summarize the
 * earlier messages now instead of waiting for the chat to fill up.
 */
export function ChatInfoList({
  botId,
  topic,
  busy,
  name,
  info,
  askFirst,
  onChangeModel,
  className,
}: InfoProps & { className?: string }) {
  const { t, i18n } = useTranslation();
  const full = fullness(info);
  return (
    <dl className={cn("flex flex-col gap-1", className)}>
      <Row label={t("chat.info.model")}>
        <span className="flex items-center justify-between gap-3">
          <span className="break-all">
            {info.model ? prettyModel(info.model) : t("chat.info.unknown")}
          </span>
          {onChangeModel ? (
            <Button variant="accent" size="sm" onClick={onChangeModel}>
              {t("chat.info.change")}
            </Button>
          ) : null}
        </span>
      </Row>
      <Row label={t("chat.info.thinking")}>{t(`chat.thinking.${info.thinking ?? "auto"}`)}</Row>
      <Row label={t("chat.info.full")}>
        {full === null ? (
          t("chat.info.unknown")
        ) : (
          <span className="flex flex-col gap-2">
            <span>{t("chat.info.fullValue", { percent: full })}</span>
            <FullnessBar full={full} label={t("chat.info.full")} />
            <span className="text-footnote text-ink-2">{t("chat.info.fullHint", { name })}</span>
          </span>
        )}
        <span className="mt-2 flex">
          <SummarizeNow botId={botId} topic={topic} busy={busy} name={name} />
        </span>
      </Row>
      <Row label={t("chat.info.cost")}>
        {info.costIncluded ? (
          <Hinted hint={t("chat.info.costIncludedHint")}>{t("chat.info.costIncluded")}</Hinted>
        ) : info.costUsd === undefined ? (
          t("chat.info.costUnknown")
        ) : (
          new Intl.NumberFormat(i18n.language, {
            style: "currency",
            currency: "USD",
            maximumFractionDigits: 4,
          }).format(info.costUsd)
        )}
      </Row>
      <CacheRow info={info} />
      <Row label={t("chat.info.speed")}>
        {info.tokensPerSecond !== undefined && info.tokensPerSecond > 0
          ? t("chat.info.speedValue", {
              value: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(
                info.tokensPerSecond,
              ),
            })
          : t("chat.info.speedUnknown")}
      </Row>
      <Row label={t("chat.info.askFirst")}>
        {askFirst === "on"
          ? t("chat.info.yes")
          : askFirst === "off"
            ? t("chat.info.no")
            : askFirst === "everywhere-off"
              ? t("chat.info.noEverywhere")
              : t("chat.info.unknown")}
      </Row>
    </dl>
  );
}

/** Whether the cached prompt is warm and until when, and how much of the prompt came from it. */
function CacheRow({ info }: { info: ChatInfo }) {
  const { t } = useTranslation();
  const format = useFormat();
  const until = info.cacheWarmUntil;
  const now = useNow(until !== undefined && until > Date.now());
  if (until === undefined && info.cacheHitPercent === undefined)
    return <Row label={t("chat.info.cache")}>{t("chat.info.unknown")}</Row>;
  const warm = until !== undefined && until > now;
  return (
    <Row label={t("chat.info.cache")}>
      <span className="flex flex-col gap-0.5">
        {until === undefined ? null : warm ? (
          <Hinted hint={t("chat.info.cacheWarmHint")}>
            {t("chat.info.cacheWarm", { time: format.time(new Date(until)) })}
          </Hinted>
        ) : (
          <Hinted hint={t("chat.info.cacheColdHint")}>{t("chat.info.cacheCold")}</Hinted>
        )}
        {info.cacheHitPercent === undefined ? null : (
          <span className={until === undefined ? undefined : "text-footnote text-ink-2"}>
            {t("chat.info.cacheHit", { percent: format.percent(info.cacheHitPercent / 100) })}
          </span>
        )}
      </span>
    </Row>
  );
}

/** A value with the line under it that says what it means. */
function Hinted({ hint, children }: { hint: string; children: ReactNode }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span>{children}</span>
      <span className="text-footnote text-pretty text-ink-2">{hint}</span>
    </span>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl bg-fill-1 px-4 py-3 in-[aside]:bg-elevated">
      <dt className="text-footnote text-ink-2">{label}</dt>
      <dd className="text-body">{children}</dd>
    </div>
  );
}

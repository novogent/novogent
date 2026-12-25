import type { ChatInfo } from "@novogent/api/schemas/chat";
import type { MemoryStanding } from "@novogent/api/schemas/missing-parts";
import { useCostlyReply, useMemoryLine, useSummarize } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants, IconButton } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { BrainCog, CircleDollarSign, X } from "lucide-react";
import type { ReactNode } from "react";

import { useBotRights } from "@/components/bot-page/rights";

/** A line over the message box: what it says, what can be done about it, and closing it. */
export function BoxLine({
  icon,
  actions,
  onClose,
  children,
  ...props
}: {
  icon: ReactNode;
  actions?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  "data-box-line": string;
}) {
  const { t } = useTranslation();
  return (
    <div
      {...props}
      className="flex min-h-11 items-start gap-2.5 rounded-2xl bg-elevated py-1 ps-3.5 pe-1.5"
    >
      <span aria-hidden className="mt-2.25 shrink-0 text-ink-2 [&_svg]:size-4.5">
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <p role="status" className="min-w-0 flex-[1_1_14rem] py-2 text-footnote text-pretty">
          {children}
        </p>
        {actions ? <div className="flex flex-wrap items-center gap-1">{actions}</div> : null}
      </div>
      <IconButton size="sm" label={t("chat.above.close")} onClick={onClose}>
        <X aria-hidden />
      </IconButton>
    </div>
  );
}

/**
 * Everything over a chat's message box, in one order: whether the chat is connected, what still runs,
 * one line about the next message, what the Bot stands in, who reads along, and what waits to go.
 * Of the lines only the first shows, so they never pile up; `lines` holds them by urgency, and none
 * shows while the chat is not connected.
 */
export function AboveBox({
  connection,
  running,
  lines,
  tray,
  readers,
  later,
}: {
  connection: ReactNode;
  running: ReactNode;
  lines: readonly (ReactNode | null)[];
  tray: ReactNode;
  readers: ReactNode;
  later: ReactNode;
}) {
  return (
    <>
      {connection}
      {running}
      {connection ? null : (lines.find(Boolean) ?? null)}
      {tray}
      {readers}
      {later}
    </>
  );
}

/** The line that says the Bot works without its memory, or that a silence of it lost something. */
export function useMemoryBoxLine(
  botId: string,
  botName: string,
  standing: MemoryStanding,
): ReactNode | null {
  const { t } = useTranslation();
  const line = useMemoryLine(botId, standing);
  const opens = useBotRights(botId).may("owner");
  if (!line) return null;
  return (
    <BoxLine
      data-box-line="memory"
      icon={<BrainCog strokeWidth={1.85} />}
      onClose={line.close}
      actions={
        opens ? (
          <Link to="/settings/memory" className={buttonVariants({ size: "sm" })}>
            {t("chat.above.memory.open")}
          </Link>
        ) : null
      }
    >
      {t(`chat.above.memory.${line.kind}`, { name: botName })}
    </BoxLine>
  );
}

/** The line that tells a long chat's next reply is expensive, with the two ways around it. */
export function useCostLine({
  chat,
  botId,
  topic,
  info,
  busy,
  onNewTopic,
}: {
  chat: string;
  botId: string;
  topic: string | null;
  info: ChatInfo;
  busy: boolean;
  /** Starts a new topic with what stands in the message box. */
  onNewTopic: () => void;
}): ReactNode | null {
  const { t, i18n } = useTranslation();
  const costly = useCostlyReply(chat, info);
  const summarize = useSummarize(botId, topic);
  // While a reply is written the price of the next one is not known, and nothing can be summarized.
  if (!costly || busy) return null;
  const cost = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD" }).format(
    costly.usd,
  );
  return (
    <BoxLine
      data-box-line="cost"
      icon={<CircleDollarSign strokeWidth={1.85} />}
      onClose={costly.close}
      actions={
        <>
          <Button size="sm" data-cost="topic" onClick={onNewTopic}>
            {t("chat.above.cost.topic")}
          </Button>
          <Button
            size="sm"
            variant="quiet"
            data-cost="summarize"
            busy={summarize.pending}
            onClick={summarize.run}
          >
            {t("chat.above.cost.summarize")}
          </Button>
        </>
      }
    >
      {summarize.failed ? t("chat.info.summarizeFailed") : t("chat.above.cost.line", { cost })}
    </BoxLine>
  );
}

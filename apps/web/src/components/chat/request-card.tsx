import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import { useContext, useEffect, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { AskFrame } from "@/components/for-you/ask-card";
import { orpc } from "@/utils/orpc";

import { SnapshotsContext } from "./restore";

/**
 * A Bot's request that a person answers on their own device (a secret, a code, settings), in the
 * permission card: `what` names it in the app's own words first, then the Bot's reason in its own.
 */
export function RequestFrame({
  botId,
  asker,
  label,
  what,
  reason,
  children,
}: {
  botId: string;
  asker: { name: string; hue: number; meta: string };
  label: string;
  what: ReactNode;
  reason: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <AskFrame
      label={label}
      face={<BotFace botId={botId} hue={asker.hue} size={40} state="waiting" />}
      name={asker.name}
      meta={asker.meta}
      kind="permission"
      text={<h3>{label}</h3>}
      detail={
        <>
          {what}
          <span className="mt-1 block">{t("asks.request.says", { name: asker.name, reason })}</span>
        </>
      }
      className="animate-rise"
    >
      {children}
    </AskFrame>
  );
}

/** The event each kind of request ends in, as the chat's line names it. */
const WAKES = { scans: "scan", secrets: "secret", offers: "settings" } as const;

/**
 * The line in the chat that says how a request ended. It arrives once Hermes has stored the turn
 * that told the Bot, so a card that read its request earlier reads it again then.
 */
export function RequestEndLine({
  request,
  call,
  outcome,
  icon: Icon,
  dimmed,
  children,
}: {
  request: keyof typeof WAKES;
  call: string;
  outcome: string;
  icon: LucideIcon;
  dimmed: boolean;
  children: ReactNode;
}) {
  const chat = useContext(SnapshotsContext);
  const queryClient = useQueryClient();
  const botId = chat?.botId;
  const topic = chat?.topic;
  useEffect(() => {
    if (botId === undefined || topic === undefined) return;
    const input = { botId, topic, callId: call };
    const queryKey = {
      scans: () => orpc.scans.request.queryKey({ input }),
      secrets: () => orpc.secrets.request.queryKey({ input }),
      offers: () => orpc.offers.request.queryKey({ input }),
    }[request]();
    if (queryClient.getQueryState(queryKey)?.status === "success")
      void queryClient.invalidateQueries({ queryKey });
  }, [queryClient, request, botId, topic, call, outcome]);
  return (
    <p
      className={cn(
        "flex items-center justify-center gap-2 text-footnote text-ink-2",
        dimmed && "opacity-40",
      )}
    >
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span className="min-w-0 text-pretty" data-wake={WAKES[request]} data-outcome={outcome}>
        {children}
      </span>
    </p>
  );
}

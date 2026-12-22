import { platformName, type AccessRequestsState, type ShownRequest } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { useBotOf } from "@/components/connections/bot-subpage";
import { BotFace } from "@/components/bot-face";
import { ASK_BUTTON, AskFrame, AskDone } from "@/components/for-you/ask-card";
import { PlatformBadge } from "@/components/messaging/glyph";
import { useMessagingWords } from "@/components/messaging/parts";
import { useRosterWords } from "@/components/roster/words";
import { orpc } from "@/utils/orpc";

/**
 * "Sam wants to message Ada": Allow lets them in with one press and the card turns into a quiet
 * receipt with Undo before it goes; Not now puts it aside for everyone (Hermes has no way to turn
 * one request down, so it runs out on its own within the hour). Roomy, it is the permission card
 * of For you, the Hub and the Bot's messaging page; compact, a row of the people list.
 */
export function RequestCard({
  request,
  access,
  density,
}: {
  request: ShownRequest;
  access: Pick<AccessRequestsState, "allow" | "notNow" | "undo">;
  density: "roomy" | "compact";
}) {
  const { t } = useTranslation();
  const time = useRosterWords().time;
  const { bot, person, values, busy, allow, undo } = useRequestAnswer(request, access);
  const undoButton = (size: "sm" | "md") => (
    <Button
      size={size}
      data-action="take-back"
      busy={busy}
      onClick={() => void undo()}
      className={size === "md" ? ASK_BUTTON : "h-7 text-caption"}
    >
      {t("asks.done.undo")}
    </Button>
  );

  if (density === "compact")
    return <CompactRequest {...{ request, access, busy, allow, undo: undoButton("sm") }} />;

  if (request.allowed)
    return (
      <div data-request={request.requestId}>
        <AskDone
          botId={request.botId}
          hue={bot.hue}
          title={t("messaging.request.youAllowed")}
          line={t("messaging.request.allowed", values)}
          action={undoButton("md")}
          className="animate-rise"
        />
      </div>
    );

  return (
    <div
      data-request={request.requestId}
      aria-label={t("messaging.request.label", values)}
      role="group"
    >
      <AskFrame
        face={
          <span className="relative block">
            <BotFace botId={request.botId} hue={bot.hue} size={40} state="waiting" />
            <span className="absolute -end-1 -bottom-0.5">
              <PlatformBadge platform={request.platform} size={17} />
            </span>
          </span>
        }
        name={person}
        meta={[values.platform, time(request.at, Date.now())].join(" · ")}
        kind="permission"
        text={
          <>
            {t("messaging.request.wants", values)}
            <span className="mt-1 block text-footnote text-ink-2">
              {t("messaging.request.effect", values)}
            </span>
          </>
        }
        actions={
          <>
            <Button
              variant="primary"
              data-allow
              onClick={() => void allow()}
              busy={busy}
              className={cn(ASK_BUTTON, "px-4.5")}
            >
              {t("messaging.request.allow")}
            </Button>
            <Button data-not-now onClick={() => access.notNow(request)} className={ASK_BUTTON}>
              {t("messaging.request.notNow")}
            </Button>
          </>
        }
      />
    </div>
  );
}

/**
 * Who asks and the answers to one request: Allow and Undo with their toasts, and the Bot's
 * people list refreshed after either, since it lists who may write.
 */
export function useRequestAnswer(
  request: ShownRequest,
  access: Pick<AccessRequestsState, "allow" | "undo">,
) {
  const { t } = useTranslation();
  const words = useMessagingWords();
  const bot = useBotOf(request.botId);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const person = words.person(request);
  const refreshPeople = () =>
    void queryClient.invalidateQueries({ queryKey: orpc.messaging.people.key() });
  const values = { person, name: bot.name, platform: platformName(request.platform) };

  const allow = async () => {
    setBusy(true);
    try {
      const result = await access.allow(request);
      if (result === "gone") toast(t("messaging.request.gone", values));
      else refreshPeople();
    } catch (error) {
      const kept = error instanceof ORPCError && error.code === "NOT_KEPT_APART";
      toast.error(
        t(kept ? "messaging.request.notKeptApart" : "messaging.request.allowFailed", values),
      );
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    setBusy(true);
    try {
      await access.undo(request);
      refreshPeople();
      toast(t("messaging.people.removed", values));
    } catch {
      toast.error(t("messaging.people.removeFailed", values));
    } finally {
      setBusy(false);
    }
  };
  return { bot, person, values, busy, allow, undo };
}

/** A request as a row of the people list: the face, who asks, Allow and a cross for Not now. */
function CompactRequest({
  request,
  access,
  busy,
  allow,
  undo,
}: {
  request: ShownRequest;
  access: Pick<AccessRequestsState, "allow" | "notNow">;
  busy: boolean;
  allow: () => Promise<void>;
  undo: ReactNode;
}) {
  const { t } = useTranslation();
  const words = useMessagingWords();
  const bot = useBotOf(request.botId);
  const person = words.person(request);
  const values = { person, name: bot.name, platform: platformName(request.platform) };
  return (
    <div
      data-request={request.requestId}
      aria-label={request.allowed ? undefined : t("messaging.request.label", values)}
      role="group"
      className={cn(
        "relative flex min-h-14 items-center gap-2.5 rounded-2xl p-2.5 transition-colors duration-300",
        request.allowed ? "bg-success-soft" : "bg-elevated shadow-card",
      )}
    >
      <span className="relative flex-none">
        <BotFace
          botId={request.botId}
          hue={bot.hue}
          size={28}
          state={request.allowed ? "done" : "waiting"}
        />
        <span className="absolute -end-1 -bottom-0.5">
          <PlatformBadge platform={request.platform} size={14} />
        </span>
      </span>
      {request.allowed ? (
        <>
          <p
            role="status"
            className="flex min-w-0 flex-1 animate-rise items-center gap-1.5 text-footnote font-medium"
          >
            <Check className="size-4 flex-none text-success" strokeWidth={2.5} aria-hidden />
            <span className="truncate">{t("messaging.request.allowed", values)}</span>
          </p>
          {undo}
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-footnote font-semibold">{person}</span>
            <span className="block truncate text-caption text-ink-2">
              {t("messaging.request.asking", { name: bot.name })}
            </span>
            <span className="mt-0.5 block text-caption text-pretty text-ink-2">
              {t("messaging.request.effect", values)}
            </span>
          </span>
          <Button
            variant="primary"
            size="sm"
            data-allow
            onClick={() => void allow()}
            busy={busy}
            className="h-7 text-caption"
          >
            {t("messaging.request.allow")}
          </Button>
          <IconButton
            size="sm"
            data-not-now
            onClick={() => access.notNow(request)}
            label={t("messaging.request.notNow")}
            className="-me-1"
          >
            <X strokeWidth={2.25} aria-hidden />
          </IconButton>
        </>
      )}
    </div>
  );
}

import { callClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { AudioLines, Phone } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { usePaneId } from "@/components/chat/pane";

import type { BotCall } from "./use-bot-call";

/**
 * The chat header's way into a call, a round button with a phone in the header's look
 * (`className`). While a call is folded back into the chat it becomes a live pill with the time,
 * which returns to the call.
 */
export function CallButton({
  call,
  name,
  className,
}: {
  call: BotCall;
  name: string;
  className: string;
}) {
  const { t } = useTranslation();
  const id = usePaneId("chat-call");
  const ref = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(call.open);
  useEffect(() => {
    // The call was the page while it lasted; hanging up returns the focus to where it began.
    if (wasOpen.current && !call.open && document.activeElement === document.body)
      ref.current?.focus();
    wasOpen.current = call.open;
  }, [call.open]);
  if (call.open && call.state.folded) return <LivePill call={call} />;
  return (
    <button
      ref={ref}
      type="button"
      id={id}
      disabled={call.open}
      onClick={() => call.start()}
      aria-label={t("call.startLabel", { name })}
      title={t("call.startLabel", { name })}
      className={className}
    >
      <Phone aria-hidden strokeWidth={1.85} />
    </button>
  );
}

function LivePill({ call }: { call: BotCall }) {
  const { t } = useTranslation();
  const id = usePaneId("chat-call");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <button
      type="button"
      id={id}
      data-call="live"
      onClick={() => call.fold(false)}
      title={t("call.back")}
      className="pressable inline-flex h-10 shrink-0 animate-pop items-center gap-1.5 rounded-full bg-accent px-3.5 text-footnote font-medium text-accent-ink tabular-nums pointer-coarse:h-11"
    >
      <AudioLines aria-hidden className="size-4" />
      <span className="sr-only">{t("call.back")}</span>
      <span className="hidden min-[400px]:inline">{t("call.onCall")}</span>
      <span>{callClock(now - call.state.startedAt)}</span>
    </button>
  );
}

import type { RingingCall, SettleCallInput } from "@novogent/api/schemas/calls";
import { ringSoftly } from "@novogent/core";
import { useIncomingCalls } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { Phone, PhoneOff } from "lucide-react";
import { Fragment, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { BotFace } from "@/components/bot-face";
import { webVoice } from "@/components/voice/platform";
import { asideWindow, useDesktopCalls } from "@/lib/desktop";
import { useBotNames } from "@/lib/use-bot-names";

/** One tab of the browser plays the tone, however many show the call. */
const TONE_LOCK = "novogent-ring";
/** The desktop app's note opens the app at `#call=<id>` when its Answer was pressed. */
const ANSWERED_HASH = /^#?call=([0-9a-f-]{36})$/;

/**
 * A Bot calling the person, mounted once in the app frame: the server rings every open app, and
 * whichever answers first gets the call. A small chat window stays silent; its company's window rings.
 */
export function IncomingCallLayer() {
  return asideWindow ? null : <IncomingCalls />;
}

function IncomingCalls() {
  const navigate = useNavigate();
  const router = useRouter();
  const botName = useBotNames();
  const { call, busy, heading, reason, settle, stopAsked, answer } = useIncomingCalls(
    useCallback(
      (botId: string, topic: string | null) =>
        navigate({
          to: "/bots/$botId",
          params: { botId },
          search: topic ? { topic } : {},
        }),
      [navigate],
    ),
  );

  const pressed = useRouterState({
    select: ({ location }) => ANSWERED_HASH.exec(location.hash)?.[1] ?? null,
  });
  useEffect(() => {
    if (!pressed) return;
    const { pathname, searchStr } = router.state.location;
    router.history.replace(`${pathname}${searchStr}`);
    void settle(pressed, "answer");
  }, [pressed, router, settle]);

  useDesktopCalls(
    call,
    useCallback((id: string) => void settle(id, "decline"), [settle]),
    useCallback((botId: string) => void stopAsked(botId, botName(botId)), [botName, stopAsked]),
  );
  useTone(call?.id ?? null);

  return (
    <>
      {call ? (
        <Fragment key={call.id}>
          <p role="alert" className="sr-only">
            {[heading, ...reason].join(" ")}
          </p>
          <RingCard call={call} heading={heading} reason={reason} busy={busy} onSettle={answer} />
        </Fragment>
      ) : null}
    </>
  );
}

/** Plays the tone while `id` rings, in one tab of this browser. */
function useTone(id: string | null): void {
  useEffect(() => {
    if (!id) return;
    if (!("locks" in navigator)) return ringSoftly(webVoice);
    const over = new AbortController();
    void navigator.locks
      .request(TONE_LOCK, { ifAvailable: true }, (lock) => {
        if (!lock || over.signal.aborted) return;
        const quiet = ringSoftly(webVoice);
        return new Promise<void>((done) => {
          over.signal.addEventListener("abort", () => {
            quiet();
            done();
          });
        });
      })
      .catch(() => undefined);
    return () => over.abort();
  }, [id]);
}

/** The open modal the page stands behind, which makes everything outside it unreachable. */
const modalInFront = () => [...document.querySelectorAll("dialog:modal")].at(-1) ?? document.body;

/**
 * The ringing card over whatever is on screen. It takes no focus, so a person who is typing goes on
 * typing, and it stays reachable over an open sheet.
 */
function RingCard({
  call,
  heading,
  reason,
  busy,
  onSettle,
}: {
  call: RingingCall;
  heading: string;
  reason: string[];
  busy: boolean;
  onSettle: (as: SettleCallInput["as"]) => void;
}) {
  const { t } = useTranslation();
  const title = useId();
  const words = useId();
  const card = useRef<HTMLElement>(null);
  const [host, setHost] = useState<Element>(modalInFront);

  useEffect(() => {
    const watch = new MutationObserver(() => setHost(modalInFront()));
    watch.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const shown = card.current;
    if (shown && !shown.matches(":popover-open")) shown.showPopover();
  }, [host]);

  return createPortal(
    <section
      ref={card}
      popover="manual"
      id="incoming-call"
      data-call-id={call.id}
      data-why={call.why.kind}
      aria-labelledby={title}
      aria-describedby={words}
      className="fixed inset-x-0 top-[calc(var(--ng-inset-top)+1rem)] bottom-auto m-0 mx-auto w-[calc(100%-2rem)] max-w-100 border-0 bg-transparent p-0 text-ink"
    >
      <div className="animate-pop space-y-4 rounded-2xl bg-elevated p-4 shadow-float">
        <div className="flex items-start gap-3">
          <BotFace botId={call.botId} size={56} state="waiting" />
          <div className="min-w-0 flex-1">
            <h2 id={title} className="text-body font-semibold text-pretty break-words">
              {heading}
            </h2>
            <div id={words} className="mt-0.5 space-y-1 text-subhead text-pretty text-ink-2">
              {reason.map((sentence, index) => (
                <p key={index} className="line-clamp-4 break-words">
                  {sentence}
                </p>
              ))}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button name="decline" size="lg" disabled={busy} onClick={() => onSettle("decline")}>
            <PhoneOff aria-hidden />
            {t("call.incoming.decline")}
          </Button>
          <Button
            name="answer"
            variant="primary"
            size="lg"
            disabled={busy}
            onClick={() => onSettle("answer")}
          >
            <Phone aria-hidden />
            {t("call.incoming.answer")}
          </Button>
        </div>
        {call.why.kind === "own" || call.why.kind === "asked" ? (
          <Button
            name={`stop-${call.why.kind}`}
            variant="quiet"
            className="h-auto min-h-control-md w-full whitespace-normal"
            disabled={busy}
            onClick={() => onSettle("declineAndStop")}
          >
            {t(call.why.kind === "own" ? "call.incoming.stopOwn" : "call.incoming.notAsked")}
          </Button>
        ) : null}
      </div>
    </section>,
    host,
  );
}

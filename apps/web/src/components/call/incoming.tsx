import type { RingingCall, SettleCallInput } from "@novogent/api/schemas/calls";
import { callReason, followLive, type CallTranslate } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { Phone, PhoneOff } from "lucide-react";
import { Fragment, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { asideWindow, useDesktopCalls } from "@/lib/desktop";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

import { putAnswered } from "./answered";
import { ringSoftly } from "./sounds";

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
  const { t } = useTranslation();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const botName = useBotNames();
  const [call, setCall] = useState<RingingCall | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(
    () =>
      followLive(client, (signal) => {
        if (signal.type === "call") setCall(signal.call);
        // The server says it again once the stream is back.
        else if (signal.type === "drop") setCall(null);
      }),
    [],
  );

  const denied = useCallback(
    (name: string) => {
      toast(t("call.incoming.notAskedDone", { name }));
      void queryClient.invalidateQueries({ queryKey: orpc.notifications.key() });
    },
    [queryClient, t],
  );

  const settle = useCallback(
    async (id: string, as: SettleCallInput["as"], unasked?: string) => {
      setBusy(true);
      try {
        const { call: mine } = await client.notifications.settleCall({ id, as });
        setCall((now) => (now?.id === id ? null : now));
        if (unasked) denied(unasked);
        else if (as === "declineAndStop")
          void queryClient.invalidateQueries({ queryKey: orpc.notifications.key() });
        if (as !== "answer") return;
        if (!mine) {
          toast(t("call.incoming.over"));
          return;
        }
        putAnswered(mine);
        await navigate({
          to: "/bots/$botId",
          params: { botId: mine.botId },
          search: mine.topic ? { topic: mine.topic } : {},
        });
      } catch {
        toast(t("call.incoming.failed"));
      } finally {
        setBusy(false);
      }
    },
    [denied, navigate, queryClient, t],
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
    useCallback(
      (botId: string) => {
        client.notifications.setBot({ botId, callsWhenAsked: false }).then(
          () => denied(botName(botId)),
          () => toast(t("call.incoming.failed")),
        );
      },
      [botName, denied, t],
    ),
  );
  useTone(call?.id ?? null);

  const say: CallTranslate = (key, values) => t(key, values ?? {});
  const heading = call ? t("call.incoming.heading", { name: call.botName }) : "";
  const reason = call ? callReason(call.why, say) : [];
  return (
    <>
      {call ? (
        <Fragment key={call.id}>
          <p role="alert" className="sr-only">
            {[heading, ...reason].join(" ")}
          </p>
          <RingCard
            call={call}
            heading={heading}
            reason={reason}
            busy={busy}
            onSettle={(as) =>
              void settle(
                call.id,
                as,
                as === "declineAndStop" && call.why.kind === "asked" ? call.botName : undefined,
              )
            }
          />
        </Fragment>
      ) : null}
    </>
  );
}

/** Plays the tone while `id` rings, in one tab of this browser. */
function useTone(id: string | null): void {
  useEffect(() => {
    if (!id) return;
    if (!("locks" in navigator)) return ringSoftly();
    const over = new AbortController();
    void navigator.locks
      .request(TONE_LOCK, { ifAvailable: true }, (lock) => {
        if (!lock || over.signal.aborted) return;
        const quiet = ringSoftly();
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

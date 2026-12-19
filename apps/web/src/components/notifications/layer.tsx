import { startedWaiting, type RosterState, type WaitingCard } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";

import { noteLanguageOf, shouldOffer, syncDevice, turnOff } from "./device";
import { NotificationOffer, type OfferBot } from "./offer";
import { firstOpening, takeOpening } from "./opening";
import { isOpenMessage, startPresence } from "./presence";

/** A toast about a Bot that needs the person stays this long. */
const TOAST_MS = 5_000;
/** The offer waits this long after a reply lands, so the reply is read first. */
const OFFER_DELAY_MS = 1_200;

/** The Bot whose chat is on screen: `/bots/<id>`, not its page or another screen. */
function chatOnScreen(pathname: string): string | null {
  const match = /^\/bots\/([^/]+)\/?$/.exec(pathname);
  const id = match?.[1] ? decodeURIComponent(match[1]) : null;
  return id && id !== "new" ? id : null;
}

/**
 * Notifications in the app frame, mounted once: keeps this browser signed up, tells the server
 * where the person is and which chat is on screen, opens what a clicked notification is about,
 * shows a toast when another Bot starts needing the person, puts the count of what waits on the
 * app's icon, and offers notifications once, after the first reply lands.
 */
export function NotificationsLayer({ roster }: { roster: RosterState }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const viewing = chatOnScreen(pathname);
  const language = noteLanguageOf(i18n.language);
  const unknownDevice = t("notifications.settings.unknownDevice");

  useEffect(() => {
    void syncDevice(language, unknownDevice);
  }, [language, unknownDevice]);

  useEffect(() => startPresence().setViewing(viewing), [viewing]);
  const replying = roster.rows.some(
    (row) => row.id === viewing && (row.face === "thinking" || row.face === "working"),
  );
  useEffect(() => startPresence().setReplying(replying), [replying]);

  // A clicked notification opens its page in this window, told by the worker or kept for the app
  // to find as it comes to the front; a renewed subscription signs up again.
  useEffect(() => {
    const worker = navigator.serviceWorker;
    if (!worker) return;
    const kept = () => {
      if (document.visibilityState !== "visible") return;
      void takeOpening().then((href) => {
        if (href) router.history.push(href);
      });
    };
    const onMessage = (event: MessageEvent<unknown>) => {
      if (isOpenMessage(event.data)) {
        if (!firstOpening(event.data.id)) return;
        window.focus();
        router.history.push(event.data.href);
      } else if (
        typeof event.data === "object" &&
        event.data !== null &&
        Reflect.get(event.data, "type") === "novogent:resubscribe"
      ) {
        void syncDevice(language, unknownDevice);
      }
    };
    worker.addEventListener("message", onMessage);
    worker.startMessages();
    document.addEventListener("visibilitychange", kept);
    window.addEventListener("pageshow", kept);
    kept();
    return () => {
      worker.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", kept);
      window.removeEventListener("pageshow", kept);
    };
  }, [router, language, unknownDevice]);

  useNeedToasts(roster.waiting, viewing, (card) => {
    const name = card.bot.name;
    const kind = card.need.kind;
    const text =
      kind === "approval"
        ? t("notifications.toast.approval", { name })
        : kind === "question"
          ? t("notifications.toast.question", { name })
          : t("notifications.toast.other", { name });
    toast(text, {
      id: `needs-${card.bot.id}`,
      duration: TOAST_MS,
      icon: <BotFace botId={card.bot.id} hue={hueForBot(card.bot)} size={24} state="waiting" />,
      action: {
        label: t("notifications.toast.view"),
        onClick: () => void navigate({ to: "/bots/$botId", params: { botId: card.bot.id } }),
      },
    });
  });

  useAppBadge(roster.unreadCount + roster.waiting.length);

  const offer = useOffer(roster);
  if (!offer.bot) return null;
  return (
    <NotificationOffer
      bot={offer.bot}
      onLater={offer.later}
      onDone={({ on, state }) => {
        offer.close();
        if (on) return;
        if (state.permission === "denied") toast(t("notifications.settings.blocked"));
        else if (state.problem === "unreachable") toast(t("notifications.settings.unreachable"));
        else if (state.problem === "no-push") toast(t("notifications.settings.noPush"));
      }}
    />
  );
}

/** Calls `announce` for each Bot that starts waiting on the person, other than the one on screen. */
function useNeedToasts(
  waiting: WaitingCard[],
  viewing: string | null,
  announce: (card: WaitingCard) => void,
) {
  const seen = useRef<Set<string> | null>(null);
  const latest = useRef(announce);
  latest.current = announce;
  useEffect(() => {
    const { now, fresh } = startedWaiting(seen.current, waiting, viewing);
    seen.current = now;
    if (document.visibilityState !== "visible") return;
    for (const card of fresh) latest.current(card);
  }, [waiting, viewing]);
}

/** The number on the installed app's icon, where the browser offers one. */
function useAppBadge(count: number) {
  useEffect(() => {
    // The desktop app keeps its own badge from the same roster.
    if (!("setAppBadge" in navigator) || "novogentDesktop" in window) return;
    const done = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge();
    done.catch(() => undefined);
  }, [count]);
}

/** The offer, shown once per visit right after a reply lands, while the browser would still ask. */
function useOffer(roster: RosterState) {
  const [bot, setBot] = useState<OfferBot | null>(null);
  const offered = useRef(false);
  const faces = useRef(new Map<string, string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    const before = faces.current;
    faces.current = new Map(roster.rows.map((row) => [row.id, row.face]));
    if (offered.current || !shouldOffer() || before.size === 0) return;
    const landed = roster.rows.find((row) => row.face === "done" && before.get(row.id) !== "done");
    if (!landed) return;
    offered.current = true;
    // Not cancelled by the next roster change: the rows move on while the reply settles.
    timer.current = setTimeout(() => {
      if (document.visibilityState === "visible" && shouldOffer()) setBot(landed.bot);
      else offered.current = false;
    }, OFFER_DELAY_MS);
  }, [roster.rows]);
  return {
    bot,
    close: () => setBot(null),
    later: () => {
      setBot(null);
      void turnOff();
    },
  };
}

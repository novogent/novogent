import {
  startedWaiting,
  type PresenceTracker,
  type RosterState,
  type WaitingCard,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { useIsTalking } from "@/components/call/answered";

import { currentDevice, noteLanguageOf, shouldOffer, syncDevice, turnOff } from "./device";
import { NotificationOffer, type OfferBot } from "./offer";
import { chatOnScreen, conversationOnScreen, takeOpening } from "./opening";
import { startPresence } from "./presence";

/** A toast about a Bot that needs the person stays this long. */
const TOAST_MS = 5_000;
/** The offer waits this long after a reply lands, so the reply is read first. */
const OFFER_DELAY_MS = 1_200;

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
  const viewing = useRouterState({
    select: ({ location }) => chatOnScreen(location.pathname, location.searchStr),
  });
  const conversation = useRouterState({
    select: ({ location }) => conversationOnScreen(location.pathname, location.searchStr),
  });
  const tracker = useRef<PresenceTracker | null>(null);
  const language = noteLanguageOf(i18n.language);
  const unknownDevice = t("notifications.settings.unknownDevice");

  useEffect(() => {
    void syncDevice(language, unknownDevice);
  }, [language, unknownDevice]);

  useEffect(() => {
    const { presence, stop } = startPresence();
    tracker.current = presence;
    return () => {
      tracker.current = null;
      stop();
    };
  }, []);
  useEffect(() => tracker.current?.setViewing(conversation), [conversation]);
  const replying = roster.rows.some(
    (row) => row.id === viewing && (row.face === "thinking" || row.face === "working"),
  );
  useEffect(() => tracker.current?.setReplying(replying), [replying]);
  const talking = useIsTalking();
  useEffect(() => tracker.current?.setOnCall(talking), [talking]);

  // A clicked notification opens its page in this window, told by the worker or kept for the app
  // to find as it comes to the front; a renewed subscription signs up again.
  useEffect(() => {
    const worker = navigator.serviceWorker;
    if (!worker) return;
    let active = true;
    const open = (fallback?: unknown) => {
      void takeOpening(currentDevice, fallback).then((href) => {
        if (!active || !href) return;
        tracker.current?.touch();
        if (router.state.location.href !== href) router.history.push(href);
      });
    };
    const kept = () => {
      if (document.visibilityState === "visible") open();
    };
    const onMessage = (event: MessageEvent<unknown>) => {
      if (
        event.origin !== window.location.origin ||
        typeof event.data !== "object" ||
        event.data === null
      )
        return;
      const type = Reflect.get(event.data, "type");
      if (type === "novogent:open") {
        open(Reflect.get(event.data, "fallback"));
      } else if (type === "novogent:resubscribe") {
        void syncDevice(language, unknownDevice);
      }
    };
    worker.addEventListener("message", onMessage);
    worker.startMessages();
    document.addEventListener("visibilitychange", kept);
    window.addEventListener("pageshow", kept);
    kept();
    return () => {
      active = false;
      worker.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", kept);
      window.removeEventListener("pageshow", kept);
    };
  }, [router, language, unknownDevice]);

  const ready = roster.status === "ready" && roster.connected;
  useNeedToasts(ready ? roster : null, viewing, (card) => {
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

  useAppBadge(ready ? roster.unreadCount + roster.waiting.length : null);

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
  roster: RosterState | null,
  viewing: string | null,
  announce: (card: WaitingCard) => void,
) {
  const seen = useRef<Set<string> | null>(null);
  const latest = useRef(announce);
  latest.current = announce;
  useEffect(
    () => () => {
      for (const id of seen.current ?? []) toast.dismiss(`needs-${id}`);
    },
    [],
  );
  useEffect(() => {
    const { now, fresh } = startedWaiting(seen.current, roster?.waiting ?? [], viewing);
    // A disconnected machine can temporarily hide an ask. Its return is not another ask.
    for (const row of roster?.rows ?? []) {
      if (row.face === "offline" && seen.current?.has(row.id)) now.add(row.id);
    }
    for (const id of seen.current ?? []) {
      if (!now.has(id)) toast.dismiss(`needs-${id}`);
    }
    seen.current = roster ? now : null;
    if (document.visibilityState !== "visible") return;
    for (const card of fresh) latest.current(card);
  }, [roster, viewing]);
}

/** The number on the installed app's icon, where the browser offers one. */
function useAppBadge(count: number | null) {
  useEffect(
    () => () => {
      if ("clearAppBadge" in navigator && !("novogentDesktop" in window))
        navigator.clearAppBadge().catch(() => undefined);
    },
    [],
  );
  useEffect(() => {
    // The desktop app keeps its own badge from the same roster.
    if (count === null || !("setAppBadge" in navigator) || "novogentDesktop" in window) return;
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

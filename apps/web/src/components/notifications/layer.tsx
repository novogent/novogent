import {
  askStanding,
  chatOnScreen,
  conversationOnScreen,
  groupWaits,
  needNoticeKey,
  useIsTalking,
  type GroupsState,
  type RosterState,
} from "@novogent/core";
import {
  isReplying,
  useNeedNotices,
  useNotificationOffer,
  usePresence,
  usePutOffs,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";

import { currentDevice, noteLanguageOf, shouldOffer, syncDevice, turnOff } from "./device";
import { NotificationOffer } from "./offer";
import { takeOpening } from "./opening";
import { startPresence } from "./presence";

/** A toast about a Bot that needs the person stays this long. */
const TOAST_MS = 5_000;

const inFront = () => document.visibilityState === "visible";

/**
 * Notifications in the app frame, mounted once: keeps this browser signed up, tells the server
 * where the person is and which chat is on screen, opens what a clicked notification is about,
 * shows a toast when another Bot starts needing the person, puts the count of what waits on the
 * app's icon, and offers notifications once, after the first reply lands.
 */
export function NotificationsLayer({
  roster,
  groups,
}: {
  roster: RosterState;
  groups: GroupsState;
}) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const navigate = useNavigate();
  const viewing = useRouterState({
    select: ({ location }) => chatOnScreen(location.pathname, location.searchStr),
  });
  const conversation = useRouterState({
    select: ({ location }) => conversationOnScreen(location.pathname, location.searchStr),
  });
  const language = noteLanguageOf(i18n.language);
  const unknownDevice = t("notifications.settings.unknownDevice");

  useEffect(() => {
    void syncDevice(language, unknownDevice);
  }, [language, unknownDevice]);

  const tracker = usePresence(startPresence, {
    conversation,
    replying: isReplying(roster.rows, viewing),
    onCall: useIsTalking(),
  });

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
  }, [router, tracker, language, unknownDevice]);

  const ready = roster.status === "ready" && roster.connected;
  useNeedNotices(ready ? roster : null, conversation, {
    inFront,
    dismiss: (waited) => void toast.dismiss(`needs-${waited}`),
    announce: (need) =>
      void toast(t(needNoticeKey(need), { name: need.bot.name }), {
        id: `needs-${need.conversation}`,
        duration: TOAST_MS,
        icon: <BotFace botId={need.bot.id} hue={hueForBot(need.bot)} size={24} state="waiting" />,
        action: {
          label: t("notifications.toast.view"),
          onClick: () =>
            void navigate({
              to: "/bots/$botId",
              params: { botId: need.bot.id },
              ...(need.topic ? { search: { topic: need.topic } } : {}),
            }),
        },
      }),
  });

  // What the person put off counts again once it is back.
  const asking = [...roster.waiting, ...groupWaits(groups.groups, roster.rows)];
  const waiting = usePutOffs().split(asking, askStanding).here.length;
  useAppBadge(ready ? roster.unreadCount + waiting : null);

  const offer = useNotificationOffer(roster.rows, shouldOffer, inFront);
  if (!offer.bot) return null;
  return (
    <NotificationOffer
      bot={offer.bot}
      onLater={() => {
        offer.close();
        void turnOff();
      }}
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

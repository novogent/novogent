import { spokenLog } from "@novogent/core";
import { useBotCall as useSharedBotCall } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { useEffect, useRef } from "react";

import { useShell } from "@/components/shell/shell-context";
import { webVoice } from "@/components/voice/platform";
import { deviceStorage } from "@/lib/device-storage";
import { usePageHold } from "@/lib/page-hold";

/** Call actions Chromium's media session offers that the DOM types do not list yet. */
type CallAction = MediaSessionAction | "hangup" | "togglemicrophone";

/** Sets a media session action; a browser that does not know the action refuses it, and that is fine. */
function setAction(session: MediaSession, action: CallAction, handler: (() => void) | null): void {
  try {
    // The method takes any action name the browser knows and throws for the others.
    Reflect.apply(session.setActionHandler, session, [action, handler]);
  } catch {
    // Not offered here.
  }
}

/** The messages said on a call, marked on this device. */
export const spoken = spokenLog(typeof window === "undefined" ? null : deviceStorage());

/**
 * A call with one Bot in the browser: the shared call on the browser's microphone and speaker, the
 * page held open while it runs, and the system's media controls.
 */
export function useBotCall({
  name,
  ...options
}: Pick<Parameters<typeof useSharedBotCall>[0], "botId" | "topic" | "chat" | "entries"> & {
  /** The Bot's name, for the system's media controls. */
  name: string;
}) {
  const { t } = useTranslation();
  const { speechLanguage } = useShell();
  const call = useSharedBotCall({
    ...options,
    platform: webVoice,
    language: speechLanguage.spoken,
    spoken,
  });
  const { end, state } = call;
  usePageHold(call.open);

  // Out of sight (another tab, a hidden window, a locked screen) the system's media controls name
  // the call and can mute or end it.
  const muted = state.muted;
  const latest = useRef({ end, mute: call.mute, muted });
  latest.current = { end, mute: call.mute, muted };
  useEffect(() => {
    const session = "mediaSession" in navigator ? navigator.mediaSession : null;
    if (!session || !call.open || typeof MediaMetadata === "undefined") return;
    session.metadata = new MediaMetadata({
      title: t("call.heading", { name }),
      artist: t("app.name"),
    });
    setAction(session, "hangup", () => latest.current.end());
    setAction(session, "togglemicrophone", () => latest.current.mute(!latest.current.muted));
    return () => {
      setAction(session, "hangup", null);
      setAction(session, "togglemicrophone", null);
      session.metadata = null;
    };
  }, [call.open, name, t]);
  useEffect(() => {
    if (!call.open || !("mediaSession" in navigator)) return;
    void navigator.mediaSession.setMicrophoneActive?.(!muted)?.catch(() => undefined);
  }, [call.open, muted]);

  return call;
}

export type BotCall = ReturnType<typeof useBotCall>;

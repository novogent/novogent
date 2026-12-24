import { spokenLog } from "@novogent/core";
import { useBotCall as useSharedBotCall } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { Platform } from "react-native";
import { RecordingNotificationManager } from "react-native-audio-api";

import { useShell } from "@/components/shell/shell-context";
import { useVoicePlatform } from "@/lib/audio";
import { resumeSound, useInterrupted } from "@/lib/audio-session";
import { useSession } from "@/lib/session";
import { useUploadClient } from "@/lib/upload";

const AWAKE = "call";

/**
 * A call with one Bot on the phone: the shared call on the phone's microphone and speaker, the
 * screen kept awake while it runs, on hold while another call has the sound, and on Android the
 * notification that lets the microphone go on under a locked screen.
 */
export function useBotCall({
  name,
  ...options
}: Pick<Parameters<typeof useSharedBotCall>[0], "botId" | "topic" | "chat" | "entries"> & {
  /** The Bot's name, for the notification. */
  name: string;
}) {
  const { storage } = useSession();
  // The words themselves never reach the phone's storage, so the marks last until the app closes.
  const spoken = useMemo(() => spokenLog(storage), [storage]);
  const call = useSharedBotCall({
    ...options,
    platform: useVoicePlatform(),
    language: useShell().spoken,
    spoken,
    client: useUploadClient(),
  });
  const { open, mute, state } = call;
  useAwake(open);
  const interrupted = useInterrupted() && open;

  // Another call holds the sound: the microphone waits muted, and opens again only if this did it.
  const [held, setHeld] = useState(false);
  const followInterruption = useEffectEvent((away: boolean) => {
    if (away && !state.muted) {
      setHeld(true);
      mute(true);
    } else if (!away && held) {
      setHeld(false);
      if (open) mute(false);
    }
  });
  useEffect(() => followInterruption(interrupted), [interrupted]);

  useNotification(call, name);
  return {
    ...call,
    spoken,
    /** Another app has the phone's sound; `resume` takes it back. */
    interrupted,
    resume: () => void resumeSound(),
  };
}

export type BotCall = ReturnType<typeof useBotCall>;

function useAwake(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    void activateKeepAwakeAsync(AWAKE).catch(() => undefined);
    return () => void deactivateKeepAwake(AWAKE).catch(() => undefined);
  }, [on]);
}

/** Android stops an app's microphone in the background unless such a notification stands. */
function useNotification(
  {
    open,
    state,
    mute,
    end,
  }: Pick<ReturnType<typeof useSharedBotCall>, "open" | "state" | "mute" | "end">,
  name: string,
): void {
  const { t } = useTranslation();
  const { muted, phase, startedAt } = state;
  // Android refuses it before the microphone is allowed, and only a call that hears has got there.
  const [heard, setHeard] = useState<number | null>(null);
  if (open && phase === "listening" && heard !== startedAt) setHeard(startedAt);
  const on = Platform.OS === "android" && open && heard === startedAt;
  const setMuted = useEffectEvent(mute);
  const hangUp = useEffectEvent(end);

  useEffect(() => {
    if (!on) return;
    const heardFrom = [
      RecordingNotificationManager.addEventListener("recordingNotificationPause", () =>
        setMuted(true),
      ),
      RecordingNotificationManager.addEventListener("recordingNotificationResume", () =>
        setMuted(false),
      ),
      RecordingNotificationManager.addEventListener("recordingNotificationStop", () => hangUp()),
    ];
    return () => {
      for (const each of heardFrom) each.remove();
      void RecordingNotificationManager.hide().catch(() => undefined);
    };
  }, [on]);
  useEffect(() => {
    if (!on) return;
    // Without it the call goes on while the app is in front.
    void RecordingNotificationManager.show({
      title: t("call.heading", { name }),
      contentText: t(muted ? "call.status.muted" : "call.onCall"),
      paused: muted,
      pauseActionTitle: t("call.mute"),
      resumeActionTitle: t("phone.voice.resume"),
      stopActionTitle: t("call.end"),
      showStopAction: true,
      usesChronometer: true,
    }).catch(() => undefined);
  }, [on, muted, name, t]);
}

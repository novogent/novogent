import { Meter } from "@novogent/core";
import { useEffect, useState } from "react";

/** Browsers lend the microphone only to secure pages (https, or this computer). */
export const micAvailable = (): boolean =>
  typeof window !== "undefined" &&
  window.isSecureContext &&
  typeof navigator.mediaDevices?.getUserMedia === "function";

/** What a call and dictation ask the microphone for: one voice, cleaned of the room and the speaker. */
export const VOICE_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
};

/** How long a call may connect before an open question for the microphone is named, in ms. */
const ASKING_AFTER = 1500;

/**
 * Whether the browser waits for the person to allow the microphone while `connecting`. The browser
 * asks in its own frame, away from the call, and waits without end.
 */
export function useAskingMicrophone(connecting: boolean): boolean {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!connecting) return;
    let permission: PermissionStatus | null = null;
    let gone = false;
    const read = () => setAsking(permission?.state === "prompt");
    const timer = setTimeout(() => {
      // Where a browser does not know this permission by name, the call only says that it connects.
      navigator.permissions?.query({ name: "microphone" }).then(
        (found) => {
          if (gone) return;
          permission = found;
          found.addEventListener("change", read);
          read();
        },
        () => undefined,
      );
    }, ASKING_AFTER);
    return () => {
      gone = true;
      clearTimeout(timer);
      permission?.removeEventListener("change", read);
      setAsking(false);
    };
  }, [connecting]);
  return asking;
}

/** A Web Audio context, at `rate` where the browser takes one, or null where it has none. */
export function newAudioContext(rate?: number): AudioContext | null {
  try {
    return rate ? new AudioContext({ sampleRate: rate }) : new AudioContext();
  } catch {
    return rate ? newAudioContext() : null;
  }
}

/** How loud `stream` is, 0 to 1, read without playing it. */
export function listenTo(stream: MediaStream): { level: () => number; close: () => void } {
  const context = newAudioContext();
  if (!context) return { level: () => 0, close: () => undefined };
  const analyser = context.createAnalyser();
  const meter = new Meter({ createAnalyser: () => analyser, destination: analyser }, true);
  context.createMediaStreamSource(stream).connect(analyser);
  return {
    level: () => meter.level(),
    close: () => void context.close().catch(() => undefined),
  };
}

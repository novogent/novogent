import { Meter } from "@novogent/core";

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

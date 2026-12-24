import { pauseVoiceNotes, stopReading } from "@novogent/core";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { AudioManager, type SystemOptions } from "react-native-audio-api";

// The phone has one audio session for the whole app. Whoever plays or records holds it with what it
// needs, and the most demanding hold decides how the phone sounds; without any, the session goes and
// another app's music comes back.

/** From the least demanding to the most: a soft tone, a voice played aloud, a recording, a call. */
const USES = ["tone", "aloud", "record", "call"] as const;
export type SoundUse = (typeof USES)[number];

const TALK = ["defaultToSpeaker", "allowBluetoothHFP", "allowBluetoothA2DP"] as const;

const IOS: Record<SoundUse, SystemOptions["ios"]> = {
  // A phone on silent stays silent, and music goes on under a tone.
  tone: { category: "ambient", mode: "default", options: [] },
  // The person pressed play, so it sounds on a silent phone too.
  aloud: { category: "playback", mode: "default", options: [], notifyOthersOnDeactivation: true },
  record: {
    category: "playAndRecord",
    mode: "default",
    options: [...TALK],
    allowHaptics: true,
    notifyOthersOnDeactivation: true,
  },
  call: {
    category: "playAndRecord",
    mode: "voiceChat",
    options: [...TALK],
    allowHaptics: true,
    notifyOthersOnDeactivation: true,
  },
};

/** Android gives an app its call mode from version 12 on; before that a call plays as media. */
export const CALL_MODE = Platform.OS === "android" && Platform.Version >= 31;
/** What a person hears and speaks through instead of the phone's own speaker. */
const HEADSET = /headset|headphones|sco|usb|hearing/i;

const holds = new Map<object, SoundUse>();
let current: SoundUse | null = null;
let work: Promise<void> = Promise.resolve();
let watching = false;

const strongest = (): SoundUse | null =>
  USES.findLast((use) => [...holds.values()].includes(use)) ?? null;

/** In a call the speaker talks, unless the person wears something for it. */
async function androidRoute(): Promise<"speaker" | "systemDefault"> {
  const { availableOutputs } = await AudioManager.getDevicesInfo();
  return availableOutputs.some(({ category }) => HEADSET.test(category))
    ? "systemDefault"
    : "speaker";
}

async function configure(use: SoundUse): Promise<void> {
  AudioManager.setSystemOptions({
    ios: IOS[use],
    android:
      use === "call" && CALL_MODE
        ? { mode: "inCommunication", communicationDevice: await androidRoute() }
        : {},
  });
  await AudioManager.setAudioSessionActivity(true);
}

async function settle(): Promise<void> {
  const next = strongest();
  if (next === current) return;
  const before = current;
  current = next;
  if (next !== "call" && next !== "record") setInterrupted(false);
  // Leaving a call gives Android its own mode and route back.
  if (next === null || before === "call") await AudioManager.setAudioSessionActivity(false);
  if (next) await configure(next);
}

const queue = (step: () => Promise<void>): Promise<void> => {
  // A session another app holds back is no reason to fail: the microphone or player says so itself.
  work = work.then(step).catch(() => undefined);
  return work;
};

/** Holds the session for `use`; resolves `ready` once the phone is set for it. */
export function holdSound(use: SoundUse): { ready: Promise<void>; release: () => void } {
  watch();
  const mine = {};
  holds.set(mine, use);
  return {
    ready: queue(settle),
    release: () => {
      if (holds.delete(mine)) void queue(settle);
    },
  };
}

/** Whether a call holds the session now. */
export const inCallMode = (): boolean => strongest() === "call";

/** Sets the phone for the current use again, after a library of its own changed the route. */
export function assertRoute(): void {
  void queue(async () => {
    if (current) await configure(current);
  });
}

// Another app's call or alarm takes the sound away; it comes back by itself or on a press.
let interrupted = false;
const listeners = new Set<() => void>();
/** What has to start again after an interruption: contexts and microphones. */
const revivals = new Set<() => Promise<unknown>>();

function setInterrupted(next: boolean): void {
  if (interrupted === next) return;
  interrupted = next;
  for (const listener of listeners) listener();
}

/** Runs `revive` after each interruption, until the returned function is called. */
export function onRevive(revive: () => Promise<unknown>): () => void {
  revivals.add(revive);
  return () => void revivals.delete(revive);
}

/** Takes the sound back after an interruption; it stays interrupted while the phone refuses. */
export async function resumeSound(): Promise<void> {
  try {
    if (current) await configure(current);
    await Promise.all([...revivals].map((revive) => revive()));
    setInterrupted(false);
  } catch {
    setInterrupted(true);
  }
}

/** Listens for the phone's own calls and for headphones, once in the app's life. */
function watch(): void {
  if (watching) return;
  watching = true;
  AudioManager.observeAudioInterruptions(true);
  AudioManager.addSystemEventListener("interruption", ({ type, shouldResume }) => {
    if (type === "began") {
      stopReading();
      pauseVoiceNotes();
      if (current === "call" || current === "record") setInterrupted(true);
    } else if (shouldResume || !interrupted) void resumeSound();
  });
  AudioManager.addSystemEventListener("routeChange", ({ reason }) => {
    if (reason === "OldDeviceUnavailable" && current === "aloud") {
      // Pulled headphones never make the phone read on through its speaker.
      stopReading();
      pauseVoiceNotes();
    }
    const swapped = reason === "NewDeviceAvailable" || reason === "OldDeviceUnavailable";
    if (current === "call" && CALL_MODE && swapped)
      void queue(async () => AudioManager.setCommunicationDevice(await androidRoute()));
  });
}

/** Whether another app took the sound of a call or a recording under way. */
export const useInterrupted = (): boolean =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => interrupted,
  );

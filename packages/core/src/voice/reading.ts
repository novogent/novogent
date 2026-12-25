import { useSyncExternalStore } from "react";

import { fileRefKey } from "@novogent/api/schemas/file-ref";
import type { CallProblem } from "./call.ts";
import type { SoundContext, VoicePlatform } from "./platform.ts";
import { VoicePlayer } from "./voice-player.ts";
import { VoiceWire } from "./voice-wire.ts";

// One reply reads at a time, in the whole app: starting another, or a call, stops the one before.
let reading: { id: string; player: VoicePlayer; wire: VoiceWire } | null = null;
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};

// Made inside a tap for a reply that is read later, when no tap is there to start the sound.
let ready: SoundContext | null = null;

/** Gets the speaker ready inside a tap, for the next `readAloud`, however much later it comes. */
export function readyToRead(platform: VoicePlatform): void {
  if (ready) return;
  ready = platform.soundContext({ aloud: true });
  void ready?.resume().catch(() => undefined);
}

/** Lets go of a speaker made ready that nothing will be read through. */
export function dropReady(): void {
  void ready?.close().catch(() => undefined);
  ready = null;
}

/** Stops whatever reply is being read aloud. */
export function stopReading(): void {
  if (!reading) return;
  reading.player.close();
  reading.wire.close();
  reading = null;
  changed();
}

/**
 * Reads `sentences` in the Bot's voice. Call it inside the tap, or after a tap called
 * `readyToRead`: phones only play what a tap started.
 */
export function readAloud(
  platform: VoicePlatform,
  botId: string,
  id: string,
  sentences: string[],
  onProblem: (problem: CallProblem) => void,
): void {
  stopReading();
  pauseVoiceNotes();
  const wire = new VoiceWire(botId, platform);
  const player = new VoicePlayer(wire, platform, { aloud: true, context: ready });
  ready = null;
  player.onIdle = () => {
    if (reading?.player === player) stopReading();
  };
  player.onProblem = (problem) => {
    if (reading?.player !== player) return;
    stopReading();
    onProblem(problem);
  };
  reading = { id, player, wire };
  changed();
  for (const sentence of sentences) player.say(sentence);
}

/** Whether the text called `id` is being read aloud now. */
export const useIsReading = (id: string): boolean =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => reading?.id === id,
    () => false,
  );

/** A voice note's player, as the rule of one sound at a time needs it. */
export interface NotePlayer {
  pause(): void;
}

// One voice note plays at a time in the whole app: starting one pauses the one before.
let playing: NotePlayer | null = null;

/** Pauses whatever voice note is playing, before a call or Read aloud takes the speaker. */
export function pauseVoiceNotes(): void {
  playing?.pause();
  playing = null;
}

/** Makes `note` the one sound of the app; call it as it starts to play. */
export function claimSpeaker(note: NotePlayer): void {
  stopReading();
  if (playing && playing !== note) playing.pause();
  playing = note;
}

/** The note is gone and holds the speaker no more. */
export function leaveSpeaker(note: NotePlayer | null): void {
  if (playing === note) playing = null;
}

/** Bars a voice note draws; how many have played shows how far it is. */
export const NOTE_BARS = 26;

/** The same bar heights, 0 to 1, for the same recording on every render and every device. */
export function voiceNoteBars(path: string): number[] {
  let seed = 0;
  for (const char of fileRefKey(path)) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  return Array.from({ length: NOTE_BARS }, (_, index) => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const wave = 0.5 + 0.5 * Math.sin(index / 2.2);
    return 0.25 + 0.75 * (0.6 * wave + 0.4 * ((seed >>> 16) / 65535));
  });
}

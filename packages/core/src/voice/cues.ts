import type { SoundContext, VoicePlatform } from "./platform.ts";

type Note = { at: number; hz: number; length: number; gain: number };

/** The cues a call plays, each a few soft sine notes: no recorded sound ships with Novogent. */
const CUES = {
  /** It can hear you: two notes going up. */
  listening: [
    { at: 0, hz: 660, length: 0.12, gain: 0.07 },
    { at: 0.1, hz: 880, length: 0.18, gain: 0.07 },
  ],
  /** The call ended: the same two notes coming down. */
  ended: [
    { at: 0, hz: 880, length: 0.12, gain: 0.07 },
    { at: 0.1, hz: 587, length: 0.22, gain: 0.07 },
  ],
  /** The Bot needs the person on screen: two low knocks. */
  knock: [
    { at: 0, hz: 220, length: 0.07, gain: 0.12 },
    { at: 0.14, hz: 220, length: 0.07, gain: 0.12 },
  ],
} satisfies Record<string, Note[]>;

export type Cue = keyof typeof CUES;

/** A Bot calls: a low third going up, twice, then a rest. */
const RING: Note[] = [
  { at: 0, hz: 440, length: 0.45, gain: 0.05 },
  { at: 0.22, hz: 554, length: 0.6, gain: 0.05 },
  { at: 1.1, hz: 440, length: 0.45, gain: 0.05 },
  { at: 1.32, hz: 554, length: 0.6, gain: 0.05 },
];
const RING_EVERY_MS = 3_600;

/**
 * Rings softly until the returned function is called. A web page the person has not touched yet
 * may not play sound: there it stays silent, and starts if the browser allows it while it still rings.
 */
export function ringSoftly(platform: VoicePlatform): () => void {
  const context = platform.soundContext();
  if (!context) return () => undefined;
  const ring = () => {
    if (context.state === "running") for (const note of RING) playNote(context, note);
  };
  // Never awaited: without a press on the page the browser leaves it open.
  void context.resume().then(ring, () => undefined);
  const timer = setInterval(ring, RING_EVERY_MS);
  return () => {
    clearInterval(timer);
    void context.close().catch(() => undefined);
  };
}

function playNote(context: SoundContext, { at, hz, length, gain }: Note): void {
  const start = context.currentTime + at;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = hz;
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(gain, start + 0.015);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
  oscillator.connect(envelope);
  envelope.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + length + 0.02);
}

/** Plays a call's cues on one context, made inside the tap that starts the call. */
export class CallSounds {
  private readonly context: SoundContext | null;
  private pulse: ReturnType<typeof setInterval> | null = null;

  constructor(platform: VoicePlatform) {
    this.context = platform.soundContext();
  }

  play(cue: Cue): void {
    for (const note of CUES[cue]) this.note(note);
  }

  /** A soft pulse while the call connects, until `quiet`. */
  connecting(): void {
    this.quiet();
    const beat = () => this.note({ at: 0, hz: 523, length: 0.28, gain: 0.04 });
    beat();
    this.pulse = setInterval(beat, 1100);
  }

  quiet(): void {
    if (this.pulse) clearInterval(this.pulse);
    this.pulse = null;
  }

  close(): void {
    this.quiet();
    // Let a last cue finish before the context goes.
    setTimeout(() => void this.context?.close().catch(() => undefined), 600);
  }

  private note(note: Note): void {
    const context = this.context;
    if (!context || context.state === "closed") return;
    void context.resume().catch(() => undefined);
    playNote(context, note);
  }
}

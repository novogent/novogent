import type { CallMouth, CallProblem } from "@novogent/core";

import { Meter, newAudioContext } from "./audio";
import type { SpeechSink, VoiceWire } from "./voice-wire";

/** Audio starts this far ahead of now, so the first blocks of a sentence never stutter. */
const LEAD_S = 0.08;

interface Sentence {
  id: number;
  text: string;
  rate: number;
  /** When its audio starts and ends on the context's clock, once any of it is scheduled. */
  startAt: number | null;
  endAt: number;
  /** Every block of it has arrived (or it failed). */
  made: boolean;
  decoding: number;
}

/** What the platform's audio session should be, where the browser lets a page say. */
type AudioSessionType = "auto" | "playback" | "play-and-record";

function setAudioSession(type: AudioSessionType): void {
  const session: unknown = Reflect.get(navigator, "audioSession");
  if (session && typeof session === "object" && "type" in session)
    Reflect.set(session, "type", type);
}

/**
 * Says sentences one after another in a Bot's voice as their audio arrives over the voice socket,
 * each scheduled on one Web Audio clock right after the one before. Made inside the tap that
 * starts it, so phones let it play. `playback` asks a phone to play it even on silent, for reading
 * aloud; a call's audio session stays the microphone's.
 */
export class VoicePlayer implements CallMouth, SpeechSink {
  private readonly wire: VoiceWire;
  private readonly context: AudioContext | null;
  private readonly meter: Meter | null;
  private next = 0;
  private queue: Sentence[] = [];
  private playhead = 0;
  private readonly sources = new Set<AudioBufferSourceNode>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private begun: number | null = null;
  /** The sentence being heard now and how long it lasts, in seconds, for captions. */
  current: { text: string; duration: number } | null = null;
  onStart?: ((sentence: string) => void) | undefined;
  onIdle?: (() => void) | undefined;
  onProblem?: ((problem: CallProblem) => void) | undefined;

  constructor(wire: VoiceWire, options: { playback?: boolean } = {}) {
    this.wire = wire;
    wire.sink = this;
    if (options.playback) setAudioSession("playback");
    this.context = newAudioContext();
    this.meter = this.context ? new Meter(this.context) : null;
    void this.context?.resume().catch(() => undefined);
  }

  get busy(): boolean {
    return this.queue.length > 0;
  }

  /** Seconds into the sentence being heard. */
  get position(): number {
    const sentence = this.queue[0];
    if (!this.context || sentence?.startAt == null) return 0;
    return Math.max(0, this.context.currentTime - sentence.startAt);
  }

  /** The Bot's voice level now, 0 to 1, for a picture that moves with it. */
  level(): number {
    return this.meter?.level() ?? 0;
  }

  say(text: string): void {
    if (!this.context) {
      this.onProblem?.("notSpoken");
      return;
    }
    const id = ++this.next;
    this.queue.push({ id, text, rate: 0, startAt: null, endAt: 0, made: false, decoding: 0 });
    this.wire.say(id, text);
  }

  stop(): void {
    this.queue = [];
    this.wire.hush();
    for (const source of this.sources) {
      source.onended = null;
      source.stop();
    }
    this.sources.clear();
    this.playhead = 0;
    this.current = null;
    this.begun = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Lets the audio go for good; the wire is its owner's to close. */
  close(): void {
    this.stop();
    void this.context?.close().catch(() => undefined);
  }

  start(id: number, rate: number): void {
    const sentence = this.find(id);
    if (sentence) sentence.rate = rate;
  }

  pcm(id: number, bytes: ArrayBuffer): void {
    const sentence = this.find(id);
    const context = this.context;
    if (!sentence || !context || sentence.rate <= 0 || bytes.byteLength < 2) return;
    const view = new DataView(bytes);
    const count = Math.floor(bytes.byteLength / 2);
    const buffer = context.createBuffer(1, count, sentence.rate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < count; i++) channel[i] = view.getInt16(i * 2, true) / 0x8000;
    this.schedule(sentence, buffer);
  }

  clip(id: number, _mime: string, bytes: ArrayBuffer): void {
    const sentence = this.find(id);
    const context = this.context;
    if (!sentence || !context) return;
    sentence.decoding += 1;
    context.decodeAudioData(bytes.slice(0)).then(
      (buffer) => {
        sentence.decoding -= 1;
        if (this.find(id)) this.schedule(sentence, buffer);
        this.review();
      },
      () => {
        sentence.decoding -= 1;
        this.review();
      },
    );
  }

  said(id: number): void {
    const sentence = this.find(id);
    if (!sentence) return;
    sentence.made = true;
    this.review();
  }

  unsaid(id: number, notSetUp: boolean): void {
    const sentence = this.find(id);
    if (!sentence) return;
    sentence.made = true;
    this.onProblem?.(notSetUp ? "notSetUp" : "notSpoken");
    this.review();
  }

  private find(id: number): Sentence | undefined {
    return this.queue.find((sentence) => sentence.id === id);
  }

  private schedule(sentence: Sentence, buffer: AudioBuffer): void {
    const context = this.context;
    if (!context || !this.meter) return;
    const at = Math.max(
      context.currentTime + (sentence.startAt === null ? LEAD_S : 0),
      this.playhead,
    );
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.meter.node);
    source.onended = () => this.sources.delete(source);
    source.start(at);
    this.sources.add(source);
    sentence.startAt ??= at;
    this.playhead = at + buffer.duration;
    sentence.endAt = this.playhead;
    this.review();
  }

  /** Moves on from sentences heard to their end, and wakes when the next one starts or ends. */
  private review(): void {
    const context = this.context;
    if (!context) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const now = context.currentTime;
    for (;;) {
      const head = this.queue[0];
      if (!head) break;
      if (head.startAt !== null && head.startAt <= now && this.begun !== head.id) {
        this.begun = head.id;
        this.current = { text: head.text, duration: Math.max(0.1, head.endAt - head.startAt) };
        this.onStart?.(head.text);
      }
      if (this.begun === head.id && this.current) {
        this.current.duration = Math.max(0.1, head.endAt - (head.startAt ?? now));
      }
      const over = head.made && head.decoding === 0 && (head.startAt === null || head.endAt <= now);
      if (!over) break;
      this.queue.shift();
      if (this.begun === head.id) this.current = null;
      if (this.queue.length === 0) {
        this.playhead = 0;
        this.begun = null;
        this.onIdle?.();
        return;
      }
    }
    const head = this.queue[0];
    if (!head || head.startAt === null) return;
    // Past the end of what arrived, the next block or `said` wakes it instead.
    const wake = this.begun === head.id ? head.endAt : head.startAt;
    if (wake <= now) return;
    this.timer = setTimeout(() => this.review(), (wake - now) * 1000 + 10);
  }
}

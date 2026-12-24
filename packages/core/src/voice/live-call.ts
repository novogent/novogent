import type { LiveEngine } from "@novogent/api/schemas/voice";
import type { TimelineEntry } from "../chat/timeline.ts";
import type { CallProblem } from "./call.ts";
import { spokenLines, type SpokenLine } from "./context.ts";
import type { LiveLine } from "./live/line.ts";
import { LIVE_ENGINES } from "./live/voice-live-engines.ts";
import {
  toLiveHistory,
  type LiveHistoryMessage,
  type LiveTranscriptFragment,
  type VoiceLiveDelegationOptions,
  type VoiceLiveTransport,
} from "./live/voice-live.ts";
import { isMicError } from "./problems.ts";
import type { CallEar, CallMouth, EarEvents } from "./use-call.ts";

/** Quiet after the person stops before their words, handed to nobody, are let go. */
const SETTLE_MS = 1500;
/** Quiet after the voice stops before it counts as done talking. */
const IDLE_MS = 600;
/** How often the person's level is read, as often as a screen draws. */
const LEVEL_MS = 16;
/** How much of the spoken exchange the call keeps; a turn carries what fits Hermes's budget. */
const EXCHANGE_LINES = 40;
/** What the voice is told once the Bot's answer is said, so "how far along?" is answered right. */
const FINISHED_NOTE = "The task is finished and its result was said to the user.";

/** The live voice would not start: not the microphone, the engine (no key, a refusal, the line). */
export class LiveFailed extends Error {
  override name = "LiveFailed";
}

const squash = (text: string) => text.replace(/\s+/g, " ").trim();

/** The chat so far as a live session's opening history, so the voice knows what was said. */
export function liveHistory(entries: TimelineEntry[]): LiveHistoryMessage[] {
  return toLiveHistory(
    spokenLines(entries).map((line) => ({
      role: line.who === "person" ? "user" : "assistant",
      text: line.text,
    })),
  );
}

/**
 * A call on a live voice engine. The vendor's model hears the person and talks with them, and hands
 * every request to the Bot as a spoken turn; the Bot's answer goes back to it to say word for word.
 * It is the call's ear and its mouth at once, and the call's captions are what the voice says.
 */
export class LiveCall implements CallMouth {
  readonly live = true;
  /** The caption is the voice's own transcript, so every word of it is lit at once. */
  readonly position = 0;
  readonly current = null;
  onStart?: ((sentence: string) => void) | undefined;
  onIdle?: (() => void) | undefined;
  onProblem?: ((problem: CallProblem) => void) | undefined;

  private readonly transport: VoiceLiveTransport;
  private readonly history: LiveHistoryMessage[];
  private events: EarEvents | null = null;
  /** The spoken exchange, newest last, one line per turn of either side. */
  private exchange: SpokenLine[] = [];
  /** Where on the call's clock the last hand-off took the person's words up to. */
  private handedUpTo = 0;
  /** The person's words since the last hand-off, shown while they talk. */
  private saying = "";
  private hearing = false;
  private relaying = false;
  private caption = "";
  private captionItem: string | undefined;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private levelTimer: ReturnType<typeof setInterval> | null = null;
  private muted = false;
  private closed = false;

  constructor(engine: LiveEngine, line: LiveLine, history: LiveHistoryMessage[]) {
    this.history = history;
    this.transport = LIVE_ENGINES[engine].create(
      {
        onDelegation: (_id, context, options) => this.handOver(context, options),
        onError: (_message, fatal) => {
          if (fatal && !this.closed) this.onProblem?.("liveFailed");
        },
        onClosed: () => {
          if (!this.closed) this.onProblem?.("liveFailed");
        },
        onTranscript: (fragment) => this.heard(fragment),
        onUserHearing: (text) => this.showSaying(text),
        onUserSpeaking: (speaking) => (speaking ? this.personSpeaks() : this.personStops()),
        onSpeakingChange: (speaking) => this.voiceSpeaks(speaking),
        onMicOpen: (level) => this.meterMicrophone(level),
      },
      line,
    );
  }

  /** The call's ear: the engine opens the microphone itself and decides when the person is done. */
  ear(events: EarEvents): CallEar {
    this.events = events;
    return {
      open: () =>
        this.transport.start(this.history).catch((error: unknown) => {
          throw isMicError(error) ? error : new LiveFailed(String(error));
        }),
      setMode: () => undefined,
      setMuted: (muted) => {
        this.muted = muted;
        this.transport.setMuted(muted);
      },
      finish: () => undefined,
      close: () => this.close(),
    };
  }

  get busy(): boolean {
    return this.relaying;
  }

  /** How loud the voice plays now, 0 to 1. */
  level(): number {
    return this.transport.outputLevel();
  }

  say(sentence: string): void {
    this.relaying = true;
    this.transport.speak(this.transport.activeDelegationId, sentence);
  }

  stop(): void {
    this.transport.dropQueuedSpeech?.();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.clearTimers();
    this.transport.close();
  }

  private handOver(context: LiveTranscriptFragment[], options?: VoiceLiveDelegationOptions): void {
    const action = options?.action ?? "ask";
    if (action === "cancel") {
      this.events?.cancel();
      return;
    }
    if (action === "aside") return;
    const fresh = context.filter((f) => f.speaker === "user" && f.startMs >= this.handedUpTo);
    this.handedUpTo = Math.max(this.handedUpTo, ...context.map((f) => f.endMs + 1));
    const text = squash(fresh.map((f) => f.text).join("")) || squash(options?.request ?? "");
    this.saying = "";
    this.hearing = false;
    if (this.settleTimer !== null) clearTimeout(this.settleTimer);
    const exchange = this.exchange.flatMap((line) =>
      squash(line.text) ? [{ who: line.who, text: squash(line.text) }] : [],
    );
    if (text) this.events?.words(text, exchange, options?.request);
  }

  private heard(fragment: LiveTranscriptFragment): void {
    const who = fragment.speaker === "user" ? "person" : "bot";
    const last = this.exchange.at(-1);
    if (last?.who === who) last.text += fragment.text;
    else this.exchange.push({ who, text: fragment.text });
    if (this.exchange.length > EXCHANGE_LINES) this.exchange.splice(0, EXCHANGE_LINES / 2);
    if (fragment.speaker === "user") {
      if (!this.hearing) this.personSpeaks();
      this.showSaying(this.saying + fragment.text);
      return;
    }
    if (fragment.item !== this.captionItem) {
      this.captionItem = fragment.item;
      this.caption = "";
    }
    this.caption += fragment.text;
    const caption = squash(this.caption);
    if (caption) this.onStart?.(caption);
  }

  private showSaying(text: string): void {
    this.saying = text;
    const words = squash(text);
    if (words) this.events?.partial(words);
  }

  private personSpeaks(): void {
    if (this.muted || this.closed) return;
    if (this.settleTimer !== null) clearTimeout(this.settleTimer);
    if (this.hearing) return;
    this.hearing = true;
    this.events?.speech();
  }

  private personStops(): void {
    if (this.settleTimer !== null) clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null;
      if (!this.hearing) return;
      this.hearing = false;
      this.saying = "";
      this.events?.nothing();
    }, SETTLE_MS);
  }

  private voiceSpeaks(speaking: boolean): void {
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    if (speaking) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      this.caption = "";
      this.captionItem = undefined;
      if (this.relaying) {
        this.relaying = false;
        this.transport.think(this.transport.activeDelegationId, FINISHED_NOTE);
      }
      this.onIdle?.();
    }, IDLE_MS);
  }

  private meterMicrophone(level: () => number): void {
    if (this.closed) return;
    if (this.levelTimer) clearInterval(this.levelTimer);
    this.levelTimer = setInterval(() => this.events?.level(this.muted ? 0 : level()), LEVEL_MS);
  }

  private clearTimers(): void {
    if (this.settleTimer !== null) clearTimeout(this.settleTimer);
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    if (this.levelTimer !== null) clearInterval(this.levelTimer);
    this.settleTimer = null;
    this.idleTimer = null;
    this.levelTimer = null;
  }
}

import type { SpeechLanguage } from "@novogent/api/schemas/appearance";
import { voiceSocketOutSchema, type VoiceSocketIn } from "@novogent/api/schemas/voice";
import { SPEECH_RATE, type LiveHearing } from "@novogent/core";

import { SERVER_URL } from "@/lib/server-url";

/** How long a finished turn's words may take before its recording is heard instead. */
const HEARD_WITHIN_MS = 8_000;

/** Where the sentences a wire was asked to say arrive. */
export interface SpeechSink {
  /** Sentence `id` begins: 16-bit mono PCM at `rate` follows. */
  start: (id: number, rate: number) => void;
  pcm: (id: number, bytes: ArrayBuffer) => void;
  /** Sentence `id` came whole, as encoded audio of type `mime`. */
  clip: (id: number, mime: string, bytes: ArrayBuffer) => void;
  said: (id: number) => void;
  unsaid: (id: number, notSetUp: boolean) => void;
}

interface Hearing {
  turn: number;
  partial: (text: string) => void;
  settle: (words: string | null) => void;
  heardSome: boolean;
  settled: boolean;
}

const nothingHeard: LiveHearing = {
  push: () => {},
  end: async () => null,
  drop: () => {},
};

function socketUrl(botId: string): string {
  const base = new URL(SERVER_URL);
  base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  base.pathname = `${base.pathname.replace(/\/$/, "")}/voice/${encodeURIComponent(botId)}`;
  return base.toString();
}

/**
 * One Bot's voice socket on the server: a turn heard live and sentences said in the Bot's voice.
 * It opens when first needed and again after the line drops; whatever was under way when it
 * dropped settles as not heard (the recording goes instead) or not said.
 */
export class VoiceWire {
  private readonly botId: string;
  private socket: WebSocket | null = null;
  private outbox: (string | Uint8Array<ArrayBuffer>)[] = [];
  private turns = 0;
  private hearing: Hearing | null = null;
  /** The Bot's speech-to-text has no live wire: turns go as recordings for the rest of the call. */
  private deaf = false;
  private saying = new Set<number>();
  private binaryFor: { id: number; mime: string | null } | null = null;
  sink: SpeechSink | null = null;

  constructor(
    botId: string,
    private readonly disconnected?: () => void,
  ) {
    this.botId = botId;
    // A vendor call still needs the company's live session and an authorized Bot binding.
    if (disconnected) this.open();
  }

  /** Hears one turn live in `language`; its PCM follows through `push`. */
  listen(language: SpeechLanguage, partial: (text: string) => void): LiveHearing {
    this.settleHearing(null);
    if (this.deaf) return nothingHeard;
    const turn = ++this.turns;
    let settle: (words: string | null) => void = () => {};
    const words = new Promise<string | null>((resolve) => {
      settle = resolve;
    });
    const hearing: Hearing = {
      turn,
      partial,
      heardSome: false,
      settled: false,
      settle: (value) => {
        if (hearing.settled) return;
        hearing.settled = true;
        if (this.hearing === hearing) this.hearing = null;
        settle(value);
      },
    };
    this.hearing = hearing;
    this.send({ type: "listen", turn, rate: SPEECH_RATE, language });
    return {
      push: (pcm) => {
        if (!hearing.settled) this.send(pcm);
      },
      end: () => {
        if (!hearing.settled) {
          this.send({ type: "done", turn });
          const timer = setTimeout(() => hearing.settle(null), HEARD_WITHIN_MS);
          void words.then(() => clearTimeout(timer));
        }
        return words;
      },
      drop: () => {
        if (hearing.settled) return;
        this.send({ type: "drop", turn });
        hearing.settle(null);
      },
    };
  }

  /** Asks for sentence `id` in the Bot's voice; sentences arrive in the order asked. */
  say(id: number, text: string): void {
    this.saying.add(id);
    this.send({ type: "say", id, text });
  }

  /** Stops every sentence asked for. */
  hush(): void {
    if (this.saying.size === 0) return;
    this.saying.clear();
    this.binaryFor = null;
    this.send({ type: "hush" });
  }

  close(): void {
    this.settleHearing(null);
    this.saying.clear();
    this.binaryFor = null;
    this.outbox = [];
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onclose = null;
      socket.close(1000);
    }
  }

  private send(frame: VoiceSocketIn | Uint8Array<ArrayBuffer>): void {
    const data = frame instanceof Uint8Array ? frame : JSON.stringify(frame);
    const socket = this.open();
    if (socket.readyState === WebSocket.OPEN) socket.send(data);
    else this.outbox.push(data);
  }

  private open(): WebSocket {
    const live = this.socket;
    if (live && (live.readyState === WebSocket.OPEN || live.readyState === WebSocket.CONNECTING))
      return live;
    const socket = new WebSocket(socketUrl(this.botId));
    socket.binaryType = "arraybuffer";
    socket.onopen = () => {
      if (this.socket !== socket) return;
      for (const data of this.outbox.splice(0)) socket.send(data);
    };
    socket.onmessage = (message: MessageEvent<ArrayBuffer | string>) => {
      if (this.socket === socket) this.receive(message.data);
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.binaryFor = null;
      this.outbox = [];
      this.disconnected?.();
      this.settleHearing(null);
      const lost = [...this.saying];
      this.saying.clear();
      for (const id of lost) this.sink?.unsaid(id, false);
    };
    this.socket = socket;
    return socket;
  }

  private receive(data: ArrayBuffer | string): void {
    if (typeof data !== "string") {
      const target = this.binaryFor;
      if (!target || !this.saying.has(target.id)) return;
      if (target.mime) this.sink?.clip(target.id, target.mime, data);
      else this.sink?.pcm(target.id, data);
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch {
      return;
    }
    const frame = voiceSocketOutSchema.safeParse(parsed);
    if (!frame.success) return;
    const message = frame.data;
    const hearing = this.hearing;
    switch (message.type) {
      case "partial":
        if (hearing?.turn !== message.turn) return;
        hearing.heardSome = true;
        hearing.partial(message.text);
        return;
      case "heard":
        if (hearing?.turn === message.turn) hearing.settle(message.text);
        return;
      case "unheard":
        if (hearing?.turn !== message.turn) return;
        // Refused before a word: the Bot's speech-to-text has no live wire at all.
        if (!hearing.heardSome) this.deaf = true;
        hearing.settle(null);
        return;
      case "start":
        if (!this.saying.has(message.id)) return;
        this.binaryFor = { id: message.id, mime: null };
        this.sink?.start(message.id, message.rate);
        return;
      case "clip":
        if (!this.saying.has(message.id)) return;
        this.binaryFor = { id: message.id, mime: message.mime };
        return;
      case "said":
        if (!this.saying.delete(message.id)) return;
        this.binaryFor = null;
        this.sink?.said(message.id);
        return;
      case "unsaid":
        if (!this.saying.delete(message.id)) return;
        this.binaryFor = null;
        this.sink?.unsaid(message.id, message.notSetUp);
        return;
    }
  }

  private settleHearing(words: string | null): void {
    this.hearing?.settle(words);
    this.hearing = null;
  }
}

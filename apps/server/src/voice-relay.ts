import { profileName } from "@novogent/api/company/identity";
import { botIdSchema } from "@novogent/api/schemas/bots";
import {
  hermesLanguage,
  VOICE_CLOSE,
  voiceSocketInSchema,
  type VoiceSocketOut,
} from "@novogent/api/schemas/voice";
import { audio, voiceStream, type HermesHub } from "@novogent/hermes";
import type { RawData, WebSocket } from "ws";

import { hermes } from "./services";
import { socketRoute, watchSocket, type SocketPerson } from "./sockets";

// A Bot's voice for a page, on `/voice/<botId>`: a person's turn heard live while they say it, and
// the Bot's sentences said as their audio is made. A browser can never reach Hermes, so the server
// holds both of Hermes's sockets and passes audio through; nothing is kept.

/** Sentences made at once; a reply's later sentences wait their turn. */
const MAKING_AHEAD = 3;

/** The voice socket, under `/voice/<botId>`. */
export const voiceRoute = socketRoute({
  prefix: "/voice/",
  parse: (rest) => {
    const botId = botIdSchema.safeParse(rest);
    return botId.success ? botId.data : null;
  },
  serve: (browser, botId, person) => relay(browser, botId, person),
});

type Out = VoiceSocketOut | Uint8Array;

interface Turn {
  id: number;
  hearing: voiceStream.Listening | null;
  /** Blocks that arrived before Hermes's socket opened. */
  waiting: Uint8Array[];
  done: boolean;
}

interface Sentence {
  id: number;
  text: string;
  /** What goes to the browser for it, in order, once it is the sentence being said. */
  out: Out[];
  finished: boolean;
  stop: (() => void) | null;
  started: boolean;
}

function relay(browser: WebSocket, botId: string, person: SocketPerson): void {
  const hub = hermes(botId);
  let closed = false;
  let unwatch = () => {};
  const send = (frame: Out) => {
    if (closed || browser.readyState !== browser.OPEN) return;
    if (frame instanceof Uint8Array) browser.send(frame, { binary: true });
    else browser.send(JSON.stringify(frame));
  };

  let turn: Turn | null = null;

  const listen = (id: number, rate: number, language: string | null) => {
    turn?.hearing?.cancel();
    const mine: Turn = { id, hearing: null, waiting: [], done: false };
    turn = mine;
    const current = () => turn === mine && !closed;
    void hub
      .then((open) =>
        voiceStream.listen(open.api, profileName(open, botId), language, rate, {
          partial: (text) => current() && send({ type: "partial", turn: id, text }),
          final: (text) => current() && send({ type: "heard", turn: id, text }),
          unheard: () => current() && send({ type: "unheard", turn: id }),
        }),
      )
      .then(
        (hearing) => {
          if (!current()) return hearing.cancel();
          mine.hearing = hearing;
          for (const block of mine.waiting.splice(0)) hearing.push(block);
          if (mine.done) hearing.end();
        },
        () => current() && send({ type: "unheard", turn: id }),
      );
  };

  // The Bot's sentences, said strictly in the order asked, each made as soon as there is room.
  let sentences: Sentence[] = [];
  const pump = () => {
    while (sentences[0]) {
      const head = sentences[0];
      for (const frame of head.out.splice(0)) send(frame);
      if (!head.finished) break;
      sentences.shift();
    }
    for (const sentence of sentences.slice(0, MAKING_AHEAD)) {
      if (!sentence.started) make(sentence);
    }
  };
  const settle = (sentence: Sentence, ...frames: Out[]) => {
    if (sentence.finished) return;
    sentence.out.push(...frames);
    sentence.finished = true;
    pump();
  };
  // Hermes's speak-stream answers raw PCM; where it cannot (a provider whose audio it has no
  // decoder for), the sentence is made whole and goes as one clip the page decodes itself.
  const clip = async (open: HermesHub, sentence: Sentence) => {
    try {
      const speech = await audio.speak(open, profileName(open, botId), sentence.text);
      settle(sentence, { type: "clip", id: sentence.id, mime: speech.mime }, speech.bytes, {
        type: "said",
        id: sentence.id,
      });
    } catch (error) {
      settle(sentence, {
        type: "unsaid",
        id: sentence.id,
        notSetUp: error instanceof audio.VoiceNotSetUp,
      });
    }
  };
  const make = (sentence: Sentence) => {
    sentence.started = true;
    const { id } = sentence;
    void hub.then(
      async (open) => {
        if (sentence.finished || closed) return;
        sentence.stop = await voiceStream.speak(open.api, profileName(open, botId), sentence.text, {
          start: (rate) => {
            sentence.out.push({ type: "start", id, rate });
            pump();
          },
          audio: (pcm) => {
            sentence.out.push(pcm);
            pump();
          },
          end: () => settle(sentence, { type: "said", id }),
          failed: () => {
            // Part of it was said already: the rest is lost, not said twice.
            if (
              sentence.out.some((frame) => !(frame instanceof Uint8Array) && frame.type === "start")
            )
              settle(sentence, { type: "said", id });
            else if (!sentence.finished && !closed) void clip(open, sentence);
          },
        });
        if (sentence.finished || closed) sentence.stop();
      },
      () => settle(sentence, { type: "unsaid", id, notSetUp: false }),
    );
  };
  const hush = () => {
    for (const sentence of sentences) {
      sentence.finished = true;
      sentence.stop?.();
    }
    sentences = [];
  };

  const end = (code?: number) => {
    if (closed) return;
    closed = true;
    unwatch();
    turn?.hearing?.cancel();
    turn = null;
    hush();
    if (code !== undefined && browser.readyState === browser.OPEN) browser.close(code);
  };

  browser.on("message", (data: RawData, binary: boolean) => {
    if (binary) {
      const block = bytesOf(data);
      if (!turn || turn.done) return;
      if (turn.hearing) turn.hearing.push(block);
      else turn.waiting.push(block);
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(String(data));
    } catch {
      return end(1003);
    }
    const frame = voiceSocketInSchema.safeParse(parsed);
    if (!frame.success) return end(1003);
    const message = frame.data;
    switch (message.type) {
      case "listen":
        return listen(message.turn, message.rate, hermesLanguage(message.language));
      case "done":
        if (turn?.id !== message.turn) return;
        turn.done = true;
        turn.hearing?.end();
        return;
      case "drop":
        if (turn?.id !== message.turn) return;
        turn.hearing?.cancel();
        turn = null;
        return;
      case "say":
        sentences.push({
          id: message.id,
          text: message.text,
          out: [],
          finished: false,
          stop: null,
          started: false,
        });
        return pump();
      case "hush":
        return hush();
    }
  });
  browser.on("close", () => end());
  browser.on("error", () => end());

  unwatch = watchSocket(browser, person, {
    signedOut: () => end(VOICE_CLOSE.signedOut),
    gone: () => {
      end();
      browser.terminate();
    },
  });
}

function bytesOf(data: RawData): Uint8Array {
  if (Array.isArray(data)) return Buffer.concat(data);
  return data instanceof ArrayBuffer ? new Uint8Array(data) : data;
}

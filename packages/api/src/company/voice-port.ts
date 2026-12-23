import { audio, voiceStream, type HermesHub, type SpeechWord } from "@novogent/hermes";

import { hermesLanguage, MAX_RECORDING_BYTES, type VoiceSocketOut } from "../schemas/voice";
import type { MediaPort, MediaSink } from "./media";

/** Sentences made at once; a reply's later sentences wait their turn. */
const MAKING_AHEAD = 3;
type Out = VoiceSocketOut | Uint8Array;

interface Turn {
  id: number;
  hearing: voiceStream.Listening | null;
  /** Blocks that arrived before Hermes's socket opened. */
  waiting: Uint8Array[];
  size: number;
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
  audible: boolean;
}

export function voicePort(
  open: HermesHub,
  profile: string,
  sink: MediaSink,
  words: readonly SpeechWord[],
): MediaPort {
  let closed = false;
  const send = (frame: Out) => {
    if (!closed) sink.send(frame);
  };
  let turn: Turn | null = null;

  const listen = (id: number, rate: number, language: string | null) => {
    turn?.hearing?.cancel();
    const mine: Turn = { id, hearing: null, waiting: [], size: 0, done: false };
    turn = mine;
    const current = () => turn === mine && !closed;
    void voiceStream
      .listen(open.api, profile, { language, words }, rate, {
        partial: (text) => current() && send({ type: "partial", turn: id, text }),
        final: (text) => current() && send({ type: "heard", turn: id, text }),
        unheard: () => current() && send({ type: "unheard", turn: id }),
      })
      .then(
        (hearing) => {
          if (!current()) return hearing.cancel();
          mine.hearing = hearing;
          for (const block of mine.waiting.splice(0)) hearing.push(block);
          mine.size = 0;
          if (mine.done) hearing.end();
        },
        () => {
          if (current()) {
            turn = null;
            send({ type: "unheard", turn: id });
          }
        },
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
  const clip = async (sentence: Sentence) => {
    try {
      const speech = await audio.speak(open, profile, sentence.text);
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
    void (async () => {
      if (sentence.finished || closed) return;
      sentence.stop = await voiceStream.speak(open.api, profile, sentence.text, {
        start: (rate) => {
          if (sentence.finished || closed) return;
          sentence.audible = true;
          sentence.out.push({ type: "start", id, rate });
          pump();
        },
        audio: (pcm) => {
          if (sentence.finished || closed) return;
          sentence.out.push(pcm);
          pump();
        },
        end: () => settle(sentence, { type: "said", id }),
        failed: () => {
          // Part of it was said already: the rest is lost, not said twice.
          if (sentence.audible) settle(sentence, { type: "said", id });
          else if (!sentence.finished && !closed) void clip(sentence);
        },
      });
      if (sentence.finished || closed) sentence.stop();
    })().catch(() => settle(sentence, { type: "unsaid", id, notSetUp: false }));
  };
  const hush = () => {
    for (const sentence of sentences) {
      sentence.finished = true;
      sentence.stop?.();
    }
    sentences = [];
  };
  return {
    close() {
      if (closed) return;
      closed = true;
      turn?.hearing?.cancel();
      turn = null;
      hush();
    },
    write(message) {
      if (closed) return;
      if (message instanceof Uint8Array) {
        const block = message;
        if (!turn || turn.done) return;
        if (turn.hearing) turn.hearing.push(block);
        else {
          turn.size += block.byteLength;
          if (turn.size > MAX_RECORDING_BYTES) return sink.end(1009);
          turn.waiting.push(block);
        }
        return;
      }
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
          if (sentences.length >= 256) return sink.end(1009);
          sentences.push({
            id: message.id,
            text: message.text,
            out: [],
            finished: false,
            stop: null,
            started: false,
            audible: false,
          });
          return pump();
        case "hush":
          return hush();
      }
    },
  };
}

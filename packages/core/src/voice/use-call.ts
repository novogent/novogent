import type { AppRouterClient } from "@novogent/api/routers/index";
import type { SpeechLanguage } from "@novogent/api/schemas/appearance";
import { useCallback, useEffect, useReducer, useRef } from "react";

import type { ChatState, LiveTurn } from "../chat.ts";
import type { BotChat } from "../react/use-bot-chat.ts";
import type { TimelineEntry } from "../chat/timeline.ts";
import {
  callReducer,
  ENDED_MS,
  initialCallState,
  listenModeFor,
  PARTING_MS,
  type CallProblem,
  type CallState,
} from "./call.ts";
import { liveVoiceContext, type SpokenLine, voiceContext } from "./context.ts";
import { voiceProblem } from "./problems.ts";
import { hangsUp, languageMark, SentenceCutter } from "./spoken.ts";
import type { ListenMode } from "./turns.ts";

/** What the microphone tells the call. */
export interface EarEvents {
  /** The person's level, 0 to 1, many times a second. */
  level: (level: number) => void;
  speech: () => void;
  /**
   * The turn in progress as raw 16 kHz 16-bit mono PCM, block by block from just before speech
   * started (after `speech` or `barge`), so it can be heard while the person says it.
   */
  audio: (pcm: Uint8Array<ArrayBuffer>) => void;
  /** A finished turn as a WAV recording. */
  turn: (wav: Uint8Array<ArrayBuffer>) => void;
  nothing: () => void;
  barge: () => void;
  /** The words of the turn so far, from an ear that hears them itself (a live voice). */
  partial: (text: string) => void;
  /**
   * A live voice handed the person's turn over as words, with what was said on the call (oldest
   * first) and the request as the voice restated it, so the Bot gets it without a recording.
   */
  words: (text: string, exchange: SpokenLine[], request?: string) => void;
  /** A live voice heard the person ask to stop the Bot's work. */
  cancel: () => void;
}

/** The platform's microphone for a call: one stream for the whole call, cut into turns. */
export interface CallEar {
  /** Asks for the microphone; rejects with the platform's error when it is refused. */
  open: () => Promise<void>;
  setMode: (mode: ListenMode) => void;
  setMuted: (muted: boolean) => void;
  /** Ends the person's turn now. */
  finish: () => void;
  close: () => void;
}

/** One turn heard live, word by word, while the person says it. */
export interface LiveHearing {
  /** A block of the turn as 16 kHz 16-bit mono PCM. */
  push: (pcm: Uint8Array<ArrayBuffer>) => void;
  /** The turn is over: its words, or null when it could not be heard live and the recording must be. */
  end: () => Promise<string | null>;
  /** The turn was nothing, or the call moved on. */
  drop: () => void;
}

/** The platform's voice: says sentences one after another through the Bot's voice in Hermes. */
export interface CallMouth {
  say: (sentence: string) => void;
  stop: () => void;
  readonly busy: boolean;
  onStart?: ((sentence: string) => void) | undefined;
  onIdle?: (() => void) | undefined;
  onProblem?: ((problem: CallProblem) => void) | undefined;
  /**
   * A live voice that also talks on its own while the Bot works: when it goes quiet before the
   * reply is done, the call shows the Bot working, not a sentence.
   */
  readonly live?: boolean;
}

export interface UseCallOptions {
  client: AppRouterClient;
  botId: string;
  /** The topic the call happens in; none for the Bot Chat. */
  topic?: string | null;
  /** The chat the call happens in: the reply is followed from its live turn. */
  chat: Pick<BotChat, "turn" | "settled" | "ended" | "state" | "audience">;
  /** The thread, for the recent conversation a spoken turn carries. */
  entries: TimelineEntry[];
  /** "the link" in the person's language, said for a bare address. */
  linkWord: string;
  /** The language the call starts hearing the person in. */
  language: SpeechLanguage;
  /** Made inside the tap that starts the call: phones only start audio a tap starts. */
  makeEar: (events: EarEvents) => CallEar;
  makeMouth: (disconnected: () => void) => CallMouth;
  /** Hears a turn live in `language`, telling the words so far to `partial`. */
  listen: (language: SpeechLanguage, partial: (text: string) => void) => LiveHearing;
  /** Hears a finished turn's recording, where it could not be heard live. */
  transcribe: (wav: Uint8Array<ArrayBuffer>, language: SpeechLanguage) => Promise<string>;
  /** The platform's microphone error in the person's terms. */
  micProblem: (error: unknown) => CallProblem;
  /** A turn the person said went to the Bot. */
  onSpoken?: (text: string, at: number) => void;
  /** The call is over and its surface can go. */
  onEnded?: () => void;
}

export interface Call {
  state: CallState;
  /** True from `start` until the call has ended and folded away. */
  open: boolean;
  /** `opening` is what the Bot says first, once the call can hear the person: why it called. */
  start: (opening?: string) => void;
  /** Starts the call over on the line it is on, for a client that changed how it talks. */
  restart: () => void;
  /** The person hangs up. */
  end: () => void;
  mute: (muted: boolean) => void;
  fold: (folded: boolean) => void;
  /** Hears the person in another language from their next turn on. */
  setLanguage: (language: SpeechLanguage) => void;
  /** The person is done talking, whatever the level says. */
  finishTurn: () => void;
  /** Asks for the microphone again after it was refused or failed. */
  retry: () => void;
  /** The person's level for a meter, read without re-rendering the call. */
  level: () => number;
  onLevel: (listener: () => void) => () => void;
}

interface Following {
  /** The live turn that was running when the turn was sent (a stopped one), if any. */
  before: number | null;
  /** The turn that had just ended then, so an earlier reply is never taken for this one. */
  settledBefore: number | null;
  endedBefore: ChatState["ended"];
  /** The reply's own turn, once it started. */
  startedAt: number | null;
  cutter: SentenceCutter;
  done: boolean;
  goodbye: boolean;
  /** The reply's language mark was read. */
  moved: boolean;
}

const textOf = (turn: LiveTurn) =>
  turn.parts.flatMap((part) => (part.kind === "text" ? [part.text] : [])).join("\n");

/**
 * A call with a Bot for any React client. The platform brings the microphone, the voice and the
 * transcription; the call sends each turn through `bots.send` as a spoken turn, follows the reply
 * in the Bot Chat and says it sentence by sentence, and hangs up after the Bot's goodbye.
 */
export function useCall(options: UseCallOptions): Call {
  const [state, dispatch] = useReducer(callReducer, initialCallState);
  const opts = useRef(options);
  opts.current = options;
  const stateRef = useRef(state);
  stateRef.current = state;
  const ear = useRef<CallEar | null>(null);
  const mouth = useRef<CallMouth | null>(null);
  const live = useRef<LiveHearing | null>(null);
  const following = useRef<Following | null>(null);
  const openRef = useRef(false);
  const lease = useRef<{ botId: string; id: string } | null>(null);
  const run = useRef(0);
  const opening = useRef<{ text: string; said: boolean } | null>(null);
  const sentences = useRef(0);
  const levelNow = useRef(0);
  const listeners = useRef(new Set<() => void>());
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  const warm = useCallback((active: boolean) => {
    const target = lease.current;
    if (!target) return;
    void opts.current.client.voice
      .warm({ botId: target.botId, lease: target.id, active })
      .catch(() => undefined);
  }, []);

  const release = useCallback(() => {
    run.current += 1;
    following.current = null;
    ear.current?.close();
    ear.current = null;
    live.current?.drop();
    live.current = null;
    mouth.current?.stop();
    mouth.current = null;
    warm(false);
    lease.current = null;
    levelNow.current = 0;
    for (const listener of listeners.current) listener();
  }, [warm]);

  const close = useCallback(() => {
    release();
    openRef.current = false;
    rerender();
    opts.current.onEnded?.();
  }, [release]);

  const send = useCallback(async (text: string, mine: number, spoken?: string) => {
    const { client, botId, topic, chat, entries } = opts.current;
    following.current = {
      before: chat.turn?.startedAt ?? null,
      settledBefore: chat.settled?.startedAt ?? null,
      endedBefore: chat.ended,
      startedAt: null,
      cutter: new SentenceCutter(opts.current.linkWord),
      done: false,
      goodbye: false,
      moved: false,
    };
    const interrupted = stateRef.current.interrupted;
    dispatch({ type: "sent" });
    opts.current.onSpoken?.(text, Date.now());
    try {
      await client.bots.send({
        botId,
        topic,
        text,
        ...(chat.audience === null ? {} : { audience: chat.audience }),
        voice: {
          context:
            spoken ?? voiceContext(entries, stateRef.current.language, opening.current?.text),
          ...(interrupted ? { interrupted: true } : {}),
        },
      });
    } catch {
      if (mine !== run.current) return;
      following.current = null;
      dispatch({ type: "problem", problem: "notSent" });
      dispatch({ type: "quiet" });
    }
  }, []);

  const heard = useCallback(
    async (wav: Uint8Array<ArrayBuffer>, mine: number) => {
      dispatch({ type: "heard" });
      const hearing = live.current;
      live.current = null;
      let text = "";
      try {
        const words = hearing ? await hearing.end() : null;
        if (mine !== run.current) return;
        text = (words ?? (await opts.current.transcribe(wav, stateRef.current.language))).trim();
      } catch (error) {
        if (mine !== run.current) return;
        dispatch({ type: "problem", problem: voiceProblem(error, "notHeard") });
      }
      if (mine !== run.current) return;
      dispatch({ type: "transcribed", text });
      if (text) await send(text, mine);
    },
    [send],
  );

  const end = useCallback(() => {
    if (!openRef.current) return;
    dispatch({ type: "hangUp", at: Date.now() });
    close();
  }, [close]);

  const ready = useCallback(() => {
    dispatch({ type: "ready" });
    const first = opening.current;
    if (!first || first.said) return;
    first.said = true;
    mouth.current?.say(first.text);
  }, []);

  const begin = useCallback(() => {
    if (openRef.current) return;
    release();
    const mine = run.current;
    openRef.current = true;
    sentences.current = 0;
    dispatch({ type: "start", at: Date.now(), language: opts.current.language });
    lease.current = {
      botId: opts.current.botId,
      id: `novogent-call-${Math.random().toString(36).slice(2, 12)}`,
    };
    warm(true);
    const voice = opts.current.makeMouth(() => {
      if (mine === run.current) end();
    });
    voice.onStart = (sentence) => {
      if (mine !== run.current) return;
      sentences.current += 1;
      dispatch({ type: "saying", sentence: { id: sentences.current, text: sentence } });
    };
    voice.onIdle = () => {
      if (mine !== run.current) return;
      if (!following.current || following.current.done) {
        following.current = null;
        dispatch({ type: "quiet" });
      } else if (voice.live) dispatch({ type: "paused" });
    };
    voice.onProblem = (problem) => {
      if (mine === run.current) dispatch({ type: "problem", problem });
    };
    mouth.current = voice;
    // Each turn is heard live from its first syllable; a hearing that fails leaves the recording.
    const hear = () => {
      live.current?.drop();
      live.current = opts.current.listen(stateRef.current.language, (text) => {
        if (mine === run.current) dispatch({ type: "partial", text });
      });
    };
    const microphone = opts.current.makeEar({
      level: (level) => {
        levelNow.current = level;
        for (const listener of listeners.current) listener();
      },
      speech: () => {
        if (mine !== run.current) return;
        hear();
        dispatch({ type: "speech" });
      },
      audio: (pcm) => {
        if (mine === run.current) live.current?.push(pcm);
      },
      nothing: () => {
        if (mine !== run.current) return;
        live.current?.drop();
        live.current = null;
        dispatch({ type: "nothing" });
      },
      turn: (wav) => {
        if (mine === run.current) void heard(wav, mine);
      },
      partial: (text) => {
        if (mine === run.current) dispatch({ type: "partial", text });
      },
      words: (text, exchange, request) => {
        if (mine !== run.current || !text.trim()) return;
        dispatch({ type: "heard" });
        dispatch({ type: "transcribed", text });
        void send(text.trim(), mine, liveVoiceContext(exchange, request));
      },
      cancel: () => {
        if (mine !== run.current) return;
        following.current = null;
        // With no turn, a stop would end the helpers an earlier one sent, which nobody asked for.
        const { turn, state } = opts.current.chat;
        if (!turn && state === "working") return;
        void opts.current.client.bots
          .stop({ botId: opts.current.botId, topic: opts.current.topic })
          .catch(() => undefined);
      },
      barge: () => {
        if (mine !== run.current) return;
        hear();
        mouth.current?.stop();
        const busy = opts.current.chat.turn !== null;
        following.current = null;
        dispatch({ type: "barge" });
        if (busy)
          void opts.current.client.bots
            .stop({ botId: opts.current.botId, topic: opts.current.topic })
            .catch(() => undefined);
      },
    });
    ear.current = microphone;
    microphone.open().then(
      () => {
        if (mine === run.current) ready();
        else microphone.close();
      },
      (error: unknown) => {
        if (mine === run.current)
          dispatch({ type: "problem", problem: opts.current.micProblem(error) });
      },
    );
    rerender();
  }, [end, heard, ready, release, send, warm]);

  const start = useCallback(
    (words?: string) => {
      if (openRef.current) return;
      opening.current = words ? { text: words, said: false } : null;
      begin();
    },
    [begin],
  );

  const restart = useCallback(() => {
    openRef.current = false;
    begin();
  }, [begin]);

  const retry = useCallback(() => {
    const microphone = ear.current;
    if (!microphone) return;
    const mine = run.current;
    microphone.open().then(
      () => mine === run.current && ready(),
      (error: unknown) =>
        mine === run.current &&
        dispatch({ type: "problem", problem: opts.current.micProblem(error) }),
    );
  }, [ready]);

  // The microphone follows the call: the person's turn, talking over the Bot, or nothing.
  const mode = listenModeFor(state);
  useEffect(() => {
    ear.current?.setMode(mode);
  }, [mode]);
  useEffect(() => {
    ear.current?.setMuted(state.muted || state.folded);
    if (state.muted || state.folded) {
      levelNow.current = 0;
      for (const listener of listeners.current) listener();
    }
  }, [state.muted, state.folded]);

  // Follows the reply to the person's turn in the Bot Chat and says it as it is written.
  const { turn, settled, ended, state: botState } = options.chat;
  useEffect(() => {
    const follow = following.current;
    if (!follow || !openRef.current) return;
    let reply: LiveTurn | null = null;
    if (turn && turn.startedAt !== follow.before) {
      follow.startedAt = turn.startedAt;
      reply = turn;
    } else if (
      !turn &&
      settled &&
      settled.startedAt !== follow.before &&
      settled.startedAt !== follow.settledBefore
    ) {
      follow.startedAt = settled.startedAt;
      reply = settled;
    }
    const finished = !turn && ended !== follow.endedBefore && follow.startedAt !== null;
    if (reply) {
      const text = textOf(reply);
      for (const sentence of follow.cutter.take(text, finished)) mouth.current?.say(sentence);
      const language = follow.moved ? null : languageMark(text);
      if (language) {
        follow.moved = true;
        dispatch({ type: "language", language });
      }
      if (!follow.goodbye && hangsUp(text)) {
        follow.goodbye = true;
        dispatch({ type: "goodbye" });
      }
    }
    if (botState === "waiting") dispatch({ type: "waiting" });
    else if (turn) dispatch({ type: "working" });
    if (finished && !follow.done) {
      follow.done = true;
      if (ended?.status === "error") dispatch({ type: "problem", problem: "replyFailed" });
      if (!mouth.current?.busy) {
        following.current = null;
        dispatch({ type: "quiet" });
      }
    }
  }, [turn, settled, ended, botState]);

  // After the Bot's goodbye the line waits a moment, then hangs up and folds away.
  useEffect(() => {
    if (!state.parting) return;
    const timer = setTimeout(() => {
      dispatch({ type: "hangUp", at: Date.now() });
    }, PARTING_MS);
    return () => clearTimeout(timer);
  }, [state.parting]);
  useEffect(() => {
    if (state.phase !== "ended" || !openRef.current) return;
    ear.current?.setMode("off");
    const timer = setTimeout(close, ENDED_MS);
    return () => clearTimeout(timer);
  }, [state.phase, close]);

  // A reused chat panel must stop the previous microphone and its vendor transport.
  useEffect(() => end, [end, options.botId, options.topic]);

  return {
    state,
    open: openRef.current,
    start,
    restart,
    end,
    mute: useCallback((muted: boolean) => dispatch({ type: "mute", muted }), []),
    fold: useCallback((folded: boolean) => dispatch({ type: "fold", folded }), []),
    setLanguage: useCallback(
      (language: SpeechLanguage) => dispatch({ type: "language", language }),
      [],
    ),
    finishTurn: useCallback(() => ear.current?.finish(), []),
    retry,
    level: useCallback(() => levelNow.current, []),
    onLevel: useCallback((listener: () => void) => {
      listeners.current.add(listener);
      return () => void listeners.current.delete(listener);
    }, []),
  };
}

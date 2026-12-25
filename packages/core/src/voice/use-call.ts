import type { AppRouterClient } from "@novogent/api/routers/index";
import type { SpeechLanguage } from "@novogent/api/schemas/appearance";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import type { ChatState, Helper, LiveTurn } from "../chat.ts";
import { helperBusy } from "../chat/helpers.ts";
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
import { type CallNotes, liveVoiceContext, type SpokenLine, voiceContext } from "./context.ts";
import {
  callJobs,
  inBrief,
  startedByWork,
  tellsResult,
  workStanding,
  type LastRequest,
} from "./jobs.ts";
import { voiceProblem } from "./problems.ts";
import { SilenceClock } from "./silence.ts";
import { hangsUp, languageMark, SentenceCutter, sentencesOf } from "./spoken.ts";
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
  /** A live voice heard the person ask to stop work, in these words where it caught them. */
  cancel: (text: string, exchange: SpokenLine[]) => void;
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
  /** Tells a live voice something it knows from then on, without saying it. */
  note?: (text: string) => void;
}

/** What the Bot says on a call by itself, in the person's language. */
export interface CallLines {
  /** Nobody has spoken for a while. */
  stillThere: string;
  /** The person answered that, and their request is still being worked on. */
  stillWorking: string;
  /** The same, while the Bot needs the person on screen. */
  stillWaiting: string;
  /** After the first sentences of a long result. */
  restInChat: string;
}

/** How often the call looks whether anybody is still talking. */
const LOOK_MS = 1000;

export interface UseCallOptions {
  client: AppRouterClient;
  botId: string;
  /** The topic the call happens in; none for the Bot Chat. */
  topic?: string | null;
  /** The chat the call happens in: the reply is followed from its live turn. */
  chat: Pick<BotChat, "turn" | "settled" | "ended" | "state" | "audience" | "helpers">;
  /** The thread, for the recent conversation a spoken turn carries. */
  entries: TimelineEntry[];
  /** "the link" in the person's language, said for a bare address. */
  linkWord: string;
  lines: CallLines;
  /** The Bot's open tasks and decisions the person may see (`openWork`); empty for none. */
  work: string;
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
  /** The person says with a press that they are still there. */
  here: () => void;
  /** The long requests the Bot works on beside the call, in the order it sent them off. */
  jobs: Helper[];
  /** Asks for the microphone again after it was refused or failed. */
  retry: () => void;
  /** The person's level for a meter, read without re-rendering the call. */
  level: () => number;
  onLevel: (listener: () => void) => () => void;
}

interface Following {
  /** What the person asked. */
  text: string;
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
  const [clock] = useState(() => new SilenceClock());
  /** The Bot asked whether the person is there, and no turn has told it so yet. */
  const asked = useRef(false);
  /** What the mouth is saying is the call's own line, not the Bot's reply. */
  const aside = useRef(false);
  /** The turn being said answers that question while the Bot still works, so it stops nothing. */
  const answering = useRef(false);
  /** What the person asked for last, as a live voice is told. */
  const last = useRef<LastRequest>(null);
  const noted = useRef(false);
  /** A turn in which the Bot writes up work that came back, as it stood last. */
  const report = useRef<LiveTurn | null>(null);
  const toldAt = useRef(0);
  /** Results that wait for a quiet moment, and the one being said, as sentences. */
  const results = useRef<string[][]>([]);
  const telling = useRef<string[] | null>(null);
  /** What the person's words stopped, for the turn those words become. */
  const unfinished = useRef<string | null>(null);
  const untold = useRef(false);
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
    asked.current = false;
    aside.current = false;
    answering.current = false;
    last.current = null;
    noted.current = false;
    report.current = null;
    toldAt.current = 0;
    results.current = [];
    telling.current = null;
    unfinished.current = null;
    untold.current = false;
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

  /** Somebody spoke or did something, so the call is not forgotten. */
  const present = useCallback(() => {
    clock.renew(Date.now());
    dispatch({ type: "here" });
  }, [clock]);

  const saysItself = useCallback((line: string) => {
    aside.current = true;
    mouth.current?.say(line);
  }, []);

  /** The Bot is still on the person's request, or waits for them on screen. */
  const back = useCallback(() => {
    dispatch({ type: "back" });
    if (opts.current.chat.state === "waiting") dispatch({ type: "waiting" });
  }, []);

  /** Tells a live voice, quietly, how the person's last request and the work beside it stand. */
  const noteWork = useCallback(() => {
    noted.current = true;
    const { chat, work } = opts.current;
    mouth.current?.note?.(workStanding(callJobs(chat.helpers), work, last.current));
  }, []);

  /** The person's words stop what the Bot is writing: the turn they become says what that was. */
  const cutOff = useCallback(() => {
    const { turn } = opts.current.chat;
    if (following.current?.done === false) unfinished.current = following.current.text;
    if (turn && tellsResult(turn)) untold.current = true;
  }, []);

  /** Stops the reply being written; the work the Bot sent off goes on. */
  const stopReply = useCallback(() => {
    const { client, botId, topic } = opts.current;
    void client.bots.stop({ botId, topic, turnOnly: true }).catch(() => undefined);
  }, []);

  /** `live`: what a live voice handed over with the words. */
  const send = useCallback(
    async (
      text: string,
      mine: number,
      live?: { exchange: SpokenLine[]; request?: string | undefined },
    ) => {
      const { client, botId, topic, chat, entries, work } = opts.current;
      cutOff();
      const notes: CallNotes = {
        jobs: callJobs(chat.helpers),
        work,
        unfinished: unfinished.current,
        untold: untold.current,
      };
      unfinished.current = null;
      untold.current = false;
      last.current = "working";
      following.current = {
        text,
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
      const question = asked.current ? opts.current.lines.stillThere : null;
      asked.current = false;
      dispatch({ type: "sent" });
      opts.current.onSpoken?.(text, Date.now());
      try {
        await client.bots.send({
          botId,
          topic,
          text,
          ...(chat.audience === null ? {} : { audience: chat.audience }),
          voice: {
            context: live
              ? liveVoiceContext(live.exchange, live.request, notes)
              : voiceContext(entries, stateRef.current.language, {
                  ...notes,
                  opening: opening.current?.text,
                  asked: question,
                }),
            ...(interrupted ? { interrupted: true } : {}),
          },
        });
      } catch {
        if (mine !== run.current) return;
        following.current = null;
        last.current = null;
        dispatch({ type: "problem", problem: "notSent" });
        dispatch({ type: "quiet" });
      }
    },
    [cutOff],
  );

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
      if (text) present();
      dispatch({ type: "transcribed", text });
      const answers = answering.current && following.current?.done === false;
      answering.current = false;
      if (answers) {
        if (!text) return back();
        asked.current = false;
        const { chat, lines } = opts.current;
        saysItself(chat.state === "waiting" ? lines.stillWaiting : lines.stillWorking);
      } else if (text) await send(text, mine);
    },
    [back, present, saysItself, send],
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
      const own = aside.current;
      aside.current = false;
      telling.current = null;
      if (!following.current || following.current.done) {
        if (following.current) {
          last.current = "said";
          noteWork();
        }
        following.current = null;
        dispatch({ type: "quiet" });
        return;
      }
      const waits = opts.current.chat.state === "waiting";
      if (voice.live || own || waits) dispatch({ type: "paused" });
      if (waits) dispatch({ type: "waiting" });
    };
    voice.onProblem = (problem) => {
      if (mine === run.current) dispatch({ type: "problem", problem });
    };
    mouth.current = voice;
    // Each turn is heard live from its first syllable; a hearing that fails leaves the recording.
    const hear = () => {
      live.current?.drop();
      live.current = opts.current.listen(stateRef.current.language, (text) => {
        if (mine !== run.current) return;
        if (text.trim()) present();
        dispatch({ type: "partial", text });
      });
    };
    const handOver = (text: string, exchange: SpokenLine[], request?: string) => {
      dispatch({ type: "heard" });
      dispatch({ type: "transcribed", text });
      void send(text.trim(), mine, { exchange, request });
    };
    const answers = () => clock.asked && following.current?.done === false;
    const microphone = opts.current.makeEar({
      level: (level) => {
        levelNow.current = level;
        for (const listener of listeners.current) listener();
      },
      speech: () => {
        if (mine !== run.current) return;
        answering.current = answers();
        // The person began before the first word of a result: it waits for the next quiet moment.
        if (telling.current && stateRef.current.phase === "listening") {
          results.current.unshift(telling.current);
          telling.current = null;
          mouth.current?.stop();
        }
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
        if (answering.current && following.current?.done === false) back();
        answering.current = false;
      },
      turn: (wav) => {
        if (mine === run.current) void heard(wav, mine);
      },
      partial: (text) => {
        if (mine !== run.current) return;
        if (text.trim()) present();
        dispatch({ type: "partial", text });
      },
      words: (text, exchange, request) => {
        if (mine !== run.current || !text.trim()) return;
        present();
        answering.current = false;
        handOver(text, exchange, request);
      },
      cancel: (text, exchange) => {
        if (mine !== run.current) return;
        present();
        answering.current = false;
        const { client, botId, topic, chat } = opts.current;
        const [only, ...others] = callJobs(chat.helpers);
        const writes = chat.turn !== null || following.current?.done === false;
        // Which of several things they mean is for the Bot to understand from their words.
        if (only && (writes || others.length > 0) && text) {
          handOver(text, exchange);
          return;
        }
        following.current = null;
        last.current = null;
        dispatch({ type: "nothing" });
        dispatch({ type: "quiet" });
        if (writes) stopReply();
        else if (only && others.length === 0)
          client.bots.stopHelper({ botId, topic, helperId: only.id }).catch(() => {
            if (mine === run.current && text) handOver(text, exchange);
          });
      },
      barge: () => {
        if (mine !== run.current) return;
        answering.current = answers();
        hear();
        mouth.current?.stop();
        if (answering.current) {
          dispatch({ type: "speech" });
          return;
        }
        telling.current = null;
        const busy = opts.current.chat.turn !== null;
        cutOff();
        following.current = null;
        dispatch({ type: "barge" });
        if (busy) stopReply();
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
  }, [back, clock, cutOff, end, heard, noteWork, present, ready, release, send, stopReply, warm]);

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
    // Work that came back starts turns of its own, which answer nothing the person said.
    const mine = (each: LiveTurn | null) =>
      each &&
      !startedByWork(each) &&
      each.startedAt !== follow.before &&
      each.startedAt !== follow.settledBefore
        ? each
        : null;
    const writing = turn !== null && !startedByWork(turn);
    const reply = writing ? mine(turn) : mine(settled);
    if (reply) follow.startedAt = reply.startedAt;
    const finished =
      follow.startedAt !== null &&
      ((!turn && ended !== follow.endedBefore) || (!writing && reply !== null));
    if (reply) {
      const text = textOf(reply);
      const said = follow.cutter.take(text, finished);
      for (const sentence of said) mouth.current?.say(sentence);
      if (said.length > 0) present();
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
        last.current = ended && ended.status !== "complete" ? null : "said";
        noteWork();
        following.current = null;
        dispatch({ type: "quiet" });
      }
    }
  }, [turn, settled, ended, botState, noteWork, present]);

  // Work that came back is told out loud once nobody speaks; the chat holds all of it.
  const tell = useCallback(() => {
    const { phase, folded, leaving } = stateRef.current;
    const voice = mouth.current;
    if (!voice || voice.busy || telling.current || following.current) return;
    if (phase !== "listening" || folded || leaving) return;
    const result = results.current.shift();
    if (!result) return;
    telling.current = result;
    present();
    for (const sentence of result) voice.say(sentence);
  }, [present]);

  // A call nobody talks on asks once, then ends; the Bot's work and its results go on in the chat.
  const look = useCallback(() => {
    const { chat, lines } = opts.current;
    const { phase } = stateRef.current;
    const voice = mouth.current;
    const step = clock.tick(Date.now(), {
      speaking: voice?.live ? phase === "speaking" : voice?.busy === true,
      working:
        phase === "thinking" ||
        (chat.turn !== null && chat.state !== "waiting") ||
        Object.values(chat.helpers).some(helperBusy),
      hearing: phase === "hearing" || phase === "transcribing",
    });
    if (step === "ask") {
      asked.current = true;
      dispatch({ type: "unsure" });
      saysItself(lines.stillThere);
    } else if (step === "end") dispatch({ type: "hangUp", at: Date.now(), unheard: true });
  }, [clock, saysItself]);
  const running = state.phase !== "connecting" && state.phase !== "ended";
  const since = state.startedAt;
  useEffect(() => {
    if (!running) return;
    const before = report.current;
    report.current = turn && tellsResult(turn) ? turn : null;
    const known = settled && tellsResult(settled) && settled.startedAt > since ? settled : null;
    const over = before && turn?.startedAt !== before.startedAt ? before : known;
    if (!over || over.startedAt <= toldAt.current) return;
    toldAt.current = over.startedAt;
    // One the person's words stopped is told again by the turn those words started.
    if (turn ? !startedByWork(turn) : ended?.status !== "complete") return;
    const whole = settled?.startedAt === over.startedAt ? settled : over;
    const words = whole.parts.findLast((part) => part.kind === "text");
    const { linkWord, lines } = opts.current;
    const { said, more } = inBrief(sentencesOf(words?.text ?? "", linkWord));
    if (said.length > 0) results.current.push(more ? [...said, lines.restInChat] : said);
  }, [running, since, turn, settled, ended]);
  useEffect(() => {
    if (running) tell();
  }, [running, state.phase, state.folded, turn, settled, ended, tell]);

  // A live voice answers "how is it going?" itself, so it knows of each change as it happens.
  const { helpers } = options.chat;
  const jobs = useMemo(() => callJobs(helpers), [helpers]);
  const standing = jobs.map((job) => job.id).join(" ");
  const { work } = options;
  useEffect(() => {
    if (running && (noted.current || standing || work)) noteWork();
  }, [running, standing, work, noteWork]);
  useEffect(() => {
    if (!running) return;
    clock.renew(Date.now());
    const timer = setInterval(look, LOOK_MS);
    return () => clearInterval(timer);
  }, [running, clock, look]);
  // Where noise never stops, the moment a turn of it is over is the one to ask in.
  useEffect(() => {
    if (running) look();
  }, [running, state.phase, look]);
  // A message typed in the chat while the call is folded is a sign of life too.
  const typedAt = turn && turn.origin === undefined ? turn.startedAt : null;
  useEffect(() => {
    if (typedAt !== null) present();
  }, [typedAt, present]);
  const here = useCallback(() => {
    asked.current = false;
    present();
  }, [present]);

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
    here,
    jobs,
    mute: useCallback(
      (muted: boolean) => {
        here();
        dispatch({ type: "mute", muted });
      },
      [here],
    ),
    fold: useCallback(
      (folded: boolean) => {
        here();
        dispatch({ type: "fold", folded });
      },
      [here],
    ),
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

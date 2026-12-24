import type { AppRouterClient } from "@novogent/api/routers/index";
import type { SpeechLanguage } from "@novogent/api/schemas/appearance";
import { useCallback, useEffect, useRef, useState } from "react";

import type { Recording, VoicePlatform } from "../voice/platform.ts";
import { errorCode, micProblem, voiceProblem, type DictationProblem } from "../voice/problems.ts";
import type { LiveHearing } from "../voice/use-call.ts";
import { VoiceWire } from "../voice/voice-wire.ts";
import { encodePcm, SPEECH_RATE } from "../voice/wav.ts";
import { useApi } from "./api.ts";

/** Long enough for a thought; a forgotten recording stops itself. */
const MAX_MS = 2 * 60_000;
/** Bars the level meter draws, newest last. */
export const METER_BARS = 32;
/** How often the meter moves on by one bar. */
const METER_MS = 80;
/** Samples in one block sent to be heard live: 20 ms, so an ended recording loses no last sound. */
const BLOCK_SAMPLES = SPEECH_RATE / 50;

type Phase = "idle" | "starting" | "recording" | "transcribing" | "sending";

/** A recording whose words or note did not get through, kept so the person need not say it again. */
interface Kept {
  audio: NonNullable<Awaited<ReturnType<Recording["finish"]>>>;
  as: "text" | "note";
}

interface Current {
  recording: Recording;
  timers: ReturnType<typeof setInterval>[];
  wire: VoiceWire;
  /** The same speech heard live; its words are null where the Bot's speech-to-text cannot. */
  hearing: LiveHearing;
}

/**
 * Speech into the composer: records from the microphone with a level meter and shows the words as
 * they are heard, then hands them back to be read over, or sends the recording as a voice note when
 * the person asks for that. Where nothing hears live, the recording is transcribed at the end.
 * `botId` is whose speech-to-text Hermes uses.
 */
export function useDictation({
  botId,
  topic,
  audience,
  onText,
  platform,
  language,
  client: sender,
}: {
  botId: string;
  topic: string | null;
  /** The `revision` of the people a voice note goes to; null in a chat only the person reads. */
  audience: string | null;
  onText: (text: string) => void;
  platform: VoicePlatform;
  /** The language the person speaks. */
  language: SpeechLanguage;
  /** Sends the recording, where the app's own client cannot carry a file. */
  client?: AppRouterClient;
}) {
  const { client: own } = useApi();
  const client = sender ?? own;
  const [phase, setPhase] = useState<Phase>("idle");
  const [problem, setProblem] = useState<DictationProblem | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [words, setWords] = useState("");
  const levels = useRef<number[]>(Array.from({ length: METER_BARS }, () => 0));
  const listeners = useRef(new Set<() => void>());
  const now = useRef<Current | null>(null);
  const kept = useRef<Kept | null>(null);
  const run = useRef(0);
  const deliver = useRef(onText);
  const stopNow = useRef<() => Promise<void>>(async () => undefined);

  const release = useCallback(() => {
    const current = now.current;
    if (!current) return;
    now.current = null;
    for (const timer of current.timers) clearInterval(timer);
    current.hearing.drop();
    current.wire.close();
    current.recording.close();
  }, []);

  const drop = useCallback(() => {
    if (kept.current) platform.forget(kept.current.audio);
    kept.current = null;
  }, [platform]);

  const cancel = useCallback(() => {
    run.current += 1;
    release();
    drop();
    setPhase("idle");
  }, [release, drop]);

  const start = useCallback(async () => {
    if (now.current) return;
    setProblem(null);
    drop();
    if (!platform.micAvailable()) {
      setProblem("micInsecure");
      return;
    }
    const mine = ++run.current;
    setElapsed(0);
    setWords("");
    levels.current = levels.current.map(() => 0);
    setPhase("starting");
    let recording: Recording;
    try {
      recording = await platform.record();
    } catch (error) {
      if (run.current !== mine) return;
      setPhase("idle");
      setProblem(micProblem(error, platform));
      return;
    }
    if (run.current !== mine) {
      recording.close();
      return;
    }
    const startedAt = Date.now();
    const wire = new VoiceWire(botId, platform);
    const hearing = wire.listen(language, (heard) => {
      if (run.current === mine) setWords(heard.trim());
    });
    now.current = {
      recording,
      wire,
      hearing,
      timers: [
        setInterval(() => {
          const ms = Date.now() - startedAt;
          setElapsed(ms);
          if (ms >= MAX_MS) void stopNow.current();
        }, 250),
        // The meter: how loud, a dozen times a second, moving right to left.
        setInterval(() => {
          levels.current = [...levels.current.slice(1), recording.level()];
          for (const listener of listeners.current) listener();
        }, METER_MS),
      ],
    };
    setPhase("recording");
    // Without live speech the hearing never gets a word, so the recording is heard instead.
    recording.listen(
      BLOCK_SAMPLES,
      (block) => hearing.push(encodePcm([block])),
      () => hearing.drop(),
    );
  }, [botId, language, platform, drop]);

  /** Hands a finished recording over; one that fails on the way is kept for `retry`. */
  const deliverAudio = useCallback(
    async ({ audio, as }: Kept) => {
      const mine = run.current;
      setPhase(as === "note" ? "sending" : "transcribing");
      let again = false;
      try {
        if (as === "note") {
          await client.bots.sendVoice({
            botId,
            topic,
            audio,
            language,
            ...(audience === null ? {} : { audience }),
          });
          if (run.current === mine) setPhase("idle");
          return;
        }
        const { text } = await client.voice.transcribe({ botId, audio, language });
        if (run.current !== mine) return;
        setPhase("idle");
        if (text.trim()) deliver.current(text.trim());
        else setProblem("nothingHeard");
      } catch (error) {
        if (run.current !== mine) return;
        setPhase("idle");
        const code = errorCode(error);
        if (code === "RECORDING_TOO_LARGE") setProblem("tooLong");
        else if (as === "note" && code === "NOTHING_HEARD") setProblem("nothingHeard");
        else {
          again = true;
          setProblem(voiceProblem(error, as === "note" ? "noteNotSent" : "notHeard"));
        }
      } finally {
        if (again) kept.current = { audio, as };
        else platform.forget(audio);
      }
    },
    [botId, topic, audience, language, client, platform],
  );

  /** Sends the kept recording again, the way it was meant to go. */
  const retry = useCallback(async () => {
    const last = kept.current;
    if (!last || now.current) return;
    kept.current = null;
    setProblem(null);
    await deliverAudio(last);
  }, [deliverAudio]);

  /** Ends the recording: its words go into the box, or with `note` it goes as a voice note. */
  const stop = useCallback(
    async (as: "text" | "note" = "text") => {
      const current = now.current;
      if (!current) return;
      const mine = run.current;
      setPhase(as === "note" ? "sending" : "transcribing");
      for (const timer of current.timers) clearInterval(timer);
      // The microphone lets go at once; the wire stays for the last words.
      const file = current.recording.finish();
      const heard = as === "text" ? current.hearing.end() : null;
      const audio = await file;
      const forget = () => {
        if (audio) platform.forget(audio);
      };
      const live = heard && (await heard);
      if (run.current !== mine) return forget();
      release();
      if (live) {
        forget();
        setPhase("idle");
        deliver.current(live);
        return;
      }
      if (!audio) {
        setPhase("idle");
        setProblem("nothingHeard");
        return;
      }
      await deliverAudio({ audio, as });
    },
    [release, platform, deliverAudio],
  );

  useEffect(() => {
    deliver.current = onText;
    stopNow.current = stop;
  });

  // Leaving the chat lets go of the microphone.
  useEffect(
    () => () => {
      run.current += 1;
      release();
      drop();
    },
    [release, drop],
  );

  const subscribe = useCallback((listener: () => void) => {
    listeners.current.add(listener);
    return () => void listeners.current.delete(listener);
  }, []);

  return {
    phase,
    active: phase !== "idle",
    /** What was heard so far, while the person speaks; empty where nothing hears live. */
    words,
    elapsed,
    problem,
    clearProblem: useCallback(() => setProblem(null), []),
    start,
    stop,
    /** Sends the last recording again after `notHeard` or `noteNotSent`; else does nothing. */
    retry,
    cancel,
    levels,
    subscribe,
  };
}

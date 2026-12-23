import {
  encodePcm,
  errorCode,
  SPEECH_RATE,
  voiceProblem,
  type DictationProblem,
  type LiveHearing,
} from "@novogent/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { useShell } from "@/components/shell/shell-context";
import { usePageHold } from "@/lib/page-hold";
import { client } from "@/utils/orpc";

import { micAvailable, micProblem, newAudioContext, VOICE_CONSTRAINTS } from "./audio";
import { tapSpeech } from "./pcm-tap";
import { VoiceWire } from "./voice-wire";

/** Long enough for a thought; a forgotten recording stops itself. */
const MAX_MS = 2 * 60_000;
/** Bars the level meter draws, newest last. */
export const METER_BARS = 32;
/** Samples in one block sent to be heard live: 20 ms, so an ended recording loses no last sound. */
const BLOCK_SAMPLES = SPEECH_RATE / 50;

type Phase = "idle" | "starting" | "recording" | "transcribing" | "sending";

interface Recording {
  recorder: MediaRecorder;
  stream: MediaStream;
  context: AudioContext | null;
  chunks: Blob[];
  startedAt: number;
  timer: ReturnType<typeof setInterval>;
  frame: number;
  wire: VoiceWire;
  /** The same speech heard live; its words are null where the Bot's speech-to-text cannot. */
  hearing: LiveHearing;
  untap: (() => void) | null;
}

const RECORDING_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];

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
}: {
  botId: string;
  topic: string | null;
  /** The `revision` of the people a voice note goes to; null in a chat only the person reads. */
  audience: string | null;
  onText: (text: string) => void;
}) {
  const language = useShell().speechLanguage.spoken;
  const [phase, setPhase] = useState<Phase>("idle");
  usePageHold(phase !== "idle");
  const [problem, setProblem] = useState<DictationProblem | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [words, setWords] = useState("");
  const levels = useRef<number[]>(Array.from({ length: METER_BARS }, () => 0));
  const listeners = useRef(new Set<() => void>());
  const recording = useRef<Recording | null>(null);
  const run = useRef(0);
  const deliver = useRef(onText);
  deliver.current = onText;

  const release = useCallback(() => {
    const current = recording.current;
    if (!current) return;
    recording.current = null;
    clearInterval(current.timer);
    cancelAnimationFrame(current.frame);
    current.untap?.();
    current.hearing.drop();
    current.wire.close();
    for (const track of current.stream.getTracks()) track.stop();
    void current.context?.close().catch(() => undefined);
  }, []);

  const cancel = useCallback(() => {
    run.current += 1;
    const current = recording.current;
    if (current && current.recorder.state !== "inactive") {
      current.recorder.ondataavailable = null;
      current.recorder.onstop = null;
      current.recorder.stop();
    }
    release();
    setPhase("idle");
  }, [release]);

  const stopRef = useRef<() => Promise<void>>(async () => undefined);

  const start = useCallback(async () => {
    if (recording.current) return;
    setProblem(null);
    if (!micAvailable() || typeof MediaRecorder === "undefined") {
      setProblem(micAvailable() ? "micFailed" : "micInsecure");
      return;
    }
    const mine = ++run.current;
    setElapsed(0);
    setWords("");
    levels.current = levels.current.map(() => 0);
    setPhase("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS });
    } catch (error) {
      if (run.current !== mine) return;
      setPhase("idle");
      setProblem(micProblem(error));
      return;
    }
    if (run.current !== mine) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    const type = RECORDING_TYPES.find((each) => MediaRecorder.isTypeSupported(each));
    const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.start(250);
    const startedAt = Date.now();
    const wire = new VoiceWire(botId);
    const current: Recording = {
      recorder,
      stream,
      context: newAudioContext(),
      chunks,
      startedAt,
      frame: 0,
      wire,
      hearing: wire.listen(language, (heard) => {
        if (run.current === mine) setWords(heard.trim());
      }),
      untap: null,
      timer: setInterval(() => {
        const ms = Date.now() - startedAt;
        setElapsed(ms);
        if (ms >= MAX_MS) void stopRef.current();
      }, 250),
    };
    recording.current = current;
    setPhase("recording");
    if (current.context) {
      // Without the tap the live hearing never gets speech, so the recording is heard instead.
      tapSpeech(current.context, stream, BLOCK_SAMPLES, (block) =>
        current.hearing.push(encodePcm([block])),
      ).then(
        (untap) => {
          if (recording.current === current) current.untap = untap;
          else untap();
        },
        () => current.hearing.drop(),
      );
      // The meter: how loud, a dozen times a second, moving right to left.
      const analyser = current.context.createAnalyser();
      analyser.fftSize = 1024;
      current.context.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let last = 0;
      const tick = (now: number) => {
        current.frame = requestAnimationFrame(tick);
        if (now - last < 80) return;
        last = now;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const value of data) sum += ((value - 128) / 128) ** 2;
        const level = Math.min(1, Math.sqrt(sum / data.length) * 5.5);
        levels.current = [...levels.current.slice(1), level];
        for (const listener of listeners.current) listener();
      };
      current.frame = requestAnimationFrame(tick);
    } else current.hearing.drop();
  }, [botId, language]);

  /** Ends the recording: its words go into the box, or with `note` it goes as a voice note. */
  const stop = useCallback(
    async (as: "text" | "note" = "text") => {
      const current = recording.current;
      if (!current) return;
      const mine = run.current;
      setPhase(as === "note" ? "sending" : "transcribing");
      current.untap?.();
      current.untap = null;
      // The microphone lets go at once; the wire stays for the last words.
      const heard = as === "text" ? current.hearing.end() : null;
      const type = current.recorder.mimeType || "audio/webm";
      const blob = await new Promise<Blob>((done) => {
        if (current.recorder.state === "inactive") done(new Blob(current.chunks, { type }));
        else {
          current.recorder.onstop = () => done(new Blob(current.chunks, { type }));
          current.recorder.stop();
        }
      });
      clearInterval(current.timer);
      for (const track of current.stream.getTracks()) track.stop();
      const live = heard && (await heard);
      if (run.current !== mine) return;
      release();
      if (live) {
        setPhase("idle");
        deliver.current(live);
        return;
      }
      if (blob.size === 0) {
        setPhase("idle");
        setProblem("nothingHeard");
        return;
      }
      const audio = new File([blob], `dictation.${type.includes("mp4") ? "m4a" : "webm"}`, {
        type: type.split(";")[0] ?? type,
      });
      if (as === "note") {
        try {
          await client.bots.sendVoice({
            botId,
            topic,
            audio,
            language,
            ...(audience === null ? {} : { audience }),
          });
          if (run.current === mine) setPhase("idle");
        } catch (error) {
          if (run.current !== mine) return;
          setPhase("idle");
          const code = errorCode(error);
          setProblem(
            code === "NOTHING_HEARD"
              ? "nothingHeard"
              : code === "RECORDING_TOO_LARGE"
                ? "tooLong"
                : voiceProblem(error, "noteNotSent"),
          );
        }
        return;
      }
      try {
        const { text } = await client.voice.transcribe({ botId, audio, language });
        if (run.current !== mine) return;
        setPhase("idle");
        if (text.trim()) deliver.current(text.trim());
        else setProblem("nothingHeard");
      } catch (error) {
        if (run.current !== mine) return;
        setPhase("idle");
        setProblem(
          errorCode(error) === "RECORDING_TOO_LARGE" ? "tooLong" : voiceProblem(error, "notHeard"),
        );
      }
    },
    [botId, topic, audience, language, release],
  );
  stopRef.current = stop;

  // Leaving the chat lets go of the microphone.
  useEffect(
    () => () => {
      run.current += 1;
      release();
    },
    [release],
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
    cancel,
    levels,
    subscribe,
  };
}

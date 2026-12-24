import {
  NoMicrophone,
  type LiveMicOptions,
  type Microphone,
  type Recording,
  type SoundContext,
  type TurnMicrophone,
  type VoicePlatform,
} from "@novogent/core";

import { SERVER_URL } from "@/lib/server-url";

import { listenTo, micAvailable, newAudioContext, VOICE_CONSTRAINTS } from "./audio";
import { openGeminiMic } from "./live/gemini-mic";
import { openRealtimeMic } from "./live/realtime-socket-mic";
import { VoicePeer } from "./live/voice-peer";
import { tapSpeech } from "./pcm-tap";

/** Asks a phone to play aloud even on silent, where the browser lets a page say. */
function playAloud(): void {
  const session: unknown = Reflect.get(navigator, "audioSession");
  if (session && typeof session === "object" && "type" in session)
    Reflect.set(session, "type", "playback");
}

/** One stream for the whole call, read in an AudioWorklet. */
function turnMicrophone(): TurnMicrophone {
  const context = newAudioContext();
  void context?.resume().catch(() => undefined);
  let stream: MediaStream | null = null;
  let untap: (() => void) | null = null;
  let closed = false;
  return {
    async open(samples, onFrame) {
      if (!context) throw new Error("No Web Audio");
      if (stream) return;
      const opened = await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS });
      if (closed) {
        for (const track of opened.getTracks()) track.stop();
        return;
      }
      stream = opened;
      if (context.state === "suspended") await context.resume().catch(() => undefined);
      const end = await tapSpeech(context, opened, samples, onFrame);
      if (closed) end();
      else untap = end;
    },
    setMuted(muted) {
      for (const track of stream?.getAudioTracks() ?? []) track.enabled = !muted;
    },
    close() {
      closed = true;
      untap?.();
      for (const track of stream?.getTracks() ?? []) track.stop();
      void context?.close().catch(() => undefined);
      stream = null;
      untap = null;
    },
  };
}

async function liveMicrophone(options: LiveMicOptions): Promise<Microphone> {
  if (!options.keepsFirstWords) return openGeminiMic(options);
  const mic = await openRealtimeMic(options.rate, {
    onFrame: options.onFrame,
    onTalkOver: options.onTalkOver,
    voicePlaying: options.voiceAudible,
  });
  const meter = listenTo(mic.stream);
  return {
    level: meter.level,
    setMuted: (muted) => mic.setMuted(muted),
    close: () => {
      meter.close();
      mic.close();
    },
  };
}

const RECORDING_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];

async function record(): Promise<Recording> {
  if (!micAvailable()) throw new NoMicrophone("Microphone capture is unavailable here");
  if (typeof MediaRecorder === "undefined") throw new Error("No recorder");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS });
  const wanted = RECORDING_TYPES.find((each) => MediaRecorder.isTypeSupported(each));
  const recorder = new MediaRecorder(stream, wanted ? { mimeType: wanted } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.start(250);
  const context = newAudioContext();
  const analyser = context?.createAnalyser();
  if (context && analyser) {
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
  }
  const data = new Uint8Array(1024);
  let untap: (() => void) | null = null;
  let deaf = false;
  const stopListening = () => {
    deaf = true;
    untap?.();
    untap = null;
  };
  return {
    listen(samples, onFrame, onDeaf) {
      if (!context) return onDeaf();
      tapSpeech(context, stream, samples, onFrame).then((end) => {
        if (deaf) end();
        else untap = end;
      }, onDeaf);
    },
    level() {
      if (!analyser) return 0;
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (const value of data) sum += ((value - 128) / 128) ** 2;
      return Math.min(1, Math.sqrt(sum / data.length) * 5.5);
    },
    async finish() {
      stopListening();
      const type = recorder.mimeType || "audio/webm";
      if (recorder.state !== "inactive")
        await new Promise<void>((done) => {
          recorder.onstop = () => done();
          recorder.stop();
        });
      for (const track of stream.getTracks()) track.stop();
      const blob = new Blob(chunks, { type });
      if (blob.size === 0) return null;
      return new File([blob], `dictation.${type.includes("mp4") ? "m4a" : "webm"}`, {
        type: type.split(";")[0] ?? type,
      });
    },
    close() {
      stopListening();
      if (recorder.state !== "inactive") {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.stop();
      }
      for (const track of stream.getTracks()) track.stop();
      void context?.close().catch(() => undefined);
    },
  };
}

/** What a browser gives the shared voice and calls. */
export const webVoice: VoicePlatform = {
  micAvailable,
  soundContext({ rate, aloud } = {}): SoundContext | null {
    if (aloud) playAloud();
    return newAudioContext(rate);
  },
  turnMicrophone,
  liveMicrophone,
  livePeer: (events) => new VoicePeer(events),
  record,
  socket(path) {
    const base = new URL(SERVER_URL);
    base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
    base.pathname = `${base.pathname.replace(/\/$/, "")}${path}`;
    return new WebSocket(base.toString());
  },
  wavFile: async (wav) => new File([wav], "turn.wav", { type: "audio/wav" }),
  forget: () => undefined,
};

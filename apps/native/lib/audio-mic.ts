import {
  meterLevel,
  type LiveMicOptions,
  type Microphone,
  type Recording,
  rmsOf,
  SPEECH_RATE,
  type TurnMicrophone,
} from "@novogent/core";
import { File as StoredFile } from "expo-file-system";
import {
  AudioManager,
  AudioRecorder,
  BitDepth,
  FileDirectory,
  FileFormat,
  FlacCompressionLevel,
  IOSAudioQuality,
} from "react-native-audio-api";

import { holdSound, onRevive } from "./audio-session";
import { outgoingFile } from "./temporary-files";
import { LocalFile } from "./upload";

/** The person said no, under the name a browser gives that, which shared code reads. */
class MicrophoneRefused extends Error {
  override name = "NotAllowedError";
}
/** Another app has the microphone, or the phone would not start it. */
class MicrophoneBusy extends Error {
  override name = "NotReadableError";
}

/** Asks for the microphone the first time; later a refusal is the phone's own answer. */
export async function allowMicrophone(): Promise<void> {
  if ((await AudioManager.checkRecordingPermissions()) === "Granted") return;
  if ((await AudioManager.requestRecordingPermissions()) !== "Granted")
    throw new MicrophoneRefused("The microphone is not allowed");
}

/** Cuts what arrives in blocks of any length into frames of exactly `samples`. */
function inFrames(samples: number, onFrame: (frame: Float32Array) => void) {
  let frame = new Float32Array(samples);
  let filled = 0;
  return (block: Float32Array) => {
    for (let at = 0; at < block.length;) {
      const part = block.subarray(at, at + samples - filled);
      frame.set(part, filled);
      filled += part.length;
      at += part.length;
      if (filled < samples) continue;
      onFrame(frame);
      frame = new Float32Array(samples);
      filled = 0;
    }
  };
}

interface OpenMic {
  recorder: AudioRecorder;
  /** How loud the last block was, as its root mean square. */
  loudness: () => number;
  /** Lets go of the microphone; `stop` has already run when the recording was finished. */
  close: (stopped?: boolean) => void;
}

/** Opens the phone's microphone, without the phone's own sound in it when it is for a call. */
async function openMicrophone({
  use,
  rate,
  samples,
  onBlock,
  prepare,
}: {
  use: "call" | "record";
  rate: number;
  samples: number;
  onBlock: (block: Float32Array) => void;
  prepare?: (recorder: AudioRecorder) => void;
}): Promise<OpenMic> {
  await allowMicrophone();
  const { ready, release } = holdSound(use);
  await ready;
  const call = use === "call";
  let loud = 0;
  let closed = false;
  const recorder = new AudioRecorder({
    iosVoiceProcessing: call,
    androidInputPreset: call ? "voiceCommunication" : "voiceRecognition",
  });
  const begin = async () => {
    const began = await recorder.start();
    if (began.status === "error") throw new MicrophoneBusy(began.message);
  };
  try {
    prepare?.(recorder);
    recorder.onAudioReady(
      { sampleRate: rate, bufferLength: samples, channelCount: 1 },
      ({ buffer }) => {
        if (closed) return;
        // The view belongs to the recorder and goes with its next block.
        const block = buffer.getChannelData(0).slice();
        loud = rmsOf(block);
        onBlock(block);
      },
    );
    await begin();
  } catch (error) {
    recorder.clearOnAudioReady();
    release();
    throw error;
  }
  const forget = onRevive(async () => {
    if (recorder.isPaused()) await recorder.resume();
    else if (!recorder.isRecording()) await begin();
  });
  return {
    recorder,
    loudness: () => loud,
    close: (stopped = false) => {
      if (closed) return;
      closed = true;
      forget();
      recorder.clearOnAudioReady();
      if (stopped) release();
      else
        void recorder
          .stop()
          .catch(() => undefined)
          .finally(release);
    },
  };
}

/** The microphone of a turn-by-turn call, open for the whole call. */
export function turnMicrophone(): TurnMicrophone {
  let mic: OpenMic | null = null;
  let muted = false;
  let closed = false;
  return {
    async open(samples, onFrame) {
      if (mic) return;
      const opened = await openMicrophone({
        use: "call",
        rate: SPEECH_RATE,
        samples,
        onBlock: inFrames(samples, (frame) =>
          onFrame(muted ? new Float32Array(frame.length) : frame),
        ),
      });
      if (closed) opened.close();
      else mic = opened;
    },
    setMuted(next) {
      muted = next;
    },
    close() {
      closed = true;
      mic?.close();
      mic = null;
    },
  };
}

/**
 * The microphone of a live voice. The phone cancels the voice's echo itself and gives no second,
 * untreated capture beside it, so the engine alone hears the person talk over the voice.
 */
export async function liveMicrophone(options: LiveMicOptions): Promise<Microphone> {
  const { rate, samples, onFrame, keepsFirstWords } = options;
  let muted = false;
  const mic = await openMicrophone({
    use: "call",
    rate,
    samples,
    // An engine that reads the room's noise off muted frames drops them itself.
    onBlock: inFrames(samples, (frame) =>
      onFrame(muted && keepsFirstWords ? new Float32Array(frame.length) : frame),
    ),
  });
  return {
    level: () => meterLevel(mic.loudness()),
    setMuted: (next) => {
      muted = next;
    },
    close: () => mic.close(),
  };
}

/** A voice note's file: speech in one channel, small enough to send from anywhere. */
const NOTE_FILE = {
  format: FileFormat.M4A,
  directory: FileDirectory.Cache,
  // The app empties this folder as it starts, so a recording cut short stays nowhere.
  subDirectory: "outgoing",
  channelCount: 1,
  preset: {
    sampleRate: 24_000,
    bitRate: 48_000,
    bitDepth: BitDepth.Bit16,
    iosQuality: IOSAudioQuality.High,
    flacCompressionLevel: FlacCompressionLevel.L0,
  },
};

/** How often a recording's level and live words are fed: 20 ms at the speech rate. */
const BLOCK = SPEECH_RATE / 50;

/** Records speech for the composer: to a file, and block by block for the words heard live. */
export async function record(): Promise<Recording> {
  let hear: ((block: Float32Array) => void) | null = null;
  const mic = await openMicrophone({
    use: "record",
    rate: SPEECH_RATE,
    samples: BLOCK,
    onBlock: (block) => hear?.(block),
    prepare: (recorder) => recorder.enableFileOutput({ ...NOTE_FILE, fileName: `${Date.now()}` }),
  });
  let finished = false;
  const stop = async (): Promise<StoredFile | null> => {
    finished = true;
    hear = null;
    const ended = await mic.recorder.stop().finally(() => mic.close(true));
    const path = ended.status === "success" ? ended.paths[0] : undefined;
    if (!path) return null;
    return new StoredFile(path.startsWith("file:") ? path : `file://${path}`);
  };
  return {
    listen(samples, onFrame) {
      hear = inFrames(samples, onFrame);
    },
    level: () => Math.min(1, mic.loudness() * 5.5),
    async finish() {
      const made = await stop().catch(() => null);
      if (!made?.exists || !made.size) return null;
      const kept = outgoingFile("dictation.m4a");
      await made.move(kept);
      return new LocalFile(kept.uri, "dictation.m4a", "audio/mp4", 0, kept.size);
    },
    close() {
      if (finished) return;
      void stop().then(
        (made) => made?.exists && made.delete(),
        () => undefined,
      );
    },
  };
}

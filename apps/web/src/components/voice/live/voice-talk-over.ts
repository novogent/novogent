// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Live voice engines".
import { EchoRoute, resampleLinear } from "@novogent/core";

// Reads talk-over off two captures of the same microphone; `EchoRoute` says which one to trust.

/** ~100 ms per frame (xAI guidance for its appends; the talk-over timing below counts these). */
const MIC_FRAME_MS = 100;
/** int16 RMS of someone talking into the uncancelled track (AGC holds speech in the thousands). */
const SPEECH_RMS = 600;
/** Consecutive loud frames over the voice that count as the user talking: ~200 ms. */
const SPEECH_FRAMES = 2;

function rms(frame: Float32Array): number {
  let sum = 0;

  for (const sample of frame) {
    sum += sample * sample;
  }

  return frame.length ? Math.sqrt(sum / frame.length) * 32_768 : 0;
}

const UNCANCELLED: MediaTrackConstraints = {
  autoGainControl: true,
  echoCancellation: false,
  noiseSuppression: true,
};

/** A second capture with cancellation off, or null when the browser cannot give one. */
export async function openUncancelled(): Promise<MediaStream | null> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: UNCANCELLED,
    });

    if (stream.getAudioTracks?.()[0]?.getSettings?.().echoCancellation === false) {
      return stream;
    }

    stream.getTracks().forEach((track) => track.stop());
  } catch {
    // The cancelled capture alone still works.
  }

  return null;
}

/** One frame's reading of the two captures. */
export interface TalkFrame {
  /** The uncancelled capture is the one to trust (no echo path). */
  uncancelled: boolean;
  /** Someone is talking, read off the uncancelled capture (never while it is not trusted). */
  talking: boolean;
  /** ~200 ms of talking over the audible voice, reported once per run: silence the voice now. */
  talkOver: boolean;
}

export interface MicFrameIO {
  /** One ~100 ms frame: the trusted capture's samples and the talk-over reading. */
  onFrame: (frame: Float32Array, talk: TalkFrame) => void;
  /** Whether the voice's audio is audible right now (the echo evidence is read only then). */
  voicePlaying: () => boolean;
}

/** Wire `streams` (cancelled first, then the uncancelled one if any) into one processor, one
 *  channel each, that cuts ~100 ms frames at `rate` for `io`. Muted frames are dropped. */
export function cutMicFrames(
  audio: AudioContext,
  rate: number,
  streams: MediaStream[],
  io: MicFrameIO,
  muted: () => boolean,
): ScriptProcessorNode {
  const channels = streams.length;
  const merger = audio.createChannelMerger(channels);
  streams.forEach((stream, channel) =>
    audio.createMediaStreamSource(stream).connect(merger, 0, channel),
  );
  const processor = audio.createScriptProcessor(4096, channels, 1);
  const frameSamples = (rate * MIC_FRAME_MS) / 1_000;
  const route = new EchoRoute();
  let carry = streams.map(() => new Float32Array(0));
  let loudRun = 0;

  processor.onaudioprocess = (event) => {
    const merged = carry.map((tail, channel) => {
      const input = resampleLinear(
        event.inputBuffer.getChannelData(channel),
        audio.sampleRate,
        rate,
      );
      const joined = new Float32Array(tail.length + input.length);
      joined.set(tail);
      joined.set(input, tail.length);

      return joined;
    });

    let offset = 0;

    while (merged[0].length - offset >= frameSamples) {
      offset += frameSamples;

      // A disabled track is silence on both captures: it would teach the route there is no echo.
      if (muted()) {
        loudRun = 0;

        continue;
      }

      const [cancelledFrame, uncancelledFrame] = merged.map((samples) =>
        samples.subarray(offset - frameSamples, offset),
      );
      const playing = io.voicePlaying();
      const uncancelledRms = uncancelledFrame === undefined ? 0 : rms(uncancelledFrame);
      const uncancelled =
        uncancelledFrame !== undefined && route.pick(rms(cancelledFrame), uncancelledRms, playing);
      const talking = uncancelled && uncancelledRms >= SPEECH_RMS;
      loudRun = talking && playing ? loudRun + 1 : 0;

      io.onFrame(uncancelled ? uncancelledFrame : cancelledFrame, {
        talkOver: loudRun === SPEECH_FRAMES,
        talking,
        uncancelled,
      });
    }

    carry = merged.map((samples) => samples.slice(offset));
  };

  // A silent sink keeps the processor running without monitoring the mic.
  const sink = audio.createGain();
  sink.gain.value = 0;
  merger.connect(processor);
  processor.connect(sink);
  sink.connect(audio.destination);

  return processor;
}

/** Talk-over is read at speech rate; nothing a tap reads is sent anywhere. */
const TAP_RATE = 16_000;

export interface TalkOverTap {
  close(): void;
}

export interface TalkOverTapIO {
  /** The voice's audio is sounding right now (not merely scheduled, not silenced). */
  voiceAudible: () => boolean;
  /** ~200 ms of the user talking over the audible voice, read off the uncancelled twin. */
  onTalkOver: () => void;
  /** The user muted the call: both captures read as silence, which is not "no echo". */
  muted: () => boolean;
}

/**
 * Talk-over for an engine that sends its own (cancelled) capture: an uncancelled twin of the same
 * mic is opened beside `stream` only to read whether the user talks over the voice. Null when the
 * browser gives no twin (the engine's own barge-in still works, just later).
 */
export async function openTalkOverTap(
  stream: MediaStream,
  io: TalkOverTapIO,
): Promise<TalkOverTap | null> {
  if (typeof AudioContext === "undefined") {
    return null;
  }

  const twin = await openUncancelled();

  if (!twin) {
    return null;
  }

  let context: AudioContext | null = null;

  const frames = {
    onFrame: (_frame: Float32Array, talk: TalkFrame) => {
      if (talk.talkOver) {
        io.onTalkOver();
      }
    },
    voicePlaying: io.voiceAudible,
  };

  const release = () => {
    void context?.close().catch(() => undefined);
    twin.getTracks().forEach((track) => track.stop());
  };

  try {
    context = openTapContext();
    const node = cutMicFrames(context, TAP_RATE, [stream, twin], frames, io.muted);

    return {
      close: () => {
        node.onaudioprocess = null;
        node.disconnect();
        release();
      },
    };
  } catch {
    // The tap is optional: without it the engine's own barge-in still works.
    release();

    return null;
  }
}

function openTapContext(): AudioContext {
  try {
    return new AudioContext({ sampleRate: TAP_RATE });
  } catch {
    return new AudioContext();
  }
}

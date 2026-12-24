// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Live voice engines".
import { resampleLinear, type LiveMicOptions, type Microphone } from "@novogent/core";

import { listenTo, newAudioContext, VOICE_CONSTRAINTS } from "../audio";
import { openTalkOverTap, type TalkOverTap } from "./voice-talk-over";

const MIC_WORKLET_NAME = "hermes-gemini-mic-capture";

const micWorklet = (samples: number) => `
class HermesGeminiMicCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = new Float32Array(${samples});
    this._offset = 0;
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    let index = 0;
    while (index < channel.length) {
      const take = Math.min(channel.length - index, this._buffer.length - this._offset);
      this._buffer.set(channel.subarray(index, index + take), this._offset);
      this._offset += take;
      index += take;
      if (this._offset >= this._buffer.length) {
        const chunk = this._buffer;
        this._buffer = new Float32Array(${samples});
        this._offset = 0;
        this.port.postMessage(chunk, [chunk.buffer]);
      }
    }
    return true;
  }
}
registerProcessor('${MIC_WORKLET_NAME}', HermesGeminiMicCapture);
`;

/** Reads `source` through an AudioWorklet; false where the browser has none. */
async function attachWorklet(
  ctx: AudioContext,
  source: MediaStreamAudioSourceNode,
  sink: GainNode,
  samples: number,
  onChunk: (chunk: Float32Array) => void,
): Promise<(() => void) | null> {
  if (!ctx.audioWorklet?.addModule || typeof AudioWorkletNode !== "function") return null;
  const url = URL.createObjectURL(
    new Blob([micWorklet(samples)], { type: "application/javascript" }),
  );
  try {
    await ctx.audioWorklet.addModule(url);
    const node = new AudioWorkletNode(ctx, MIC_WORKLET_NAME, {
      channelCount: 1,
      numberOfInputs: 1,
      numberOfOutputs: 1,
    });
    node.port.onmessage = (event) => {
      if (event.data instanceof Float32Array) onChunk(event.data);
    };
    source.connect(node);
    node.connect(sink);
    return () => {
      node.port.onmessage = null;
      node.disconnect();
    };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function attachScriptProcessor(
  ctx: AudioContext,
  source: MediaStreamAudioSourceNode,
  sink: GainNode,
  samples: number,
  onChunk: (chunk: Float32Array) => void,
): (() => void) | null {
  if (typeof ctx.createScriptProcessor !== "function") return null;
  const node = ctx.createScriptProcessor(samples, 1, 1);
  node.onaudioprocess = (event) => onChunk(event.inputBuffer.getChannelData(0));
  source.connect(node);
  node.connect(sink);
  return () => {
    node.onaudioprocess = null;
    node.disconnect();
  };
}

/** The echo-cancelled microphone in frames at `rate`, beside an uncancelled twin read for talk-over. */
export async function openGeminiMic(options: LiveMicOptions): Promise<Microphone> {
  const { rate, samples, onFrame, onTalkOver, voiceAudible, closed } = options;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS });
  let over = false;
  let muted = false;
  let detach: (() => void) | null = null;
  let tap: TalkOverTap | null = null;
  const meter = listenTo(stream);
  const context = newAudioContext(rate);
  const mic: Microphone = {
    level: meter.level,
    // The engine drops muted frames itself: it still reads the room's noise off them.
    setMuted: (next) => {
      muted = next;
    },
    close: () => {
      over = true;
      tap?.close();
      detach?.();
      meter.close();
      for (const track of stream.getTracks()) track.stop();
      void context?.close().catch(() => undefined);
    },
  };
  // Building the capture graph for a call that ended meanwhile is wasted work.
  if (closed() || !context) return mic;

  const source = context.createMediaStreamSource(stream);
  const sink = context.createGain();
  sink.gain.value = 0;
  const onChunk = (chunk: Float32Array) => onFrame(resampleLinear(chunk, context.sampleRate, rate));
  detach =
    (await attachWorklet(context, source, sink, samples, onChunk)) ??
    attachScriptProcessor(context, source, sink, samples, onChunk);
  sink.connect(context.destination);
  void openTalkOverTap(stream, { muted: () => muted, onTalkOver, voiceAudible }).then((opened) => {
    // The microphone closed while the twin opened.
    if (over) opened?.close();
    else tap = opened;
  });
  return mic;
}

import { Downsampler } from "@novogent/core";

// Hands every block of microphone samples to the page.
const TAP = `
class NovogentTap extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor("novogent-tap", NovogentTap);
`;

/**
 * Reads a microphone stream as raw samples at the speech rate, in frames of `frameSamples`, until
 * the returned function ends it. Nothing is played back. Rejects where the browser has no worklets.
 */
export async function tapSpeech(
  context: AudioContext,
  stream: MediaStream,
  frameSamples: number,
  onFrame: (frame: Float32Array) => void,
): Promise<() => void> {
  if (!("audioWorklet" in context)) throw new Error("No Web Audio");
  const url = URL.createObjectURL(new Blob([TAP], { type: "application/javascript" }));
  try {
    await context.audioWorklet.addModule(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  const down = new Downsampler(context.sampleRate);
  const pending: number[] = [];
  const source = context.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(context, "novogent-tap");
  node.port.onmessage = (message: MessageEvent<Float32Array>) => {
    for (const sample of down.push(message.data)) pending.push(sample);
    while (pending.length >= frameSamples)
      onFrame(Float32Array.from(pending.splice(0, frameSamples)));
  };
  source.connect(node);
  return () => {
    node.port.onmessage = null;
    node.disconnect();
    source.disconnect();
  };
}

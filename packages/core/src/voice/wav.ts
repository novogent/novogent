/** The rate a call's turns are recorded at: plenty for speech, and small to send. */
export const SPEECH_RATE = 16_000;

/**
 * Brings a microphone's samples down to `to` Hz by averaging, block by block as they arrive. A
 * plain decimating average: speech needs nothing finer, and it carries no state but the remainder.
 */
export class Downsampler {
  private readonly ratio: number;
  private step = 0;
  private sum = 0;
  private count = 0;

  constructor(from: number, to = SPEECH_RATE) {
    this.ratio = Math.max(1, from / to);
  }

  push(block: ArrayLike<number>): number[] {
    const out: number[] = [];
    for (let i = 0; i < block.length; i++) {
      this.step += 1;
      this.sum += block[i] ?? 0;
      this.count += 1;
      if (this.step >= this.ratio) {
        this.step -= this.ratio;
        out.push(this.sum / this.count);
        this.sum = 0;
        this.count = 0;
      }
    }
    return out;
  }
}

/** The frames, in order, as raw 16-bit little-endian mono PCM. */
export function encodePcm(frames: ArrayLike<number>[]): Uint8Array<ArrayBuffer> {
  const samples = frames.reduce((sum, frame) => sum + frame.length, 0);
  const bytes = new Uint8Array(samples * 2);
  writeSamples(new DataView(bytes.buffer), 0, frames);
  return bytes;
}

/** 16-bit mono PCM WAV of the frames, in order. */
export function encodeWav(
  frames: ArrayLike<number>[],
  rate = SPEECH_RATE,
): Uint8Array<ArrayBuffer> {
  const samples = frames.reduce((sum, frame) => sum + frame.length, 0);
  const bytes = new Uint8Array(44 + samples * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, samples * 2, true);
  writeSamples(view, 44, frames);
  return bytes;
}

function writeSamples(view: DataView, start: number, frames: ArrayLike<number>[]): void {
  let offset = start;
  for (const frame of frames) {
    for (let i = 0; i < frame.length; i++) {
      const value = Math.max(-1, Math.min(1, frame[i] ?? 0));
      view.setInt16(offset, value < 0 ? value * 0x8000 : value * 0x7fff, true);
      offset += 2;
    }
  }
}

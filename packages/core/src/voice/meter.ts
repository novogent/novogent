import type { SoundContext, SoundMeter } from "./platform.ts";

/**
 * A level meter on a voice: 0 to 1, read as often as a call's rings draw. Unless `listenOnly`,
 * sound passes through `node` on its way to the context's output.
 */
export class Meter {
  readonly node: SoundMeter;
  private readonly samples = new Float32Array(512);

  constructor(context: Pick<SoundContext, "createAnalyser" | "destination">, listenOnly = false) {
    this.node = context.createAnalyser();
    this.node.fftSize = this.samples.length;
    if (!listenOnly) this.node.connect(context.destination);
  }

  level(): number {
    this.node.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const sample of this.samples) sum += sample * sample;
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 4);
  }
}

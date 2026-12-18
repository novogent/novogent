import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chooseChromium } from "./browser.ts";

const RATE = 16_000;

/** A 16-bit mono WAV of `seconds`, each sample from `at(t)`. */
export function wav(seconds: number, at: (t: number) => number): Buffer {
  const samples = Math.round(seconds * RATE);
  const out = Buffer.alloc(44 + samples * 2);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + samples * 2, 4);
  out.write("WAVE", 8);
  out.write("fmt ", 12);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(RATE, 24);
  out.writeUInt32LE(RATE * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const value = Math.max(-1, Math.min(1, at(i / RATE)));
    out.writeInt16LE(Math.round(value * 0x7fff), 44 + i * 2);
  }
  return out;
}

/** Something like a voice: a wavering pitch with harmonics, rising and falling a few times a second. */
const voiceLike = (t: number) => {
  const pitch = 2 * Math.PI * (170 * t + 4 * Math.sin(2 * Math.PI * 3 * t));
  const syllables = 0.55 + 0.45 * Math.sin(2 * Math.PI * 4 * t);
  return (
    0.4 * syllables * (Math.sin(pitch) + 0.5 * Math.sin(2 * pitch) + 0.25 * Math.sin(3 * pitch))
  );
};

/**
 * A recording for Chromium's fake microphone, which plays it in a loop: half a second of quiet, a
 * sentence, then silence for the rest of `seconds` before it starts again.
 */
export function fakeMicRecording(seconds = 40): string {
  const file = join(mkdtempSync(join(tmpdir(), "novogent-voice-")), "mic.wav");
  writeFileSync(
    file,
    wav(seconds, (t) => (t > 0.5 && t < 2.3 ? voiceLike(t) : 0)),
  );
  return file;
}

/** The Chromium switches that give a page `recording` as its microphone, with no permission prompt. */
export function fakeMicSwitches(recording: string): string[] {
  return [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${recording}`,
    "--autoplay-policy=no-user-gesture-required",
  ];
}

/** Launch options for a spec whose browser hears `recording` through its microphone. */
export function fakeMicLaunch(recording: string) {
  const chromium = chooseChromium();
  return {
    ...(chromium.executablePath ? { executablePath: chromium.executablePath } : {}),
    args: fakeMicSwitches(recording),
  };
}

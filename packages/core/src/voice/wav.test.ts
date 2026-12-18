import assert from "node:assert/strict";
import { test } from "node:test";

import { Downsampler, encodePcm, encodeWav, SPEECH_RATE } from "./wav.ts";

test("a turn is a 16-bit mono WAV at the speech rate", () => {
  const wav = encodeWav([new Float32Array([0, 0.5, -1]), new Float32Array([1])]);
  const view = new DataView(wav.buffer);
  const text = (at: number, length: number) =>
    String.fromCharCode(...wav.subarray(at, at + length));
  assert.equal(text(0, 4), "RIFF");
  assert.equal(text(8, 4), "WAVE");
  assert.equal(view.getUint16(22, true), 1, "mono");
  assert.equal(view.getUint32(24, true), SPEECH_RATE);
  assert.equal(view.getUint32(40, true), 8, "four samples of two bytes");
  assert.equal(wav.length, 44 + 8);
  assert.equal(view.getInt16(44 + 2, true), Math.round(0.5 * 0x7fff - 0.5));
  assert.equal(view.getInt16(44 + 4, true), -0x8000);
  assert.equal(view.getInt16(44 + 6, true), 0x7fff);
});

test("a turn heard live goes as the same samples without the WAV header", () => {
  const frames = [new Float32Array([0, 0.5, -1]), new Float32Array([1])];
  assert.deepEqual(encodePcm(frames), encodeWav(frames).subarray(44));
});

test("a microphone's rate is brought down to the speech rate across blocks", () => {
  const down = new Downsampler(48_000);
  const first = down.push(new Float32Array(1000).fill(0.3));
  const second = down.push(new Float32Array(500).fill(0.3));
  assert.equal(first.length + second.length, 500);
  assert.ok(first.every((value) => Math.abs(value - 0.3) < 1e-6));
});

#!/usr/bin/env node
// A stand-in speech engine for the development Hermes, plugged into a profile through Hermes's own
// command providers (`stt.providers.<name>` and `tts.providers.<name>`, type `command`), so tests
// reach Hermes's real audio routes and its text_to_speech tool with nothing leaving the machine.
//
//   node fake-voice.mjs hear <recording> <transcript out> <words file>
//   node fake-voice.mjs speak <text file> <wav out>
//
// Hearing writes what the test left in <words file>, or a fixed sentence when there is none, and
// nothing for a recording that is only silence. Speaking writes a soft tone whose length follows
// the text, so a player has real audio to play for a believable time.

import { existsSync, readFileSync, writeFileSync } from "node:fs";

const RATE = 16_000;
const HEARD = "Hello, can you hear me?";

/** True when a 16-bit PCM WAV holds nothing louder than room noise; other formats count as speech. */
function silent(bytes) {
  if (bytes.length < 44 || bytes.toString("ascii", 0, 4) !== "RIFF") return false;
  let loudest = 0;
  for (let at = 44; at + 1 < bytes.length; at += 2)
    loudest = Math.max(loudest, Math.abs(bytes.readInt16LE(at)));
  return loudest < 300;
}

function hear(recording, out, wordsFile) {
  if (silent(readFileSync(recording))) {
    writeFileSync(out, "");
    return;
  }
  const words = wordsFile && existsSync(wordsFile) ? readFileSync(wordsFile, "utf8").trim() : "";
  writeFileSync(out, `${words || HEARD}\n`);
}

function speak(textFile, out) {
  const text = readFileSync(textFile, "utf8").trim();
  const seconds = Math.min(8, Math.max(0.6, text.length * 0.05));
  const samples = Math.round(seconds * RATE);
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const t = i / RATE;
    const fade = Math.min(1, t / 0.05, (seconds - t) / 0.05);
    wav.writeInt16LE(
      Math.round(0.08 * fade * Math.sin(2 * Math.PI * 220 * t) * 0x7fff),
      44 + i * 2,
    );
  }
  writeFileSync(out, wav);
}

const [mode, input, output, extra] = process.argv.slice(2);
if (mode === "hear" && input && output) hear(input, output, extra);
else if (mode === "speak" && input && output) speak(input, output);
else {
  process.stderr.write(
    "usage: fake-voice.mjs hear <recording> <out> [words] | speak <text> <out>\n",
  );
  process.exit(2);
}

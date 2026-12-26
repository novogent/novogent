import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { chooseChromium } from "./browser.ts";

const RATE = 16_000;

/** Only binary audio returned for this call counts as speech. */
export function receivedVoiceBytes(page: Page, botId: string) {
  let received = 0;
  page.on("websocket", (socket) => {
    if (new URL(socket.url()).pathname !== `/voice/${botId}`) return;
    socket.on("framereceived", (frame) => {
      if (typeof frame.payload !== "string") received += frame.payload.length;
    });
  });
  return () => received;
}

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
const sentence = (seconds: number) => wav(seconds, (t) => (t > 0.5 && t < 2.3 ? voiceLike(t) : 0));

/**
 * Electron, and Chromium on some machines, expose a silent fake device or none, so the samples go
 * through a real MediaStream. Each opening of the microphone says the sentence once: a repeat would
 * be a second turn of a slow call. A camera asked for alone shows a colour that keeps changing.
 */
export async function pageMicrophone(page: Page) {
  await page.addInitScript((encoded) => {
    if (window.top !== window) return;
    const camera = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const pen = canvas.getContext("2d");
      let hue = 0;
      const draw = () => {
        if (!pen) return;
        hue = (hue + 7) % 360;
        pen.fillStyle = `hsl(${hue} 80% 50%)`;
        pen.fillRect(0, 0, canvas.width, canvas.height);
      };
      draw();
      setInterval(draw, 60);
      return canvas.captureStream(15);
    };
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (constraints?.video && !constraints.audio) return camera();
      if (!constraints?.audio || constraints.video)
        throw new DOMException("Audio or video alone", "NotAllowedError");
      const context = new AudioContext();
      const source = context.createBufferSource();
      source.buffer = await context.decodeAudioData(
        Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)).buffer,
      );
      const mic = context.createMediaStreamDestination();
      source.connect(mic);
      await context.resume();
      source.start();
      for (const track of mic.stream.getAudioTracks()) {
        const stop = track.stop.bind(track);
        track.stop = () => {
          // As with a real microphone, stopping it a second time does nothing.
          if (track.readyState === "ended") return;
          stop();
          void context.close();
        };
      }
      return mic.stream;
    };
  }, sentence(3).toString("base64"));
}

export function fakeMicRecording(seconds = 40): string {
  const file = join(mkdtempSync(join(tmpdir(), "novogent-voice-")), "mic.wav");
  writeFileSync(file, sentence(seconds));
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

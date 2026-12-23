import type { RawData, WebSocket } from "ws";
import { z } from "zod";

import type { HermesApi } from "./api";
import { PLUGIN } from "./plugin-links";
import { assertProfileName } from "./profile-name";
import { corrected, speechPrompt, type Hearing } from "./speech-words";

// Speech as it happens, for a call: a turn heard while the person says it, through Novogent's
// plugin socket (Hermes's own transcribe-stream hears one language per Bot), and a sentence said as
// its audio is made, through Hermes's speak-stream. Audio passes through; nothing keeps a copy.

type Api = Pick<HermesApi, "socket">;

const listenFrameSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("partial"), text: z.string() }),
  z.object({ type: z.literal("final"), transcript: z.string() }),
  z.object({ type: z.literal("error"), message: z.string().optional() }),
]);

export interface ListenEvents {
  /** The words heard so far in this turn. */
  partial: (text: string) => void;
  /** The turn's words, filtered as Hermes's voice mode filters a recording; "" for silence. */
  final: (text: string) => void;
  /**
   * The provider has no live wire, or the session failed: the caller hears the turn's recording
   * instead. Once only, and nothing after it.
   */
  unheard: () => void;
}

export interface Listening {
  /** One block of 16-bit mono PCM at the rate the turn opened with. */
  push: (pcm: Uint8Array) => void;
  /** The turn is over: the final words follow. */
  end: () => void;
  /** Drops the turn; nothing follows. */
  cancel: () => void;
}

/**
 * Opens a live hearing of one turn for `profile`, in the person's language and with the words they
 * taught it. Every way it can fail ends in `unheard`, so a call always has the recording
 * to fall back on.
 */
export async function listen(
  api: Api,
  profile: string,
  { language, words }: Hearing,
  rate: number,
  events: ListenEvents,
): Promise<Listening> {
  assertProfileName(profile);
  let done = false;
  const settle = (fn: () => void) => {
    if (done) return;
    done = true;
    fn();
  };
  let socket: WebSocket | null = null;
  try {
    socket = await api.socket(`/api/plugins/${PLUGIN}/audio/listen`, {
      bot: profile,
      ...(language ? { language } : {}),
    });
  } catch {
    settle(events.unheard);
    return { push: () => {}, end: () => {}, cancel: () => {} };
  }
  const open = socket;
  open.on("message", (data, binary) => {
    if (binary) return;
    const frame = listenFrameSchema.safeParse(JSON.parse(String(data)));
    if (!frame.success) return;
    if (frame.data.type === "partial") {
      if (!done) events.partial(corrected(frame.data.text, words));
    } else if (frame.data.type === "final") {
      const said = corrected(frame.data.transcript.trim(), words);
      settle(() => events.final(said));
    } else settle(events.unheard);
  });
  open.on("close", () => settle(events.unheard));
  // The hint goes in the first frame: an address may be logged, and these are the person's words.
  open.send(JSON.stringify({ sample_rate: rate, prompt: speechPrompt(words) }));
  return {
    push: (pcm) => {
      if (!done && open.readyState === open.OPEN) open.send(pcm, { binary: true });
    },
    end: () => {
      if (!done && open.readyState === open.OPEN) open.send(JSON.stringify({ eos: true }));
    },
    cancel: () => {
      done = true;
      open.close();
    },
  };
}

const speakFrameSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start"), sample_rate: z.number().int().positive() }),
  z.object({ type: z.literal("end") }),
  z.object({ type: z.literal("fallback"), error: z.string().optional() }),
]);

export interface SpeakEvents {
  /** The audio's rate, before its first block. */
  start: (rate: number) => void;
  /** One block of 16-bit mono PCM. */
  audio: (pcm: Uint8Array) => void;
  /** Every block is out. */
  end: () => void;
  /** Nothing was said: Hermes has no voice it can use, or the provider refused. */
  failed: (reason: string | null) => void;
}

/**
 * Says `text` in `profile`'s voice through Hermes's speak-stream, as raw PCM blocks while they are
 * made. Returns a stop that ends it at once (the person talked over the Bot).
 */
export async function speak(
  api: Api,
  profile: string,
  text: string,
  events: SpeakEvents,
): Promise<() => void> {
  assertProfileName(profile);
  let done = false;
  const settle = (fn: () => void) => {
    if (done) return;
    done = true;
    fn();
  };
  let socket: WebSocket;
  try {
    socket = await api.socket("/api/audio/speak-stream", { profile });
  } catch {
    settle(() => events.failed(null));
    return () => {};
  }
  socket.on("message", (data, binary) => {
    if (done) return;
    if (binary) {
      events.audio(bytesOf(data));
      return;
    }
    const frame = speakFrameSchema.safeParse(JSON.parse(String(data)));
    if (!frame.success) return;
    const said = frame.data;
    if (said.type === "start") events.start(said.sample_rate);
    else if (said.type === "end") settle(events.end);
    else {
      const reason = said.error ?? null;
      settle(() => events.failed(reason));
    }
  });
  socket.on("close", () => settle(() => events.failed(null)));
  socket.send(JSON.stringify({ text, done: true }));
  return () => {
    done = true;
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ stop: true }));
    socket.close();
  };
}

function bytesOf(data: RawData): Uint8Array {
  if (Array.isArray(data)) return Buffer.concat(data);
  return data instanceof ArrayBuffer ? new Uint8Array(data) : data;
}

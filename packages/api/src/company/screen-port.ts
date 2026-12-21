import { display, type HermesHub } from "@novogent/hermes";

import { LIVE_CLOSE as CLOSE } from "../schemas/computer";
import { MEDIA_BACKLOG, type MediaPort, type MediaView, type MediaSink } from "./media";

export async function screenPort(
  hub: HermesHub,
  profile: string,
  view: Extract<MediaView, { kind: "screen" }>,
  sink: MediaSink,
  signal: AbortSignal,
): Promise<MediaPort> {
  const bot = hub.bot(profile);
  const viewer = display.screenViewers.claim(bot, view.viewer, view.owner);
  if (!viewer) {
    sink.end(CLOSE.refused);
    throw new display.ScreenError("not_yours");
  }
  const again = () => sink.end(CLOSE.again);
  viewer.reconnect?.();
  viewer.reconnect = again;
  const release = () => {
    if (viewer.reconnect === again) viewer.reconnect = null;
  };
  const stream = await display
    .openScreenStream(hub.install, bot, viewer)
    .catch((error: unknown) => {
      release();
      if (error instanceof display.ScreenError) {
        if (error.reason === "not_running") sink.end(CLOSE.off);
        if (error.reason === "unavailable") sink.end(CLOSE.unavailable);
      }
      throw error;
    });
  let open = true;
  const port: MediaPort = {
    write(bytes) {
      if (!(bytes instanceof Uint8Array)) return sink.end(1003);
      if (stream.bufferedAmount > MEDIA_BACKLOG) return sink.end(CLOSE.dropped);
      if (open && stream.readyState === stream.OPEN) stream.send(bytes, { binary: true });
    },
    close(clean) {
      if (!open) return;
      open = false;
      release();
      if (clean) stream.close(1000);
      else stream.terminate();
    },
  };
  stream.on("error", () => {
    if (open) sink.end(CLOSE.dropped);
  });
  stream.on("close", (code) => {
    if (open) sink.end(code === CLOSE.takenOver || code === CLOSE.off ? code : CLOSE.dropped);
  });
  stream.on("message", (data, binary) => {
    if (open && binary)
      sink.send(
        Array.isArray(data)
          ? Buffer.concat(data)
          : data instanceof ArrayBuffer
            ? new Uint8Array(data)
            : data,
      );
  });
  if (signal.aborted || viewer.reconnect !== again || !hub.isCurrent(bot)) {
    port.close(false);
    throw new display.ScreenError("not_yours");
  }
  return port;
}

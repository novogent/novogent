import {
  openScreenStream as openStream,
  type screenPagePainter,
  screenPath,
  type ScreenStream,
} from "@novogent/core";

/**
 * This app's key for its live views; the server ties a take over to it. It names a view and opens
 * nothing by itself, so the phone's plain random numbers do for it.
 */
export const PAGE_VIEWER = Array.from({ length: 4 }, () =>
  Math.random().toString(36).slice(2, 10).padEnd(8, "0"),
).join("");

/** Keeps a live view of `botId` drawn by `painter` until stopped. */
export function openScreenStream({
  botId,
  socket,
  painter,
  onState,
  onSize,
}: Pick<Parameters<typeof openStream>[0], "onState" | "onSize"> & {
  botId: string;
  /** Opens a socket of the server as the signed-in person. */
  socket: (path: string) => WebSocket;
  painter: ReturnType<typeof screenPagePainter>;
}): ScreenStream {
  return openStream({
    socket: () => socket(screenPath(botId, PAGE_VIEWER)),
    onState,
    onSize: (size) => {
      painter.resize(size);
      onSize(size);
    },
    draw: painter.draw,
    updated: painter.updated,
    rfb: () => ({ tight: painter.tight, quality: 6, compression: 2 }),
  });
}

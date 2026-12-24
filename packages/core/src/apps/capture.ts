import type { AppCapture } from "./bridge.ts";

/** The longest side of a photo for an app, enough to read a receipt and small enough to send. */
export const PHOTO_MAX = 2560;
/** How long a recording for an app lasts at most. */
export const RECORDING_MAX_MS = 10 * 60_000;

/** The name an app gets a photo or a recording under: what it is and when it was taken. */
export const capturedName = (kind: AppCapture, ending: string): string =>
  `${kind === "photo" ? "photo" : "recording"}-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.${ending}`;

import { wakeLiveStreams } from "@novogent/core";

import { onNetworkBack } from "./network";

/** Hidden at least this long, a page starts its live streams over when it comes back into view. */
const LONG_AWAY_MS = 15_000;

let started = false;

/**
 * Wakes the live streams when this page is likely to have missed something: the device came back
 * online, the page came out of the back-forward cache, or it came back into view (in the desktop
 * app, as its window reports it). A browser can freeze a hidden page and drop its connections
 * without an error, so after a long absence the streams start over; they read the history again
 * as they open, so nothing is lost or doubled.
 */
export function startLiveWake(): void {
  if (started) return;
  started = true;
  let hiddenAt = document.visibilityState === "hidden" ? Date.now() : null;
  onNetworkBack(() => wakeLiveStreams(true));
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) wakeLiveStreams(true);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      return;
    }
    const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
    hiddenAt = null;
    wakeLiveStreams(away >= LONG_AWAY_MS);
  });
  window.novogentDesktop?.onWake((wake) =>
    wakeLiveStreams(wake.reason === "resumed" || wake.awayMs >= LONG_AWAY_MS),
  );
}

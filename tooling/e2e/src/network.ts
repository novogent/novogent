import type { Page, Request, Response } from "@playwright/test";

/** How long the network must stay quiet before a capture, as Playwright's `networkidle` waits. */
const NETWORK_QUIET_MS = 500;
/** A page that never quiets is captured anyway after this long. */
const NETWORK_SETTLE_CAP_MS = 30_000;

export interface QuietOptions {
  /** Requests a spec holds open on purpose, such as a list kept loading. */
  readonly ignore?: RegExp;
}

const isStream = (response: Response): boolean =>
  (response.headers()["content-type"] ?? "").includes("text/event-stream");

/**
 * Tracks the page's requests from the call on; `quiet` then waits until no request has been in
 * flight for `NETWORK_QUIET_MS`. Start it before a navigation when a request may begin before the
 * page's `load` event, such as a module the entry imports on demand. A Bot's chat holds its live
 * event stream open for the page's life, so a request counts as finished once its response turns
 * out to be an event stream; Playwright's `networkidle` would never arrive there.
 */
export function watchNetwork(page: Page, options: QuietOptions = {}): { quiet(): Promise<void> } {
  const pending = new Set<Request>();
  const track = (request: Request) => {
    if (!options.ignore?.test(request.url())) pending.add(request);
  };
  const settle = (request: Request) => {
    pending.delete(request);
  };
  const respond = (response: Response) => {
    if (isStream(response)) pending.delete(response.request());
  };
  page.on("request", track);
  page.on("response", respond);
  page.on("requestfinished", settle);
  page.on("requestfailed", settle);
  return {
    async quiet() {
      try {
        const deadline = Date.now() + NETWORK_SETTLE_CAP_MS;
        let quietSince = Date.now();
        while (Date.now() < deadline) {
          await page.waitForTimeout(100);
          if (pending.size > 0) quietSince = Date.now();
          else if (Date.now() - quietSince >= NETWORK_QUIET_MS) return;
        }
      } finally {
        page.off("request", track);
        page.off("response", respond);
        page.off("requestfinished", settle);
        page.off("requestfailed", settle);
      }
    },
  };
}

/** Waits until no request the page makes from now on has been in flight for `NETWORK_QUIET_MS`. */
export async function waitForNetworkQuiet(page: Page, options: QuietOptions = {}): Promise<void> {
  await watchNetwork(page, options).quiet();
}

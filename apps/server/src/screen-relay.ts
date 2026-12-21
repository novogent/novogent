import { companyBot } from "@novogent/api/company/identity";
import { botIdSchema } from "@novogent/api/schemas/bots";
import { LIVE_CLOSE as CLOSE, viewerKeySchema } from "@novogent/api/schemas/computer";
import { display } from "@novogent/hermes";
import type { RawData, WebSocket } from "ws";

import { hermes } from "./services";
import { socketRoute, watchSocket, type SocketPerson } from "./sockets";

// The live view of a Bot's computer. A browser can never reach Hermes, so it opens
// `/screen/<botId>?viewer=<key>` here and the server splices that socket onto the Bot screen's raw
// RFB stream on the Hermes gateway (`/api/display/ws`). Each browser socket is bound to the
// signed-in person, one Bot and one single-use Hermes ticket that `openScreenStream` mints and
// redeems itself, so no ticket is logged, stored or sent to the browser. Only binary RFB frames
// pass, to that one upstream; the relay opens nothing else.

/** Pause the screen's stream while this much is still waiting to reach a slow browser. */
const HIGH_WATER = 4 << 20;
const LOW_WATER = 1 << 20;

const clean = (code: number) => code === 1000 || code === 1001;

/** The live view relay, under `/screen/<botId>?viewer=<key>`. */
export const screenRoute = socketRoute({
  prefix: "/screen/",
  parse: (rest, query) => {
    const botId = botIdSchema.safeParse(rest);
    const viewerKey = viewerKeySchema.safeParse(query.get("viewer"));
    return botId.success && viewerKey.success
      ? { botId: botId.data, viewerKey: viewerKey.data }
      : null;
  },
  serve: (browser, target, person) => void relay(browser, { ...target, ...person }),
});

async function relay(
  browser: WebSocket,
  target: { botId: string; viewerKey: string } & SocketPerson,
): Promise<void> {
  let upstream: WebSocket | null = null;
  let viewer: display.ScreenViewer | null = null;
  let unwatch = () => {};
  let finished = false;

  const finish = (code: number, reason: string, handBack: boolean) => {
    if (finished) return;
    finished = true;
    unwatch();
    if (viewer?.reconnect === again) viewer.reconnect = null;
    if (browser.readyState === browser.OPEN || browser.readyState === browser.CONNECTING) {
      browser.close(code, reason);
    }
    // A clean close hands the screen back to the Bot (Hermes's rule for a viewer that leaves); a
    // dropped link keeps a person's hold, since they may be mid sign-in and come back.
    if (upstream) {
      if (handBack) upstream.close(1000);
      else upstream.terminate();
    }
  };
  const again = () => finish(CLOSE.again, "again", false);

  browser.on("close", (code) => finish(code, "", clean(code)));
  browser.on("error", () => finish(CLOSE.dropped, "", false));

  try {
    const hub = await hermes(target.botId);
    const bot = companyBot(hub, target.botId);
    viewer = display.screenViewers.claim(bot, target.viewerKey, target.userId);
    if (!viewer) return finish(CLOSE.refused, "not yours", false);
    // The newest socket of a page is its live view; the one before it gives way.
    viewer.reconnect?.();
    viewer.reconnect = again;
    upstream = await display.openScreenStream(hub.install, bot, viewer);
  } catch (error) {
    if (error instanceof display.ScreenError && error.reason === "not_running") {
      return finish(CLOSE.off, "off", false);
    }
    if (error instanceof display.ScreenError && error.reason === "unavailable") {
      return finish(CLOSE.unavailable, "unavailable", false);
    }
    console.error(`screen relay: could not open ${target.botId}'s screen`);
    return finish(CLOSE.dropped, "unreachable", false);
  }
  if (finished) {
    upstream.terminate();
    return;
  }
  const stream = upstream;

  let waiting = 0;
  let paused = false;
  stream.on("message", (data: RawData, binary: boolean) => {
    if (!binary || browser.readyState !== browser.OPEN) return;
    const size = byteLength(data);
    waiting += size;
    if (!paused && waiting > HIGH_WATER) {
      paused = true;
      stream.pause();
    }
    browser.send(data, { binary: true }, () => {
      waiting -= size;
      if (paused && waiting < LOW_WATER) {
        paused = false;
        stream.resume();
      }
    });
  });
  stream.on("close", (code) => {
    const mapped = code === CLOSE.takenOver || code === CLOSE.off ? code : CLOSE.dropped;
    finish(mapped, "", false);
  });
  stream.on("error", () => finish(CLOSE.dropped, "", false));

  browser.on("message", (data: RawData, binary: boolean) => {
    if (!binary) return finish(1003, "binary only", false);
    if (stream.readyState === stream.OPEN) stream.send(data, { binary: true });
  });

  // Signing out, or the session expiring, ends the live view and hands the screen back.
  unwatch = watchSocket(browser, target, {
    signedOut: () => finish(CLOSE.signedOut, "signed out", true),
    gone: () => finish(CLOSE.dropped, "", false),
  });
}

function byteLength(data: RawData): number {
  if (Array.isArray(data)) return data.reduce((sum, part) => sum + part.length, 0);
  return data instanceof ArrayBuffer ? data.byteLength : data.length;
}

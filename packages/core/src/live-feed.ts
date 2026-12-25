import type { AppRouterClient } from "@novogent/api/routers/index";
import type { LiveEvent } from "@novogent/api/schemas/live";

import { keepLive, type StreamWaker } from "./live.ts";

/** What a follower of the live feed hears: an event, the stream opening, or the stream dropping. */
export type LiveSignal = LiveEvent | { type: "open" } | { type: "drop" };

/** `replayed` is true for what a new follower hears of the state so far, before anything new. */
export type LiveListener = (signal: LiveSignal, replayed: boolean) => void;

type StateEvent = Extract<LiveEvent, { type: "roster" | "groups" | "seen" | "requests" }>;

interface Feed {
  listeners: Set<LiveListener>;
  stop: AbortController;
  waker: StreamWaker;
  link: "connecting" | "open" | "drop";
  /** The newest roster, groups, read marks and requests, for a follower that joins later. */
  latest: Map<StateEvent["type"], StateEvent>;
}

const isState = (event: LiveEvent): event is StateEvent =>
  event.type === "roster" ||
  event.type === "groups" ||
  event.type === "seen" ||
  event.type === "requests";

// One stream per client however many screens follow it: a browser keeps six HTTP/1.1 connections to
// a server across all of its tabs, and every open stream holds one while the rest queue behind them.
const feeds = new WeakMap<AppRouterClient, Feed>();

function open(client: AppRouterClient): Feed {
  const feed: Feed = {
    listeners: new Set(),
    stop: new AbortController(),
    waker: {},
    link: "connecting",
    latest: new Map(),
  };
  const tell = (signal: LiveSignal) => {
    for (const listener of feed.listeners) listener(signal, false);
  };
  void keepLive(
    feed.stop.signal,
    async ({ signal, opened }) => {
      const stream = await client.live.watch(undefined, { signal });
      // Even a cancelled stream must enter the iterator so the transport can release it.
      if (!signal.aborted) {
        opened();
        feed.link = "open";
        tell({ type: "open" });
      }
      for await (const event of stream) {
        if (signal.aborted) return;
        if (isState(event)) feed.latest.set(event.type, event);
        tell(event);
      }
    },
    {
      waker: feed.waker,
      dropped: () => {
        feed.link = "drop";
        tell({ type: "drop" });
      },
    },
  );
  return feed;
}

/**
 * Follows the server's live stream (`live.watch`) through the one connection this client shares. A
 * new follower first hears where the stream stands and the newest roster, groups, read marks and
 * requests. The stream closes when the last follower leaves. Returns the release.
 */
export function followLive(client: AppRouterClient, listener: LiveListener): () => void {
  let feed = feeds.get(client);
  if (!feed) {
    feed = open(client);
    feeds.set(client, feed);
  }
  const current = feed;
  current.listeners.add(listener);
  if (current.link !== "connecting") listener({ type: current.link }, true);
  for (const event of current.latest.values()) listener(event, true);
  return () => {
    current.listeners.delete(listener);
    if (current.listeners.size > 0) return;
    current.stop.abort();
    if (feeds.get(client) === current) feeds.delete(client);
  };
}

/** Connects the client's live stream again at once, whether it looks open or waits out a pause. */
export function restartLive(client: AppRouterClient): void {
  feeds.get(client)?.waker.wake?.(true);
}

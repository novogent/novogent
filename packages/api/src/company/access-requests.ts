import type { Database } from "@novogent/db";
import type { LiveEvent } from "../schemas/live";
import type { CompanySource } from "./installations";

type Waiting = Extract<LiveEvent, { type: "requests" }>["requests"];
type Listener = (waiting: Waiting) => void;

interface Feed {
  listeners: Set<Listener>;
  current?: Waiting;
  refresh: () => void;
  stop: () => void;
}
const feeds = new WeakMap<Database, Feed>();

export function requestsChanged(db: Database) {
  feeds.get(db)?.refresh();
}

// Read every host even when the primary is unreachable. Share a poll and pending read
// across clients, and discard a read that raced a disconnection or a decision.
function start(
  source: CompanySource,
  read: (source: CompanySource, signal: AbortSignal) => Promise<Waiting>,
) {
  const controller = new AbortController();
  const { signal } = controller;
  let running = false;
  let changed = false;
  const refresh = () => {
    if (signal.aborted) return;
    if (running) {
      changed = true;
      return;
    }
    running = true;
    void read(source, signal)
      .catch(() => null)
      .then((value) => {
        running = false;
        if (signal.aborted) return;
        if (changed) {
          changed = false;
          refresh();
          return;
        }
        if (JSON.stringify(value) === JSON.stringify(feed.current)) return;
        feed.current = value;
        for (const listener of feed.listeners) listener(value);
      });
  };
  const disconnect = source.installations?.followConnections(refresh);
  const poll = setInterval(refresh, 60_000);
  const feed: Feed = {
    listeners: new Set(),
    refresh,
    stop: () => {
      controller.abort();
      clearInterval(poll);
      disconnect?.();
    },
  };
  return feed;
}

export function followRequests(
  { db, hermes, installations }: CompanySource,
  read: (source: CompanySource, signal: AbortSignal) => Promise<Waiting>,
  listener: Listener,
) {
  const feed = feeds.get(db) ?? start({ db, hermes, installations }, read);
  feeds.set(db, feed);
  feed.listeners.add(listener);
  if (feed.current !== undefined) listener(feed.current);
  else if (feed.listeners.size === 1) feed.refresh();
  return () => {
    feed.listeners.delete(listener);
    if (!feed.listeners.size && feeds.get(db) === feed) {
      feed.stop();
      feeds.delete(db);
    }
  };
}

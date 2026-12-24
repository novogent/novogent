import type { AppRouterClient } from "@novogent/api/routers/index";
import {
  callerRosterSchema,
  RESTING,
  type CallerRoster,
  type Section,
} from "@novogent/api/schemas/roster";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { followLive, restartLive } from "../live-feed.ts";
import {
  DONE_MS,
  markSeen,
  readMarks,
  rosterRows,
  waitingCards,
  welcomeBots,
  type RestedAt,
  type RosterRow,
  type SeenMarks,
  type WaitingCard,
} from "../roster";

/** Where a device keeps what the person saw; the web passes localStorage. */
export interface RosterStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface UseRosterOptions {
  client: AppRouterClient;
  storage?: RosterStorage;
  /** The Bot whose chat is on screen while the app is in front: it reads as seen as it moves. */
  viewing?: string | null;
  /** False while the device has no network. */
  online?: boolean;
  /** Keeps the list in `storage`, without a word of any message, to draw before the server answers. */
  keep?: boolean;
}

export interface RosterState {
  /** `offline`: the device has no network; `unreachable`: the server or Hermes does not answer. */
  status: "loading" | "ready" | "unreachable" | "offline";
  /** The live stream is open. */
  connected: boolean;
  rows: RosterRow[];
  /** The sections in the order they were made; each person orders them in their appearance. */
  sections: Section[];
  canSort: boolean;
  /** The Bot the person chose for their home; null while none is chosen. */
  primaryId: string | null;
  /** Whether the person may make Bots. */
  canMake: boolean;
  /** Whether the person is an owner, who alone removes Bots and opens what all of them share. */
  owner: boolean;
  waiting: WaitingCard[];
  /** What the person has read of each Bot Chat on this device. */
  seen: SeenMarks;
  unreadCount: number;
  /** The time the rows were worked out at, for relative times. */
  now: number;
  markSeen: (botId: string) => void;
  /** Reconnects at once and asks the server to read the Bots again. */
  retry: () => void;
  /** Chooses the Bot the person's home opens on, or none. */
  setPrimary: (botId: string | null) => Promise<void>;
  createSection: (name: string, botIds?: string[]) => Promise<Section>;
  renameSection: (id: string, name: string) => Promise<void>;
  /** Deletes a section without asking; resolves to its undo. */
  removeSection: (id: string) => Promise<() => Promise<void>>;
  /** Files Bots on a section (null: on none); their rows move at once, back again if it fails. */
  fileBots: (botIds: string[], sectionId: string | null) => Promise<void>;
}

const SEEN_KEY = "novogent:roster:seen";
const KEPT_KEY = "novogent:roster:kept";
const TICK_MS = 30_000;

/** Bots filed here whose new section the roster from the server does not show yet. */
interface Filing {
  sections: Record<string, string | null>;
  /** Writes still on their way. */
  open: number;
  /** All writes landed: the next roster from the server shows them. */
  landed: boolean;
}

const NO_FILING: Filing = { sections: {}, open: 0, landed: false };

function read(storage: RosterStorage | undefined, key: string): Record<string, number> {
  try {
    return readMarks(storage?.getItem(key) ?? null);
  } catch {
    return {};
  }
}

function write(storage: RosterStorage | undefined, key: string, value: object): void {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage refused (private mode, quota): the marks last for this visit.
  }
}

/** The list this device keeps: who the Bots are and when each chat last moved, and nothing said. */
function withoutWords(roster: CallerRoster): CallerRoster {
  return {
    ...roster,
    bots: roster.bots.map((entry) => ({
      ...entry,
      live: RESTING,
      elsewhere: [],
      last: entry.last && { ...entry.last, text: "" },
    })),
  };
}

function readKept(storage: RosterStorage | undefined): CallerRoster | null {
  try {
    const kept = storage?.getItem(KEPT_KEY);
    return kept ? callerRosterSchema.parse(JSON.parse(kept)) : null;
  } catch {
    return null;
  }
}

/**
 * The roster for any React client: the live roster stream with reconnect, the rows in order with
 * their faces, lines and unread marks, the "Waiting for you" cards and the section changes. The
 * person's order and folds of the sections are their appearance (`useAppearance`). The oRPC client
 * is passed in so each platform brings its own transport.
 */
export function useRoster({
  client,
  storage,
  viewing = null,
  online = true,
  keep = false,
}: UseRosterOptions): RosterState {
  const [roster, setRoster] = useState<CallerRoster | null>(() =>
    keep ? readKept(storage) : null,
  );
  const [connected, setConnected] = useState(false);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [seen, setSeen] = useState<SeenMarks>({});
  const scope = useRef<string | null>(null);
  const seenKey = roster?.companyId ? `${SEEN_KEY}:${roster.companyId}` : null;
  const [filing, setFiling] = useState<Filing>(NO_FILING);
  const [doneUntil, setDoneUntil] = useState<Record<string, number>>({});
  const rested = useRef<RestedAt>({});
  const endings = useRef<Record<string, number> | null>(null);
  const written = useRef<string | null>(null);
  /** Whether the server's own roster came, and not only the copy this device keeps. */
  const heard = useRef(false);

  // A roster that arrives after every filing landed carries them.
  useEffect(() => {
    setFiling((current) => (current.landed ? NO_FILING : current));
  }, [roster]);

  useEffect(
    () =>
      followLive(client, (signal) => {
        if (signal.type === "open") setConnected(true);
        else if (signal.type === "drop") {
          setConnected(false);
          setFailed(true);
        } else if (signal.type === "roster") {
          setFailed(false);
          heard.current = true;
          const id = signal.roster.companyId;
          if (id && id !== scope.current) {
            scope.current = id;
            rested.current = {};
            endings.current = null;
            setSeen(read(storage, `${SEEN_KEY}:${id}`));
            setFiling(NO_FILING);
            setDoneUntil({});
          }
          setRoster(signal.roster);
          if (keep && signal.roster.status === "ready") {
            const kept = JSON.stringify(withoutWords(signal.roster));
            if (kept !== written.current) storage?.setItem(KEPT_KEY, kept);
            written.current = kept;
          }
        }
      }),
    [client, storage, keep],
  );

  // A reply that ended while the person watched smiles for a moment; the first roster only notes them.
  // The device's own copy and a server still starting know no endings, so they are not that first one.
  useEffect(() => {
    if (!heard.current || roster?.status !== "ready") return;
    const seenEndings = endings.current;
    const next: Record<string, number> = {};
    const finished: string[] = [];
    for (const entry of roster.bots) {
      const ended = entry.live.ended;
      if (!ended) continue;
      next[entry.bot.id] = ended.seq;
      if (seenEndings && seenEndings[entry.bot.id] !== ended.seq && ended.status === "complete") {
        finished.push(entry.bot.id);
      }
    }
    endings.current = next;
    if (finished.length === 0) return;
    const until = Date.now() + DONE_MS;
    setDoneUntil((current) => ({
      ...current,
      ...Object.fromEntries(finished.map((id) => [id, until])),
    }));
    setNow(Date.now());
    const timer = setTimeout(() => setNow(Date.now()), DONE_MS + 50);
    return () => clearTimeout(timer);
  }, [roster]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  // Bots met for the first time start as read.
  useEffect(() => {
    if (!roster || roster.status !== "ready") return;
    const next = welcomeBots(
      seen,
      roster.bots.filter((entry) => entry.reachable),
    );
    if (!next) return;
    setSeen(next);
    if (seenKey) write(storage, seenKey, next);
  }, [roster, seen, storage, seenKey]);

  const view = useMemo(() => {
    const bots = (roster?.bots ?? []).map((entry) => {
      const sectionId =
        entry.bot.id in filing.sections ? (filing.sections[entry.bot.id] ?? null) : entry.sectionId;
      // Without the stream, or the network, nothing is known about what a Bot is doing now. A kept
      // list is drawn before the first connection, which is no reason to call its Bots away.
      const heard = connected || !failed;
      return { ...entry, sectionId, reachable: heard && online && entry.reachable };
    });
    const computed = rosterRows({
      bots,
      primaryId: roster?.primaryId ?? null,
      rested: rested.current,
      seen,
      doneUntil,
      viewing,
      now,
    });
    rested.current = computed.rested;
    return computed.rows;
  }, [roster, filing, connected, failed, online, seen, doneUntil, viewing, now]);

  const markBotSeen = useCallback(
    (botId: string) => {
      const at = roster?.bots.find((entry) => entry.bot.id === botId)?.last?.at;
      if (at === undefined) return;
      setSeen((current) => {
        const next = markSeen(current, botId, at);
        if (!next) return current;
        if (seenKey) write(storage, seenKey, next);
        return next;
      });
    },
    [roster, storage, seenKey],
  );

  // The chat on screen reads as seen whenever it moves.
  const viewedAt = viewing
    ? roster?.bots.find((entry) => entry.bot.id === viewing)?.last?.at
    : undefined;
  useEffect(() => {
    if (viewing && viewedAt !== undefined) markBotSeen(viewing);
  }, [viewing, viewedAt, markBotSeen]);

  const retry = useCallback(() => {
    setFailed(false);
    restartLive(client);
    void client.roster.refresh().catch(() => undefined);
  }, [client]);

  const setPrimary = useCallback(
    async (botId: string | null) => {
      await client.roster.setPrimary({ botId });
    },
    [client],
  );
  const createSection = useCallback(
    (name: string, botIds: string[] = []) => client.roster.sections.create({ name, botIds }),
    [client],
  );
  const renameSection = useCallback(
    async (id: string, name: string) => {
      await client.roster.sections.rename({ id, name });
    },
    [client],
  );
  const removeSection = useCallback(
    async (id: string) => {
      const { undo } = await client.roster.sections.remove({ id });
      return async () => {
        if (undo) await client.roster.sections.restore(undo);
      };
    },
    [client],
  );
  const fileBots = useCallback(
    async (botIds: string[], sectionId: string | null) => {
      setFiling((current) => ({
        sections: {
          ...current.sections,
          ...Object.fromEntries(botIds.map((id) => [id, sectionId])),
        },
        open: current.open + 1,
        landed: false,
      }));
      try {
        await client.roster.sections.file({ botIds, sectionId });
      } catch (error) {
        // What the server holds shows again; filings still on their way show once they land.
        setFiling((current) => ({ sections: {}, open: current.open - 1, landed: false }));
        throw error;
      }
      setFiling((current) => ({ ...current, open: current.open - 1, landed: current.open === 1 }));
    },
    [client],
  );

  // A dropped stream reads as unreachable at once; the last known roster stays on screen meanwhile.
  const status: RosterState["status"] = !online
    ? "offline"
    : failed && !connected
      ? "unreachable"
      : roster && roster.status !== "loading"
        ? roster.status
        : "loading";

  return {
    status,
    connected,
    rows: view,
    sections: roster?.sections ?? [],
    canSort: roster?.canSort ?? false,
    primaryId: roster?.primaryId ?? null,
    canMake: roster?.canMake ?? false,
    owner: roster?.owner ?? false,
    waiting: waitingCards(view),
    seen,
    unreadCount: view.filter((row) => row.unread).length,
    now,
    markSeen: markBotSeen,
    retry,
    setPrimary,
    createSection,
    renameSection,
    removeSection,
    fileBots,
  };
}

/** The shortest query the palette sends to the server; shorter ones match names only. */
export const MESSAGE_SEARCH_MIN = 2;

import { type RefObject, useEffect, useRef, useState } from "react";

import { needsOf, startedWaiting, type PersonNeed } from "../notifications/needs.ts";
import type { PresenceTracker } from "../notifications/presence.ts";
import type { RosterState } from "../react/use-roster.ts";
import type { RosterRow } from "../roster.ts";

/** The offer of notifications waits this long after a reply lands, so the reply is read first. */
const OFFER_DELAY_MS = 1_200;

/**
 * Tells the server where the person is, with the tracker `start` wires to the platform's input,
 * and which conversation is in front of them. Returns the tracker, to say that they did something.
 */
export function usePresence(
  start: () => { presence: PresenceTracker; stop: () => void },
  {
    conversation,
    replying,
    onCall,
  }: { conversation: string | null; replying: boolean; onCall: boolean },
): RefObject<PresenceTracker | null> {
  const tracker = useRef<PresenceTracker | null>(null);
  useEffect(() => {
    const { presence, stop } = start();
    tracker.current = presence;
    return () => {
      tracker.current = null;
      stop();
    };
  }, [start]);
  useEffect(() => tracker.current?.setViewing(conversation), [start, conversation]);
  useEffect(() => tracker.current?.setReplying(replying), [start, replying]);
  useEffect(() => tracker.current?.setOnCall(onCall), [start, onCall]);
  return tracker;
}

/** Whether a reply is coming in from the Bot whose chat is on screen. */
export const isReplying = (rows: readonly RosterRow[], viewing: string | null): boolean =>
  rows.some((row) => row.id === viewing && (row.face === "thinking" || row.face === "working"));

/**
 * Calls `announce` for each conversation in which a Bot starts waiting on the person, other than
 * the one on screen, and `dismiss` for each in which it no longer does. `roster` is null while it is not the server's own.
 */
export function useNeedNotices(
  roster: RosterState | null,
  viewing: string | null,
  notices: {
    inFront: () => boolean;
    announce: (need: PersonNeed) => void;
    dismiss: (conversation: string) => void;
  },
): void {
  const seen = useRef<Set<string> | null>(null);
  const latest = useRef(notices);
  useEffect(() => {
    latest.current = notices;
  });
  useEffect(
    () => () => {
      for (const id of seen.current ?? []) latest.current.dismiss(id);
    },
    [],
  );
  useEffect(() => {
    const { now, fresh } = startedWaiting(seen.current, needsOf(roster?.rows ?? []), viewing);
    // A disconnected machine can temporarily hide an ask. Its return is not another ask.
    for (const row of roster?.rows ?? []) {
      if (row.face !== "offline") continue;
      for (const id of seen.current ?? [])
        if (id === row.id || id.startsWith(`${row.id}/`)) now.add(id);
    }
    for (const id of seen.current ?? []) {
      if (!now.has(id)) latest.current.dismiss(id);
    }
    seen.current = roster ? now : null;
    if (!latest.current.inFront()) return;
    for (const need of fresh) latest.current.announce(need);
  }, [roster, viewing]);
}

/** The offer of notifications, made once per visit right after a reply lands. */
export function useNotificationOffer(
  rows: readonly RosterRow[],
  /** Whether the person never chose and the system would still ask them. */
  open: () => boolean,
  inFront: () => boolean,
): { bot: RosterRow["bot"] | null; close: () => void } {
  const [bot, setBot] = useState<RosterRow["bot"] | null>(null);
  const offered = useRef(false);
  const faces = useRef(new Map<string, string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ open, inFront });
  useEffect(() => {
    latest.current = { open, inFront };
  });
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    const before = faces.current;
    faces.current = new Map(rows.map((row) => [row.id, row.face]));
    if (offered.current || !latest.current.open() || before.size === 0) return;
    const landed = rows.find((row) => row.face === "done" && before.get(row.id) !== "done");
    if (!landed) return;
    offered.current = true;
    // Not cancelled by the next roster change: the rows move on while the reply settles.
    timer.current = setTimeout(() => {
      if (latest.current.inFront() && latest.current.open()) setBot(landed.bot);
      else offered.current = false;
    }, OFFER_DELAY_MS);
  }, [rows]);
  return { bot, close: () => setBot(null) };
}

import { followAccess, readPrimary } from "@novogent/auth/bot-access";

import { accessFor, type Access } from "../access/access";
import { groupsFor, rosterFor } from "../access/filters";
import type { Context } from "../context";
import type { LiveEvent } from "../schemas/live";
import type { Roster } from "../schemas/roster";

/** What the watches publish for the whole company, before one person's rights are applied. */
type Shared =
  | { type: "roster"; roster: Roster }
  | Extract<LiveEvent, { type: "groups" | "requests" }>;

function seen(access: Access, primaryId: string | null, event: Shared): LiveEvent | null {
  switch (event.type) {
    case "roster":
      return { type: "roster", roster: rosterFor(access, event.roster, primaryId) };
    case "groups":
      return { type: "groups", groups: groupsFor(access, event.groups) };
    case "requests":
      return access.owner ? event : null;
  }
}

/**
 * Emits the roster, the groups and the waiting requests as the person of the stream may see them,
 * and again when anyone's access changes. Access is read for every emission, and an event that
 * arrives while it is read replaces the one waiting. While access cannot be read nothing is sent.
 */
export function forCaller(
  context: Pick<Context, "db">,
  userId: string,
  emit: (event: LiveEvent) => void,
) {
  const latest = new Map<Shared["type"], Shared>();
  const waiting = new Set<Shared["type"]>();
  let reading = false;
  let stopped = false;
  const publish = async () => {
    if (reading) return;
    reading = true;
    try {
      while (waiting.size > 0 && !stopped) {
        const access = await accessFor(context, userId);
        const withRoster = waiting.has("roster");
        const primaryId = withRoster ? await readPrimary(context.db, userId) : null;
        if (stopped) return;
        const types = [...waiting].filter((type) => type !== "roster" || withRoster);
        for (const type of types) waiting.delete(type);
        for (const type of types) {
          const event = latest.get(type);
          const shown = event && seen(access, primaryId, event);
          if (shown) emit(shown);
        }
      }
    } catch (error) {
      // No caller waits on an emission; the next event or change of access tries again.
      // @allow-console
      console.error(error);
    } finally {
      reading = false;
    }
  };
  const release = followAccess(context.db, () => {
    for (const type of latest.keys()) waiting.add(type);
    void publish();
  });
  return {
    receive(event: Shared) {
      latest.set(event.type, event);
      waiting.add(event.type);
      void publish();
    },
    stop() {
      stopped = true;
      release();
    },
  };
}

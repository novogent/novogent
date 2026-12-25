import { followAccess, readPrimary } from "@novogent/auth/bot-access";
import { readConversations, solePerson } from "@novogent/auth/conversations";
import { readShared } from "@novogent/auth/shared-conversations";

import { accessFor, type Access } from "../access/access";
import { groupsFor, rosterFor, type Held } from "../access/filters";
import { followWaits, waitsFor } from "../carry-on/waits";
import { closedRooms, openRooms } from "../company/rooms";
import { takesPart } from "../company/shared";
import type { Context } from "../context";
import type { LiveEvent } from "../schemas/live";
import type { SharedRoster } from "../schemas/roster";

/** What the watches publish for the whole company, before one person's rights are applied. */
type Shared =
  | { type: "roster"; roster: SharedRoster }
  | Extract<LiveEvent, { type: "groups" | "requests" }>;

/** The person's own part of the roster. */
interface Own {
  primaryId: string | null;
  held: Held;
}

async function seen(
  { db }: Pick<Context, "db">,
  access: Access,
  userId: string,
  event: Shared,
): Promise<LiveEvent | null> {
  switch (event.type) {
    case "roster": {
      const own = await ownOf(db, access, userId, event.roster);
      const { primaryId, held } = own;
      const roster = rosterFor(access, event.roster, primaryId, held, waitsFor(db, userId));
      return { type: "roster", roster };
    }
    case "groups": {
      const rooms = event.groups.groups.map(({ id, members, createdAt }) => ({
        id,
        botIds: members.map(({ botId }) => botId),
        createdAt,
      }));
      const [open, closed] = await Promise.all([
        openRooms(db, access, rooms),
        closedRooms(
          db,
          access,
          rooms.map(({ id }) => id),
        ),
      ]);
      return { type: "groups", groups: groupsFor(event.groups, open, closed) };
    }
    case "requests":
      return access.owner ? event : null;
  }
}

async function ownOf(
  db: Context["db"],
  access: Access,
  userId: string,
  { bots }: SharedRoster,
): Promise<Own> {
  const named = bots.flatMap(({ elsewhere }) => elsewhere.flatMap((work) => work.groupId ?? []));
  const [primaryId, by, alone, shared] = await Promise.all([
    readPrimary(db, userId),
    readConversations(db, userId),
    solePerson(db),
    readShared(db, named),
  ]);
  const rooms = [...shared.values()].filter((each) => takesPart(access, each));
  return {
    primaryId,
    held: { by, alone: alone === userId, rooms: new Set(rooms.map(({ id }) => id)) },
  };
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
        const types = [...waiting];
        waiting.clear();
        try {
          const access = await accessFor(context, userId);
          for (const type of types) {
            const event = latest.get(type);
            const shown = event && (await seen(context, access, userId, event));
            if (stopped) return;
            // One that came meanwhile, with a newer access, takes this one's place.
            if (shown && !waiting.has(type)) emit(shown);
          }
        } catch (error) {
          for (const type of types) waiting.add(type);
          throw error;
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
  const releaseWaits = followWaits(context.db, () => {
    if (!latest.has("roster")) return;
    waiting.add("roster");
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
      releaseWaits();
    },
  };
}

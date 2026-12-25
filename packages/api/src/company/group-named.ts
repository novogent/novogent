import type { SharedConversation } from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import { groups } from "@novogent/hermes";

import { seatBotId } from "../live/group-live";
import { notifierFor } from "../push/notifier";
import { groupView } from "../schemas/group-id";
import type { NamedPerson } from "../schemas/groups";
import { namedRanges } from "../schemas/named-people";
import { seenDesk } from "./seen";

/**
 * The readers of a group a message names besides its writer, and the text as Hermes takes it: an
 * "@" before a person whose name starts like a Bot's handle goes, because Hermes would ask that Bot.
 */
export function peopleNamed(
  shared: SharedConversation | null,
  room: Pick<groups.HermesRoom, "members">,
  text: string,
  writer: string,
): { named: NamedPerson[]; words: string } {
  const others = (shared?.people ?? []).filter(({ id }) => id !== writer);
  const ranges = namedRanges(
    text,
    others,
    room.members.map(({ handle }) => handle),
  );
  const named = new Map(
    ranges.map(({ person, word }) => [person.id, { id: person.id, name: word }]),
  );
  let words = text;
  for (const { start, end } of ranges.reverse()) {
    const { everyone, handles } = groups.askedIn(room, text.slice(start, end));
    if (everyone || handles.length > 0) words = words.slice(0, start) + words.slice(start + 1);
  }
  return { named: [...named.values()], words };
}

/** Tells each person a message named, by a note of their own and an unread mark on the group. */
export async function tellNamed(
  db: Database,
  given: {
    people: readonly NamedPerson[];
    /** The writer's name. */
    by: string;
    room: groups.HermesRoom;
    /** The message's id in the conversation. */
    at: string;
    text: string;
  },
): Promise<void> {
  const { people, by, room, at, text } = given;
  let notifier: ReturnType<typeof notifierFor> | null = null;
  try {
    notifier = notifierFor(db);
  } catch {
    // An installation that sends no notes still marks the group.
  }
  for (const { id: forUser } of people) {
    await seenDesk(db).unread(forUser, groupView(room.room_id));
    // Nobody waits for a device to answer.
    void notifier?.hear({
      kind: "note",
      eventId: `named:${forUser}:${at}`,
      fact: {
        kind: "named",
        botId: "",
        botName: "",
        forUser,
        who: by,
        group: room.name,
        room: {
          id: room.room_id,
          botIds: room.members.flatMap((seat) => seatBotId(seat) ?? []),
          createdAt: Math.round(room.created_at * 1000),
        },
        at,
        text,
      },
    });
  }
}

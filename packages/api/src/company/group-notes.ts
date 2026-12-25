import { createHash, randomUUID } from "node:crypto";

import { type Actor, entryMoment, recordChange } from "@novogent/db/audit";
import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { auditEntry } from "@novogent/db/schema/company";
import { groups, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import type { GroupNotes } from "../schemas/groups";
import { inRoom } from "./rooms";

// A group's notes live in Hermes (`groups.context`), which hands them to every member at each turn.
// Novogent keeps only who changed them and which entry of the room's log did, so an earlier text is
// read back from that log and goes with the group.

export const GROUP_NOTES = "groupNotes";
const logged = z.object({ seq: z.number() });

const versionOf = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);

async function lastChange(db: Database, groupId: string) {
  const [row] = await db
    .select({ entry: auditEntry, name: user.name })
    .from(auditEntry)
    .leftJoin(user, and(eq(auditEntry.actorKind, "person"), eq(user.id, auditEntry.actorId)))
    .where(and(eq(auditEntry.subject, GROUP_NOTES), eq(auditEntry.subjectId, groupId)))
    .orderBy(desc(auditEntry.at))
    .limit(1);
  return row;
}

export async function readGroupNotes(
  { db, hub }: { db: Database; hub: HermesHub },
  groupId: string,
): Promise<GroupNotes> {
  const { context } = await inRoom(() => groups.roomState(hub, groupId));
  const text = context?.notes ?? "";
  const last = await lastChange(db, groupId);
  return {
    text,
    version: versionOf(text),
    size: groups.roomNotesBytes(text),
    max: groups.ROOM_NOTES_MAX_BYTES,
    change: last
      ? {
          kind: last.entry.actorKind,
          id: last.entry.actorId,
          name: last.name,
          at: last.entry.at.getTime(),
          undid: last.entry.undoes !== null,
        }
      : null,
  };
}

/**
 * Writes the notes on the `version` the writer read, and refuses with CONFLICT once somebody else
 * changed them. `text` null puts back what stood before their last change.
 */
export async function writeGroupNotes(
  { db, hub, actor }: { db: Database; hub: HermesHub; actor: Actor },
  groupId: string,
  { text, version }: { text: string | null; version: string },
): Promise<void> {
  if (text !== null && groups.roomNotesBytes(text) > groups.ROOM_NOTES_MAX_BYTES)
    throw new ORPCError("PAYLOAD_TOO_LARGE", {
      message: `The notes hold ${groups.ROOM_NOTES_MAX_BYTES} bytes and this text takes ${groups.roomNotesBytes(text)}. Shorten the oldest part and save again.`,
    });
  // A refusal inside the ordered write would hold back a message that waits behind it.
  const refused = await inRoom(() =>
    groups.withRoomRouting(hub, groupId, "setup", async () => {
      const { context } = await groups.roomState(hub, groupId);
      const now = context?.notes ?? "";
      if (versionOf(now) !== version) return true;
      const last = text === null ? await lastChange(db, groupId) : undefined;
      if (text === null && !last) return true;
      const next =
        text ?? (await groups.roomNotesBefore(hub, groupId, logged.parse(last?.entry.after).seq));
      if (next.trim() === now) return false;
      const routing = context?.routing;
      const { seq } = await groups.setRoomContext(hub, groupId, {
        eventId: randomUUID(),
        purpose: context?.purpose ?? "",
        notes: next,
        routing: routing === "lead" || routing === "auto" ? routing : "everyone",
        lead: context?.lead_member_id ?? null,
      });
      await db.transaction(async (tx) =>
        recordChange(tx, {
          actor,
          at: await entryMoment(tx),
          subject: GROUP_NOTES,
          subjectId: groupId,
          before: null,
          after: { seq },
          undoes: last?.entry.id ?? null,
        }),
      );
      return false;
    }),
  );
  if (refused)
    throw new ORPCError("CONFLICT", {
      message: "The notes changed since you read them. Read them again and write on the new text.",
    });
}

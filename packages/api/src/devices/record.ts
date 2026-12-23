import type { Database } from "@novogent/db";
import { entryMoment, recordChange } from "@novogent/db/audit";
import { z } from "zod";

/** What the change log says about people's computers (ADR-031). It never holds a command or a path. */
export const PERSON_COMPUTER = "personComputer";
export const personComputerKind = z.enum(["allowed", "turnedOff", "used"]);

/** Records what `userId` or a turn of theirs did; the Bot is the record. */
export async function recordComputer(
  db: Database,
  userId: string,
  botId: string,
  kind: z.infer<typeof personComputerKind>,
): Promise<void> {
  await db.transaction(
    async (tx) => {
      await recordChange(tx, {
        actor: { kind: "person", id: userId },
        at: await entryMoment(tx),
        subject: PERSON_COMPUTER,
        subjectId: botId,
        before: null,
        after: { kind },
        undoes: null,
      });
    },
    { behavior: "immediate" },
  );
}

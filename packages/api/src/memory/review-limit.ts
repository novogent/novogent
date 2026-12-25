import type { Database } from "@novogent/db";
import { auditEntry } from "@novogent/db/schema/company";
import { isHealthFact, memoryKey, type MemoryService } from "@novogent/memory";
import { and, count, eq, gte, isNull } from "drizzle-orm";

import { ToolRefusal } from "../company/desk";
import { inMemory, MEMORY_SUBJECT } from "./writes";

/** A review and its retries fall within this long; the one of the night before does not. */
const ONE_REVIEW_MS = 20 * 3_600_000;
/** The share of a memory one review may forget, so a review that goes wrong costs little. */
const REVIEW_SHARE = 5;

/**
 * Refuses the memory Bot's review a forget past its share of the memory, and any of a fact about
 * somebody's health: those end only when a person says so.
 */
export async function refuseReviewForget(
  db: Database,
  memory: Pick<MemoryService, "factMemory" | "noteCount">,
  botId: string,
  factId: string,
): Promise<void> {
  const found = await memory.factMemory(factId);
  if (!found) return;
  if (isHealthFact(found.conclusion.content))
    throw new ToolRefusal(
      "This fact is about somebody's health, so a review does not forget it. Leave it; a person ends it on the Memory page.",
    );
  const [gone] = await db
    .select({ facts: count() })
    .from(auditEntry)
    .where(
      and(
        eq(auditEntry.subject, MEMORY_SUBJECT),
        inMemory(memoryKey(found.ref)),
        eq(auditEntry.actorKind, "bot"),
        eq(auditEntry.actorId, botId),
        isNull(auditEntry.after),
        gte(auditEntry.at, new Date(Date.now() - ONE_REVIEW_MS)),
      ),
    );
  const forgotten = gone?.facts ?? 0;
  const held = (await memory.noteCount([found.ref], null)) + forgotten;
  if (forgotten >= Math.max(1, Math.floor(held / REVIEW_SHARE)))
    throw new ToolRefusal(
      `One review forgets at most a fifth of a memory, and this one has forgotten ${forgotten} of ${held} facts here. Leave the rest for the next review.`,
    );
}

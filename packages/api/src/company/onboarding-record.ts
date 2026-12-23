import type { Database } from "@novogent/db";
import { onboarding, type SettledSteps } from "@novogent/db/schema/onboarding";
import { eq } from "drizzle-orm";

import type { OnboardingStep, OnboardingStepState, WorkspacePurpose } from "../schemas/setup";

// The stored part of the owner's setup with the main Bot. What each step means and what finishes the
// ones nobody marks is `onboarding.ts`.

const ONBOARDING_ID = "company";
const ROW = eq(onboarding.id, ONBOARDING_ID);

export type OnboardingRecord = typeof onboarding.$inferSelect;

export async function readRecord(db: Pick<Database, "select">): Promise<OnboardingRecord | null> {
  const [row] = await db.select().from(onboarding).where(ROW).limit(1);
  return row ?? null;
}

/**
 * Starts the setup, or starts it again: what was done stays done and what was skipped is open once
 * more. A `purpose` left out keeps the one chosen before.
 */
export async function startRecord(
  db: Database,
  userId: string,
  { botId, purpose }: { botId: string; purpose?: WorkspacePurpose | null },
): Promise<void> {
  await db.transaction(async (tx) => {
    const before = await readRecord(tx);
    const settled = Object.fromEntries(
      Object.entries(before?.settled ?? {}).filter(([, state]) => state === "done"),
    ) as SettledSteps;
    const next = {
      botId,
      purpose: purpose === undefined ? (before?.purpose ?? null) : purpose,
      settled,
      startedAt: new Date(),
      ended: null,
      endedAt: null,
      updatedBy: userId,
    };
    await tx
      .insert(onboarding)
      .values({ id: ONBOARDING_ID, ...next })
      .onConflictDoUpdate({ target: onboarding.id, set: next });
  });
}

/** Settles a step of the running setup or opens it again; false when none runs. */
export async function markRecord(
  db: Database,
  userId: string,
  step: OnboardingStep,
  state: OnboardingStepState,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const row = await readRecord(tx);
    if (!row || row.ended) return false;
    const { [step]: _before, ...settled } = row.settled;
    await tx
      .update(onboarding)
      .set({
        settled: state === "open" ? settled : { ...settled, [step]: state },
        updatedBy: userId,
      })
      .where(ROW);
    return true;
  });
}

/** Ends the running setup: every step is settled, or the owner wants no more of it. */
export async function endRecord(
  db: Database,
  ended: "done" | "closed",
  userId: string | null = null,
): Promise<void> {
  await db.transaction(async (tx) => {
    const row = await readRecord(tx);
    if (!row || row.ended) return;
    await tx
      .update(onboarding)
      .set({ ended, endedAt: new Date(), ...(userId ? { updatedBy: userId } : {}) })
      .where(ROW);
  });
}

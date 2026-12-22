import type { Database } from "@novogent/db";
import { MEMORY_NAMES } from "@novogent/db/binding-schema";
import { botBinding, hermesInstallation } from "@novogent/db/schema/installations";
import { memoryReceipt } from "@novogent/db/schema/memory";
import { and, eq, isNull } from "drizzle-orm";

import type { CompanySource } from "../company/installations";
import { memoryOf, readMemoryRow, writeMemoryFile } from "./runtime";

// A single-home company named each Bot's memory in Honcho by its Hermes profile. The transfer
// (packages/installer/src/single-home) leaves a receipt, and the server copies those memories under
// the company Bot IDs once it runs.

const RETRY_MS = 5 * 60_000;

const waiting = async (db: Database): Promise<boolean> =>
  (
    await db
      .select({ applied: memoryReceipt.applied })
      .from(memoryReceipt)
      .where(eq(memoryReceipt.digest, MEMORY_NAMES))
  )[0]?.applied === false;

/** Copies what is still under the old names; false while memory is off, so it is asked again. */
export async function carryMemoryNames(source: CompanySource): Promise<boolean> {
  const { db } = source;
  if (!(await waiting(db))) return true;
  const memory = await memoryOf(source);
  if (!memory) return false;
  const bots = await db
    .select({ botId: botBinding.botId, profile: botBinding.profile })
    .from(botBinding)
    .innerJoin(hermesInstallation, eq(hermesInstallation.id, botBinding.installationId))
    .where(and(eq(hermesInstallation.primary, true), isNull(botBinding.retiredAt)));
  await writeMemoryFile(await source.hermes(), (await readMemoryRow(db))?.memoryBot ?? null);
  await memory.copyFromProfiles(new Map(bots.map(({ profile, botId }) => [profile, botId])));
  await db
    .update(memoryReceipt)
    .set({ applied: true })
    .where(eq(memoryReceipt.digest, MEMORY_NAMES));
  return true;
}

/** Carries the names in the background, again later while Honcho or Hermes is away; returns the stop. */
export function followMemoryNames(source: CompanySource, log: (line: string) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const attempt = async () => {
    const done = await carryMemoryNames(source).catch((error: unknown) => {
      log(`memory: the Bots' earlier memories are not carried yet (${String(error)})`);
      return false;
    });
    if (done || stopped) return;
    timer = setTimeout(() => void attempt(), RETRY_MS);
    timer.unref();
  };
  void attempt();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

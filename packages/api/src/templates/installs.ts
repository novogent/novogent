import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { templateInstall, type StoredInstallProblem } from "@novogent/db/schema/templates";
import { desc, eq } from "drizzle-orm";

import type { Actor } from "@novogent/db/audit";
import { applyPlan, type ApplyContext, type ApplyListener } from "./apply";
import type { TemplateCatalog } from "./catalog";

// Which template came in, at which version, and which of its parts are in place (template_install).

export type Install = typeof templateInstall.$inferSelect;

/** Records a template that comes in; a plan is recorded when its draft starts. */
export async function recordInstall(
  db: Database,
  actor: Actor,
  from: Pick<Install, "kind" | "template" | "version"> & Partial<Pick<Install, "subject">>,
): Promise<Install> {
  const [row] = await db
    .insert(templateInstall)
    .values({
      id: randomBytes(12).toString("base64url"),
      ...from,
      actorKind: actor.kind,
      actorId: actor.id,
    })
    .returning();
  if (!row) throw new Error("The install was not recorded");
  return row;
}

/** The company's plan as it was last started; null for a company without one. */
export async function currentPlan(db: Database): Promise<Install | null> {
  const [row] = await db
    .select()
    .from(templateInstall)
    .where(eq(templateInstall.kind, "company"))
    .orderBy(desc(templateInstall.createdAt), desc(templateInstall.id))
    .limit(1);
  return row ?? null;
}

/** Keeps which parts are in place, so a run that stops halfway goes on from there. */
async function keepDone(db: Database, id: string, done: readonly string[]): Promise<void> {
  await db
    .update(templateInstall)
    .set({ done: [...done] })
    .where(eq(templateInstall.id, id));
}

/** Whether a company plan ever came in, whole or in part: its owner has given the one yes by then. */
export async function companyIsSetUp(db: Database): Promise<boolean> {
  const plans = await db
    .select({ done: templateInstall.done, appliedAt: templateInstall.appliedAt })
    .from(templateInstall)
    .where(eq(templateInstall.kind, "company"));
  return plans.some(({ done, appliedAt }) => appliedAt !== null || done.length > 0);
}

/** {@link applyPlan} under its record, which keeps what is in place as it goes and what failed. */
export async function applyInstall(
  at: { context: ApplyContext; catalog: TemplateCatalog },
  install: Pick<Install, "id" | "done">,
  plan: Omit<Parameters<typeof applyPlan>[1], "done">,
  listener: Omit<ApplyListener, "done"> = {},
): Promise<{ problems: StoredInstallProblem[] }> {
  const { db } = at.context;
  const { done, problems } = await applyPlan(
    at,
    { ...plan, done: install.done },
    { ...listener, done: (keys) => keepDone(db, install.id, keys) },
  );
  await db
    .update(templateInstall)
    .set({ done, problems, appliedAt: new Date() })
    .where(eq(templateInstall.id, install.id));
  return { problems };
}

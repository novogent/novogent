import { randomBytes } from "node:crypto";

import type { Actor } from "@novogent/db/audit";
import { project } from "@novogent/db/schema/goals";
import { workKind } from "@novogent/db/schema/work-plans";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { z } from "zod";

import { notAllowed, type Access } from "../access/access";
import type { Asker } from "../access/authority";
import type { saveKindInputSchema, WorkKind, WorkPlan } from "../schemas/work-plans";
import type { Reader } from "./company-board";
import { goalDesk, typed } from "./goals";
import { kindValuesOf, writeKindIn } from "./kind-records";
import { createPlan, linkPlan, partTail, planView } from "./work-plans";

// Kinds of work with fixed steps (ADR-024). Hermes's board names a workflow and a step on a card and
// nothing in it ever writes or follows them (hermes_cli/kanban_workflow.py), so a piece of such work
// is a plan: one linked card for each step, which Hermes starts in their order.

type KindRow = typeof workKind.$inferSelect;

export class KindGone extends Error {
  override name = "KindGone";
}

const liveKind = async ({ db }: Pick<Reader, "db">, id: string): Promise<KindRow> => {
  const [row] = await db
    .select()
    .from(workKind)
    .where(and(eq(workKind.id, id), isNull(workKind.archivedAt)));
  if (!row) throw new KindGone(id);
  return row;
};

const projectNames = async ({ db }: Pick<Reader, "db">, ids: readonly string[]) =>
  new Map(
    ids.length === 0
      ? []
      : (
          await db
            .select({ id: project.id, title: project.title })
            .from(project)
            .where(and(inArray(project.id, [...ids]), isNull(project.archivedAt)))
        ).map(({ id, title }) => [id, title] as const),
  );

const shown = (access: Access, row: KindRow, names: ReadonlyMap<string, string>): WorkKind => ({
  id: row.id,
  title: row.title,
  projectId: row.projectId,
  project: (row.projectId && names.get(row.projectId)) ?? null,
  steps: row.steps.map((step) => ({
    ...step,
    botId: access.may(step.botId, "assign") ? step.botId : null,
  })),
  startable: row.steps.every(({ botId }) => access.may(botId, "assign")),
  changeable: mayChange(access, row),
});

/** Every step's Bot is one the caller may give work; an owner may also change one whose Bot is gone. */
const mayChange = (access: Access, row: KindRow): boolean =>
  access.owner || row.steps.every(({ botId }) => access.may(botId, "assign"));

export async function workKinds(source: Reader): Promise<WorkKind[]> {
  const rows = await source.db
    .select()
    .from(workKind)
    .where(isNull(workKind.archivedAt))
    .orderBy(asc(workKind.createdAt));
  const names = await projectNames(
    source,
    rows.flatMap(({ projectId }) => projectId ?? []),
  );
  return rows.map((row) => shown(source.access, row, names));
}

/**
 * Creates a kind of work, or changes the one `id` names, which also brings a removed one back; work
 * already started keeps its steps.
 */
export async function saveKind(
  source: Reader,
  actor: Actor,
  { id, title, projectId, steps }: z.output<typeof saveKindInputSchema>,
): Promise<string> {
  if (id) {
    const [known] = await source.db.select().from(workKind).where(eq(workKind.id, id));
    if (!known) throw new KindGone(id);
    if (!mayChange(source.access, known)) throw notAllowed();
  }
  const kept = id ?? `kind-${randomBytes(6).toString("hex")}`;
  await source.db.transaction(
    (tx) => writeKindIn(tx, actor, kept, { title, projectId, steps, archived: false }),
    { behavior: "immediate" },
  );
  return kept;
}

export async function removeKind(source: Reader, actor: Actor, id: string): Promise<void> {
  const row = await liveKind(source, id);
  if (!mayChange(source.access, row)) throw notAllowed();
  await source.db.transaction(
    (tx) => writeKindIn(tx, actor, id, { ...kindValuesOf(row), archived: true }),
    { behavior: "immediate" },
  );
}

/** Starts a piece of work of a kind: a card for each step, each on that step's Bot with its instruction. */
export async function startKind(
  source: Reader,
  { kindId, title, body }: { kindId: string; title: string; body: string },
  {
    giver,
    name,
    asker,
  }: { giver: { botId: string; topic: string | null } | null; name: string; asker: Asker },
): Promise<WorkPlan> {
  const kind = await liveKind(source, kindId);
  for (const { botId } of kind.steps) source.access.require(botId, "assign");
  const desk = goalDesk(source);
  const there = kind.projectId !== null && (await projectNames(source, [kind.projectId])).size > 0;
  const serves = await desk.workFor(there && kind.projectId ? { project: kind.projectId } : {});
  const total = kind.steps.length;
  const path = kind.steps.map((step) => step.name).join(", ");
  const plan = await createPlan(
    source,
    {
      title,
      giver,
      kindId,
      parts: kind.steps.map(({ name: step, botId, instruction }, index) => {
        const after = index > 0 ? [index] : [];
        return {
          botId,
          title: `${title} · ${step}`.slice(0, 200),
          step,
          after,
          goalMode: false,
          body:
            `${body ? `${body}\n\n` : ""}Your step is ${typed(step)}: ${instruction}\n` +
            `The steps of this kind of work, ${typed(kind.title)}, are: ${path}.` +
            partTail({ number: index + 1, total, after }, { title, why: serves.why, from: name }),
        };
      }),
    },
    asker,
  );
  await linkPlan(source, plan.id, serves, giver?.botId ?? null, kind.steps, title);
  const view = await planView(source, plan.id);
  if (!view) throw new KindGone(kindId);
  return view;
}

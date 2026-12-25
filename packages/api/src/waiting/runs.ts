import type { Database } from "@novogent/db";
import { botAction } from "@novogent/db/schema/actions";
import { connectionState, hostedAccount } from "@novogent/db/schema/waiting";
import { routines as hermesRoutines } from "@novogent/hermes";
import { asc, inArray } from "drizzle-orm";

import type { RoutineRun } from "../schemas/routines";
import { appOf, namedSource, readSources } from "./causes";

/** What tells of a quiet run whether it looked at all: whether it used a tool and what it was asked. */
export interface Looked {
  usedTools: boolean | null;
  /** Null where it was not read; the run is then judged by its calls alone. */
  instruction: string | null;
}

/**
 * The instruction by which a run that used no tool is judged; null where Hermes hands the run what it
 * reads: a watched page, the answer of its check or another routine's result.
 */
export const askedToRead = (
  job: Pick<hermesRoutines.CronJob, "id" | "prompt" | "monitor_url" | "script" | "context_from">,
): string | null =>
  job.monitor_url || job.script || hermesRoutines.readsFirst(job).others.length > 0
    ? null
    : (job.prompt ?? null);

/**
 * Marks each quiet run that could not read a source, so "nothing new" is only said when it looked:
 * the last call to a connection or the web failed, or it called nothing although its instruction
 * names one. A run whose calls are not on record stays quiet.
 */
export async function withSources<T extends RoutineRun & { botId: string }>(
  db: Pick<Database, "select">,
  runs: readonly T[],
  looked: (run: T) => Looked,
): Promise<T[]> {
  const quiet = runs.filter((run) => run.outcome === "quiet");
  if (quiet.length === 0) return [...runs];
  const ids = quiet.map((run) => run.id);
  const bots = [...new Set(quiet.map((run) => run.botId))];
  const [calls, connections, apps] = await Promise.all([
    db.select().from(botAction).where(inArray(botAction.session, ids)).orderBy(asc(botAction.at)),
    db.select().from(connectionState).where(inArray(connectionState.botId, bots)),
    db.select({ app: hostedAccount.app, name: hostedAccount.name }).from(hostedAccount),
  ]);
  const named = (source: string) => {
    const app = appOf(source);
    return app === null ? source : (apps.find((row) => row.app === app && row.name)?.name ?? app);
  };
  return runs.map((run) => {
    if (run.outcome !== "quiet") return run;
    const names = connections.filter((row) => row.botId === run.botId).map((row) => row.name);
    const own = calls.filter((call) => call.session === run.id && call.botId === run.botId);
    const { usedTools, instruction } = looked(run);
    const source =
      readSources(own, names).failed[0] ??
      (usedTools === false && own.length === 0 && instruction !== null
        ? namedSource(instruction, names)
        : null);
    return source === null ? run : { ...run, outcome: "unchecked" as const, source: named(source) };
  });
}

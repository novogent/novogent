import type { Actor } from "@novogent/db/audit";
import { novogentPlugin } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import { deviceDesk } from "../devices/desk";
import { digest } from "../files/attachments";
import type {
  SetWorkPlaceInput,
  WorkPlace,
  WorkPlaceEffect,
  WorkPlaceStops,
} from "../schemas/work-place";
import { runRoutineAction } from "./ability-dispatch";
import { companyBoard } from "./company-board";
import { directoryParts, type CompanySource } from "./installations";
import {
  liftWorkPlace,
  oneChange,
  readWorkPlace,
  standingWorkPlace,
  turnOffWorkPlace,
  turnOnWorkPlace,
} from "./work-place";

type Named = { botId: string; name: string };

/** The routines a Bot has on; null when its computer does not answer. */
async function routinesOn(source: CompanySource, botId: string, signal?: AbortSignal) {
  try {
    const found = await runRoutineAction(source, botId, { op: "list" }, signal);
    return found.op === "list"
      ? found.value.jobs.filter(({ job }) => job.enabled !== false).length
      : null;
  } catch {
    return null;
  }
}

/** What the rule stops as things stand, in one fixed order so that the same state has one digest. */
async function stops(source: CompanySource, signal?: AbortSignal): Promise<WorkPlaceStops> {
  const parts = await directoryParts(source);
  const own = parts.filter((part) => part.primary).flatMap((part) => part.bots);
  const away = parts.filter((part) => !part.primary).flatMap((part) => part.bots);
  const [survey, board] = await Promise.all([
    source
      .hermes()
      .then((hub) =>
        novogentPlugin.surveyWorkPlace(
          hub.api,
          own.map((bot) => bot.profileName),
        ),
      )
      .catch(() => null),
    away.length > 0 ? companyBoard(source).catch(() => null) : null,
  ]);
  const cards = board && !board.offline.length ? board.columns : null;
  const found: WorkPlaceStops = {
    places: [],
    browsers: [],
    paired: [],
    people: [],
    machines: [...(survey?.machines ?? [])].sort(),
    unguarded: [],
    unchecked: [],
    proxy: survey?.proxy ?? false,
  };
  const inOrder = <T extends { id: string }>(bots: T[]) =>
    bots.toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const inUse = deviceDesk(source.db).botsInUse();
  for (const { id: botId, name, profileName } of inOrder(own)) {
    const bot: Named = { botId, name };
    if (inUse.has(botId)) found.people.push(bot);
    const at = survey?.bots[profileName];
    if (at?.commands) found.places.push({ ...bot, place: at.place ?? "" });
    if (at?.browser) found.browsers.push(bot);
    if (at?.gated === false) found.unguarded.push(bot);
    if (!at || at.commands === null || at.browser === null || at.gated === null)
      found.unchecked.push(bot);
  }
  found.paired = await Promise.all(
    inOrder(away).map(async ({ id: botId, name }) => ({
      botId,
      name,
      routines: await routinesOn(source, botId, signal),
      cards:
        cards
          ?.filter(({ status }) => status !== "done")
          .flatMap((column) => column.cards)
          .filter((card) => card.botId === botId).length ?? null,
    })),
  );
  return found;
}

export async function workPlaceEffect(
  source: CompanySource,
  signal?: AbortSignal,
): Promise<WorkPlaceEffect> {
  const { updatedAt } = await readWorkPlace(source.db);
  const found = await stops(source, signal);
  return { stops: found, digest: digest(Buffer.from(JSON.stringify([updatedAt, found]))) };
}

/**
 * Changes the rule, one change at a time. `one` needs the digest of the preview its owner saw: what
 * would stop is read again here, and a list that changed meanwhile is refused.
 */
export function changeWorkPlace(
  source: CompanySource,
  actor: Actor,
  input: SetWorkPlaceInput,
  { signal, undoes = null }: { signal?: AbortSignal; undoes?: string | null } = {},
): Promise<{ rule: WorkPlace; delivered: boolean }> {
  return oneChange(async () => {
    let delivered = true;
    if (input.value === "one") {
      const { stops: shown, digest: current } = await workPlaceEffect(source, signal);
      if (current !== input.digest)
        throw new ORPCError("CONFLICT", {
          message: "What the rule would stop has changed. Read it again before turning it on.",
        });
      await turnOnWorkPlace(source, actor, "one", shown);
    } else if (input.value === "workspace") await turnOnWorkPlace(source, actor, "workspace");
    else if (input.others) await liftWorkPlace(source, actor);
    else delivered = await turnOffWorkPlace(source, actor, undoes);
    return { rule: await standingWorkPlace(source), delivered };
  });
}

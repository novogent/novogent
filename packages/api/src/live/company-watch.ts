import { holderOf } from "@novogent/auth/conversations";
import { readSharedOne } from "@novogent/auth/shared-conversations";

import { runRoutineAction } from "../company/ability-dispatch";
import { runChat } from "../company/chat-dispatch";
import type { CompanySource } from "../company/installations";
import { locateProfile } from "../company/profile-dispatch";
import { listRoutines, toRun } from "../routers/routines";
import type { ChatEvent } from "../schemas/chat";
import { connectionLive } from "./bot-live";
import { companyRoster } from "./company-roster";
import { groupsWatch } from "./group-live";
import { streamFrom } from "./stream";
import type { WatchSources } from "./watch";
import { askedToRead, withSources } from "../waiting/runs";
import { repairDesk } from "../waiting/start";

/** How far back a finished turn's own message is looked for: a long turn stores many steps after it. */
const TURN_PAGES = 4;
const TURN_PAGE_ITEMS = 50;
/** The groups are looked for again this long after Hermes did not answer. */
const GROUPS_AGAIN_MS = 15_000;

/** Each subscription belongs to the home that verified this Bot, including its initial replay. */
export function companyWatch(source: CompanySource): WatchSources {
  return {
    subscribeRoster: (listener) => companyRoster(source).subscribe(listener),
    subscribeGroups(listener) {
      let release: (() => void) | null = null;
      let stopped = false;
      const start = async () => {
        const watch = groupsWatch(await source.hermes(), source.db);
        await watch.ready();
        if (stopped) return;
        release = watch.subscribe(listener);
        listener(watch.current());
      };
      const attempt = () =>
        void start().catch(() => {
          if (!stopped) setTimeout(attempt, GROUPS_AGAIN_MS).unref();
        });
      attempt();
      return () => {
        stopped = true;
        release?.();
      };
    },
    isTopic: async (botId, session) =>
      (await readSharedOne(source.db, session))?.kind === "topic" ||
      (await holderOf(source.db, botId, session)) !== null,
    async followChat(botId, session, signal, receive, routinesChanged) {
      const target = await locateProfile(source, botId);
      if (signal.aborted) return;
      if (target.kind === "remote") {
        const active = AbortSignal.any([signal, target.home.signal]);
        for await (const event of target.home.followChat(target.bot, session, active)) {
          if (
            active.aborted ||
            source.installations?.destination(target.bot.installationId) !== target.home
          )
            return;
          receive(event);
        }
        return;
      }

      const connection = target.hub.bot(target.bot.profile.name);
      // The local roster starts an existing chat. Watching alone must not create one.
      const live = connectionLive(target.hub, connection, session);
      const release = connection.subscribe((event) => {
        if (event.type === "changed" && event.what === "cron") routinesChanged();
      });
      try {
        for await (const event of streamFrom<ChatEvent>(
          (listener) => live.observe(listener),
          AbortSignal.any([signal, connection.retired]),
          live.snapshot(),
        )) {
          if (signal.aborted || !target.hub.isCurrent(connection)) return;
          receive(event);
        }
      } finally {
        release();
      }
    },
    routines: (signal) => listRoutines(source, undefined, signal),
    async latestRun(botId, routineId, signal) {
      const reply = await runRoutineAction(
        source,
        botId,
        // Times that passed without a run are rows of their own.
        { op: "runs", routineId, limit: 5 },
        signal,
      );
      const read = reply.op === "runs" ? reply.value : [];
      const newest = read.find((run) => toRun(run).outcome !== "missed");
      if (!newest) return null;
      const run = { ...toRun(newest), botId };
      // The instruction only matters for a quiet run that used nothing at all.
      const asked =
        run.outcome === "quiet" && newest.usedTools === false
          ? await runRoutineAction(source, botId, { op: "get", routineId }, signal)
          : null;
      const [checked] = await withSources(source.db, [run], () => ({
        usedTools: newest.usedTools,
        instruction: asked?.op === "get" ? askedToRead(asked.value.job) : null,
      }));
      return checked ?? run;
    },
    explained: (routine) => repairDesk(source).explains(routine),
    async turnSource(botId, session, userRowId, signal) {
      let cursor: string | undefined;
      for (let page = 0; page < TURN_PAGES; page += 1) {
        const reply = await runChat(
          source,
          botId,
          {
            kind: "history",
            action: {
              op: "history",
              topic: session,
              limit: TURN_PAGE_ITEMS,
              ...(cursor ? { cursor } : {}),
            },
          },
          signal,
        );
        if (reply.kind !== "history" || reply.result.op !== "history") return null;
        for (const item of reply.result.items) {
          if (item.kind !== "message" || item.rowId !== userRowId) continue;
          if (item.via === "teammate") return { via: "teammate" };
          return item.via === "routine" ? { via: "routine", routine: item.routine ?? null } : null;
        }
        if (!reply.result.cursor) return null;
        cursor = reply.result.cursor;
      }
      return null;
    },
  };
}

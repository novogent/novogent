import { runRoutineAction } from "../company/ability-dispatch";
import { runChat } from "../company/chat-dispatch";
import type { CompanySource } from "../company/installations";
import { locateProfile } from "../company/profile-dispatch";
import { listRoutines, toRun } from "../routers/routines";
import type { ChatEvent } from "../schemas/chat";
import { connectionLive } from "./bot-live";
import { companyRoster } from "./company-roster";
import { streamFrom } from "./stream";
import type { WatchSources } from "./watch";

/** Each subscription belongs to the home that verified this Bot, including its initial replay. */
export function companyWatch(source: CompanySource): WatchSources {
  return {
    subscribeRoster: (listener) => companyRoster(source).subscribe(listener),
    async followChat(botId, signal, receive, routinesChanged) {
      const target = await locateProfile(source, botId);
      if (signal.aborted) return;
      if (target.kind === "remote") {
        const active = AbortSignal.any([signal, target.home.signal]);
        for await (const event of target.home.followChat(target.bot, null, active)) {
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
      // The local roster starts an existing Bot Chat. Watching alone must not create one.
      const live = connectionLive(target.hub, connection);
      const release = connection.subscribe((event) => {
        if (event.type === "changed" && event.what === "cron") routinesChanged();
      });
      try {
        for await (const event of streamFrom<ChatEvent>(
          (listener) => live.observe(listener),
          signal,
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
        { op: "runs", routineId, limit: 1 },
        signal,
      );
      const run = reply.op === "runs" ? reply.value[0] : null;
      return run ? toRun(run) : null;
    },
    async turnRoutine(botId, userRowId, signal) {
      const reply = await runChat(
        source,
        botId,
        { kind: "history", action: { op: "history", topic: null, limit: 8 } },
        signal,
      );
      if (reply.kind !== "history" || reply.result.op !== "history") return null;
      const row = reply.result.items.find(
        (item) => item.kind === "message" && item.rowId === userRowId,
      );
      return row?.kind === "message" && row.via === "routine" ? (row.routine ?? null) : null;
    },
  };
}

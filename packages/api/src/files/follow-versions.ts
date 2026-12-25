import { holderOf } from "@novogent/auth/conversations";
import { readSharedOne } from "@novogent/auth/shared-conversations";

import { runChat } from "../company/chat-dispatch";
import type { CompanySource } from "../company/installations";
import { companyRoster } from "../live/company-roster";
import type { SharedRosterBot } from "../schemas/roster";
import { keepHandedOver, sweepVersions, type HandOverPlace } from "./versions";

/** Hermes stores the reply's row as its turn ends; the look comes just after. */
const SETTLE_MS = 1_000;
const HOUR_MS = 60 * 60_000;
/** One reply and the steps before it. */
const NEWEST = 50;

/** The conversations a Bot writes in now, by session; empty for its Bot Chat. */
export const atWork = ({ live, people, elsewhere }: Followed): Set<string> =>
  new Set([
    ...(live.running ? [""] : []),
    ...people.filter((each) => each.live.running).map(({ session }) => session),
    ...elsewhere.flatMap((work) => (work.kind === "chat" && work.session ? [work.session] : [])),
  ]);

type Followed = Pick<SharedRosterBot, "live" | "people" | "elsewhere">;
/** What a look at the roster saw of a Bot: the conversations at work, and each one's last ending. */
export interface Look {
  now: Set<string>;
  endings: Map<string, number>;
}

export const lookAt = (entry: Followed): Look => ({
  now: atWork(entry),
  endings: new Map([
    ["", entry.live.ended?.seq ?? 0],
    ...entry.people.map((each) => [each.session, each.live.ended?.seq ?? 0] as const),
  ]),
});

/**
 * The conversations a reply ended in between two looks. The roster is sent at most ten times a
 * second, so a short reply, or one the next message follows at once, shows in its ending alone.
 */
export const endedSince = (before: Look, after: Look): Set<string> =>
  new Set([
    ...[...before.now].filter((session) => !after.now.has(session)),
    ...[...after.endings].flatMap(([session, seq]) =>
      seq !== 0 && seq !== before.endings.get(session) ? [session] : [],
    ),
  ]);

/** Copies what the newest reply of a conversation handed over; a chat of another app has no reader. */
export async function keepNewest(source: CompanySource, place: HandOverPlace): Promise<void> {
  const { botId, topic } = place;
  if (
    topic !== null &&
    (await readSharedOne(source.db, topic))?.kind !== "topic" &&
    (await holderOf(source.db, botId, topic)) === null
  )
    return;
  const action = { op: "history", topic, limit: NEWEST } as const;
  const reply = await runChat(source, botId, { kind: "history", action });
  if (reply.kind === "history" && reply.result.op === "history")
    await keepHandedOver(source, place, reply.result.items);
}

/**
 * Follows every Bot's conversations: as a reply ends, the files it handed over are copied before the
 * Bot writes them again. Once an hour what is past its time or space goes. Returns the stop.
 */
export function followHandedOver(source: CompanySource, log: (line: string) => void): () => void {
  const looks = new Map<string, Look>();
  const settling = new Set<ReturnType<typeof setTimeout>>();
  const failed = (what: string) => (error: unknown) => log(`files: ${what} (${String(error)})`);
  const release = companyRoster(source).subscribe((roster) => {
    if (roster.status !== "ready") return;
    for (const entry of roster.bots) {
      // A Bot out of reach reads as at rest, though its reply may go on.
      if (!entry.reachable) continue;
      const botId = entry.bot.id;
      const before = looks.get(botId);
      const after = lookAt(entry);
      looks.set(botId, after);
      if (!before) continue;
      for (const session of endedSince(before, after)) {
        const timer = setTimeout(() => {
          settling.delete(timer);
          void keepNewest(source, { botId, topic: session || null }).catch(
            failed("a hand-over was not copied"),
          );
        }, SETTLE_MS);
        timer.unref();
        settling.add(timer);
      }
    }
  });
  const sweep = () => void sweepVersions(source.db).catch(failed("old versions were not removed"));
  sweep();
  const hourly = setInterval(sweep, HOUR_MS);
  hourly.unref();
  return () => {
    release();
    clearInterval(hourly);
    for (const timer of settling) clearTimeout(timer);
  };
}

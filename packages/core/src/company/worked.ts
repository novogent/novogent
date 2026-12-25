import type { WhoWorked, Worked } from "@novogent/api/schemas/worked";

import { dayKey, wallClock } from "../reader-clock.ts";

/** The most lines one Bot takes, however much it did at once. */
export const LANES_MAX = 5;

/** One bar of a Bot's lines: a stretch of work, or several that found no line of their own. */
export interface WorkBar {
  key: string;
  from: number;
  to: number;
  work: [Worked, ...Worked[]];
}

/**
 * A Bot's stretches as lines of bars: work that overlaps stands on lines of its own, one under the
 * other. Past `most` lines the rest shares the last one, where bars that overlap become one.
 * `least` is the shortest bar the drawing can show, so two short ones never cover each other.
 */
export function workLanes(
  work: readonly Worked[],
  { least = 0, most = LANES_MAX }: { least?: number; most?: number } = {},
): WorkBar[][] {
  const lanes: WorkBar[][] = [];
  const ends: number[] = [];
  for (const each of [...work].sort((a, b) => a.from - b.from)) {
    const { key, from, to } = each;
    const end = Math.max(to, from + least);
    let lane = ends.findIndex((until) => until <= from);
    if (lane < 0 && lanes.length < most) lane = lanes.length;
    const at = lane < 0 ? most - 1 : lane;
    const bars = (lanes[at] ??= []);
    const last = bars.at(-1);
    if (lane < 0 && last) {
      last.work.push(each);
      last.to = Math.max(last.to, to);
    } else bars.push({ key, from, to, work: [each] });
    ends[at] = Math.max(ends[at] ?? 0, end);
  }
  return lanes;
}

/** The Bots that wait for the person first, then whoever worked last. */
export function workedOrder(
  bots: WhoWorked["bots"],
  waiting: ReadonlySet<string>,
): WhoWorked["bots"] {
  const last = ({ work }: WhoWorked["bots"][number]) => Math.max(...work.map(({ to }) => to));
  return [...bots].sort(
    (a, b) => Number(waiting.has(b.botId)) - Number(waiting.has(a.botId)) || last(b) - last(a),
  );
}

const HOUR_MS = 3_600_000;
/** Hours between the marks of one day. */
const HOURS_APART = 4;

/** The marks over a period on the reader's clock: every fourth hour of a day, every day of a week. */
export function workedMarks({ since, until }: Pick<WhoWorked, "since" | "until">): {
  at: number;
  day: boolean;
}[] {
  const marks: { at: number; day: boolean }[] = [];
  const { mi, s } = wallClock(since);
  const days = until - since > 2 * 24 * HOUR_MS;
  // The first whole hour on the reader's clock, which stands half an hour off in some places.
  const first = since - (since % 1000) + ((60 - mi) % 60) * 60_000 - s * 1000;
  for (let at = first; at < until; at += HOUR_MS) {
    if (at < since) continue;
    const { h } = wallClock(at);
    if (h === 0) marks.push({ at, day: true });
    else if (!days && h % HOURS_APART === 0) marks.push({ at, day: false });
  }
  return marks;
}

/** One stretch with the Bot that worked. */
export type WorkedLine = Worked & { botId: string };

/** Every Bot's stretches as one list, the newest first, under the reader's day each ended on. */
export function workedDays(bots: WhoWorked["bots"]): { day: string; work: WorkedLine[] }[] {
  const days = new Map<string, WorkedLine[]>();
  const all = bots
    .flatMap(({ botId, work }) => work.map((each) => ({ ...each, botId })))
    .sort((a, b) => b.to - a.to || b.from - a.from);
  for (const each of all) {
    const day = dayKey(each.to);
    days.set(day, [...(days.get(day) ?? []), each]);
  }
  return [...days].map(([day, work]) => ({ day, work }));
}

import type { Meeting, MeetingTask } from "@novogent/api/schemas/meetings";

/** Where a call stands for its person: on the way, in it, or what became of the notes. */
export type MeetingStage =
  | Exclude<Meeting["state"], "ended">
  | "writing"
  | "done"
  | "failed"
  /** The Bot was in the call and nobody spoke. */
  | "empty"
  /** It never came to take notes; the reason says why. */
  | "ended";

type Standing = Pick<Meeting, "state" | "notes" | "noticeAt" | "endedAt">;

export function meetingStage({ state, notes, noticeAt }: Omit<Standing, "endedAt">): MeetingStage {
  if (state !== "ended") return state;
  if (notes !== "none") return notes;
  return noticeAt === null ? "ended" : "empty";
}

/** The server begins the notes a moment after the end, so a call is looked at a little longer. */
const SETTLES_MS = 30_000;

/** Whether what a page shows of the call may still change by itself. */
export const meetingMoves = (meeting: Standing, now: number): boolean =>
  meeting.state !== "ended" ||
  meeting.notes === "writing" ||
  now - (meeting.endedAt ?? 0) < SETTLES_MS;

/** Whole minutes the Bot has taken notes for, or null before the people in the call were told. */
export const notingMinutes = ({ noticeAt }: Pick<Meeting, "noticeAt">, now: number) =>
  noticeAt === null ? null : Math.max(0, Math.floor((now - noticeAt) / 60_000));

/**
 * The places of the tasks one press puts on the board: those not there yet, without the ones
 * somebody outside the workspace took on, which are added one by one.
 */
export const tasksToAdd = (tasks: readonly Pick<MeetingTask, "here" | "cardId">[]): number[] =>
  tasks.flatMap(({ here, cardId }, place) => (here === false || cardId ? [] : [place]));

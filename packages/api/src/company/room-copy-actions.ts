import { groups, type HermesHub } from "@novogent/hermes";
import { z } from "zod";
import { groupIdSchema } from "../schemas/groups";
import { historyItemSchema, type ChatEvent } from "../schemas/chat";
import { toChatEvent, toHistoryItems } from "../live/mapping";
import { streamFrom } from "../live/stream";

export const roomCopyAction = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("steps"),
    room: groupIdSchema,
    tasks: z.array(z.string().min(1).max(512)).max(groups.ROOM_LOG_PAGE),
  }),
  /** Whether `session` is where the Bot's turns in the room run. */
  z.strictObject({
    op: z.literal("seat"),
    room: groupIdSchema,
    session: z.string().min(1).max(512),
  }),
]);
export const roomCopyResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("steps"),
    turns: z.array(
      z.strictObject({
        task: z.string(),
        steps: z
          .array(historyItemSchema)
          .refine((rows) => rows.every((row) => row.kind === "step")),
      }),
    ),
  }),
  z.strictObject({ op: z.literal("seat"), held: z.boolean() }),
]);
export type RoomCopyAction = z.infer<typeof roomCopyAction>;
export type RoomCopyResult = z.infer<typeof roomCopyResult>;

/** The caller can name a room and its tasks, never a private session. */
export async function executeRoomCopy(
  hub: HermesHub,
  profile: string,
  action: RoomCopyAction,
): Promise<RoomCopyResult> {
  const bot = hub.bot(profile);
  const copy = await groups.findMemberCopy(bot, action.room);
  if (action.op === "seat") return { op: action.op, held: copy === action.session };
  const wanted = new Set(action.tasks);
  const turns = copy ? await groups.memberTurns(bot, copy) : [];
  return {
    op: action.op,
    turns: turns
      .filter((turn) => wanted.has(turn.task))
      .map((turn) => ({
        task: turn.task,
        steps: turn.rows.flatMap(toHistoryItems).filter((item) => item.kind === "step"),
      })),
  };
}

const memberEvents = new Set<ChatEvent["type"]>([
  "turn.start",
  "text",
  "text.break",
  "reasoning",
  "step.start",
  "step.progress",
  "step.end",
  "step.risk",
  "plan",
  "status",
  "link",
  "turn.end",
]);
export function memberEventAllowed(event: ChatEvent) {
  return memberEvents.has(event.type);
}

export async function* watchRoomCopy(
  hub: HermesHub,
  profile: string,
  room: string,
  signal: AbortSignal,
) {
  const bot = hub.bot(profile);
  const copy = await groups.findMemberCopy(bot, room);
  if (!copy) return;
  const opened = await groups.followMemberCopy(bot, copy);
  const lifetime = new AbortController();
  const combined = AbortSignal.any([signal, lifetime.signal]);
  for await (const event of streamFrom<ChatEvent>(
    (listener) =>
      bot.subscribe((raw) => {
        if (raw.type === "resync") {
          lifetime.abort();
          return;
        }
        if (!("sessionId" in raw) || (raw.sessionId !== opened.sessionId && raw.sessionId !== copy))
          return;
        const mapped = toChatEvent(raw, Date.now());
        if (mapped && memberEventAllowed(mapped)) listener(mapped);
      }),
    combined,
    opened.running ? [{ type: "turn.start", at: Date.now() }] : [],
  )) {
    if (!hub.isCurrent(bot)) return;
    yield event;
    if (event.type === "turn.end") return;
  }
}

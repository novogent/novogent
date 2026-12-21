import { randomBytes, randomUUID } from "node:crypto";

import { groups, type HermesHub } from "@novogent/hermes";
import { ORPCError, eventIterator } from "@orpc/server";
import { z } from "zod";

import { companyDirectory, type CompanySource } from "../company/installations";
import {
  createCompanyRoom,
  verifyRoomPeers,
  revokeRoomPeers,
  roomEligibility,
} from "../company/room-peers";
import { budgetDesk, PAUSED_ERROR } from "../company/budget";
import { personProcedure, protectedProcedure } from "../index";
import {
  seatBotId,
  groupLive,
  groupsWatch,
  readEntries,
  readSteps,
  roomMemberId,
  toGroupInfo,
  withSteps,
} from "../live/group-live";
import { streamFrom } from "../live/stream";
import { botIdSchema } from "../schemas/bots";
import {
  GROUP_NAME_MAX,
  GROUP_PURPOSE_MAX,
  GROUP_TEXT_MAX,
  groupAnswersSchema,
  groupEventSchema,
  groupHistorySchema,
  groupIdSchema,
  groupInfoSchema,
  groupMessageIdSchema,
  newGroupSchema,
} from "../schemas/groups";

const groupInput = z.object({ groupId: groupIdSchema });
const okSchema = z.object({ ok: z.boolean() });

/** Hermes's refusal of a room call, as the client's translated errors know it. */
async function inRoom<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (groups.isRoomGone(error)) throw new ORPCError("NOT_FOUND", { message: "No such group." });
    if (error instanceof groups.RoomRefusal) {
      if (error.reason === "unseatable")
        throw new ORPCError("PRECONDITION_FAILED", { message: "A Bot cannot join a group here." });
      if (error.reason === "runtime_coordination_required")
        throw new ORPCError("SERVICE_UNAVAILABLE", { message: "Hermes cannot run groups now." });
      if (error.reason === "invalid_params")
        throw new ORPCError("BAD_REQUEST", { message: "Hermes refused the group's change." });
      throw new ORPCError("CONFLICT", { message: "The group moved on meanwhile." });
    }
    throw error;
  }
}

/** Only the permanent members of this room may take a turn, including a retry or approval. */
async function activeRoom(
  source: CompanySource,
  hub: HermesHub,
  roomId: string,
): Promise<groups.HermesRoomState> {
  const state = await inRoom(() => groups.roomState(hub, roomId));
  if (state.room.room_id !== roomId)
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "A group member is no longer available.",
    });
  const budget = budgetDesk(source);
  for (const seat of state.room.members) {
    const id = seatBotId(seat);
    if (!id || !(await budget.canStart(id)))
      throw new ORPCError("PRECONDITION_FAILED", { message: "A group member is unavailable." });
  }
  await verifyRoomPeers(source, hub, state);
  return state;
}

/** A handle Hermes routes on: plain letters and digits of the Bot's name, else its profile. */
export function handlesFor(members: { profileName: string; name: string }[]): string[] {
  const taken = new Set(["all", "everyone"]);
  return members.map(({ profileName, name }) => {
    const folded = name
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/ı/g, "i")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32);
    const base = /^[a-z0-9]/.test(folded) ? folded : profileName;
    let handle = base;
    for (let n = 2; taken.has(handle); n += 1) handle = `${base}-${n}`;
    taken.add(handle);
    return handle;
  });
}

/** A new room id: Novogent's own prefix, a time and randomness, never reused (Hermes forbids it). */
const newRoomId = () => `g-${Date.now().toString(36)}${randomBytes(5).toString("hex")}`;

export const groupsRouter = {
  eligibility: protectedProcedure
    .output(z.object({ unavailable: z.array(botIdSchema), unsupported: z.array(botIdSchema) }))
    .handler(({ context, signal }) => roomEligibility(context, signal)),
  /** Who a group is. */
  get: protectedProcedure
    .input(groupInput)
    .output(groupInfoSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const state = await inRoom(() => groups.roomState(hub, input.groupId));
      return toGroupInfo(state.room);
    }),

  /**
   * Makes a group of 2 to 6 Bots under a name (the screen sends the members' names when the
   * person gave none). Who is in it is fixed from now on.
   */
  create: protectedProcedure
    .input(newGroupSchema)
    .output(z.object({ id: groupIdSchema }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const ids = [...new Set(input.botIds)];
      if (ids.length !== input.botIds.length)
        throw new ORPCError("BAD_REQUEST", { message: "A Bot can be in a group once." });
      const available = new Map((await companyDirectory(context)).bots.map((bot) => [bot.id, bot]));
      const members = ids.map((id) => {
        const bot = available.get(id);
        if (!bot) throw new ORPCError("NOT_FOUND", { message: "No such Bot." });
        return bot;
      });
      const handles = handlesFor(members);
      const name = input.name || members.map((member) => member.name).join(", ");
      const room = await inRoom(() =>
        createCompanyRoom(context, hub, {
          roomId: newRoomId(),
          name: name.slice(0, 200),
          members: members.map((member, index) => ({
            memberId: roomMemberId(member.id),
            botId: member.id,
            profile: member.profileName,
            handle: handles[index] ?? member.profileName,
            name: member.name,
          })),
        }),
      ).finally(() => void groupsWatch(hub).refresh());
      return { id: room.room_id };
    }),

  /** A page of the conversation, oldest first; `before` (a `seq`) reads the page before it. */
  history: protectedProcedure
    .input(
      groupInput.extend({
        before: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(groups.ROOM_LOG_PAGE).default(400),
      }),
    )
    .output(groupHistorySchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const state = await inRoom(() => groups.roomState(hub, input.groupId));
      const end = Math.min(input.before ?? Infinity, (state.room.latest_seq ?? 0) + 1);
      const since = Math.max(0, end - 1 - input.limit);
      const events =
        end - 1 > since
          ? (await inRoom(() => groups.roomLog(hub, input.groupId, since, end - 1 - since))).events
          : [];
      const entries = readEntries(
        events.filter((event) => event.seq < end),
        state.room,
      );
      const steps = await readSteps(hub, input.groupId, entries, context);
      return {
        group: toGroupInfo(state.room),
        items: withSteps(entries, steps),
        before: since > 0 ? since + 1 : null,
      };
    }),

  /**
   * Live events of a group until the client disconnects: who it is, its status and the turns
   * running, then new things said, the steps behind each reply, and each member's work as it goes.
   */
  events: protectedProcedure
    .input(groupInput)
    .output(eventIterator(groupEventSchema))
    .handler(async function* ({ context, input, signal }) {
      const live = groupLive(await context.hermes(), input.groupId, context);
      await inRoom(() => live.start());
      yield* streamFrom((listener) => live.subscribe(listener), signal, live.snapshot());
    }),

  /**
   * Posts the person's message; Hermes then gives the members their turns. Mentions are handles
   * already (`@ada`). `id` makes a retry the same message.
   */
  send: protectedProcedure
    .input(
      groupInput.extend({
        id: groupMessageIdSchema,
        text: z.string().trim().min(1).max(GROUP_TEXT_MAX),
      }),
    )
    .output(z.object({ seq: z.number() }))
    .errors(PAUSED_ERROR)
    .handler(async ({ context, input, errors }) => {
      if (Buffer.byteLength(input.text, "utf8") > groups.ROOM_MAX_TEXT_BYTES)
        throw new ORPCError("PAYLOAD_TOO_LARGE", { message: "The message is too long." });
      const hub = await context.hermes();
      const sent = await inRoom(() =>
        groups.withRoomRouting(hub, input.groupId, "send", async () => {
          if (await budgetDesk(context).isPaused()) throw errors.PAUSED();
          const state = await activeRoom(context, hub, input.groupId);
          return groups.sendToRoom(hub, state, { eventId: input.id, text: input.text });
        }),
      );
      void groupLive(hub, input.groupId, context).refresh();
      return sent;
    }),

  /** Stops the round: no member takes another turn until the person writes again. */
  stop: protectedProcedure
    .input(groupInput)
    .output(okSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      await inRoom(() => groups.stopRoom(hub, input.groupId));
      void groupLive(hub, input.groupId, context).refresh();
      return { ok: true };
    }),

  /** Lets a round Hermes paused at its limit go on, with one more budget of turns. */
  continue: protectedProcedure
    .input(groupInput.extend({ discussion: z.string().min(1).max(300) }))
    .output(okSchema)
    .errors(PAUSED_ERROR)
    .handler(async ({ context, input, errors }) => {
      if (await budgetDesk(context).isPaused()) throw errors.PAUSED();
      const hub = await context.hermes();
      await activeRoom(context, hub, input.groupId);
      await inRoom(() => groups.continueRoom(hub, input.groupId, input.discussion));
      void groupLive(hub, input.groupId, context).refresh();
      return { ok: true };
    }),

  /** Answers a member's approval in the group: once, or not. */
  approve: protectedProcedure
    .input(
      groupInput.extend({
        approvalId: z.string().min(1).max(200),
        choice: z.enum(["once", "deny"]),
      }),
    )
    .output(okSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const state = await activeRoom(context, hub, input.groupId);
      const action = state.driver_status?.pending_actions?.find(
        (each) => each.kind === "approval" && each.request_id === input.approvalId,
      );
      if (
        !action?.member_id ||
        !state.room.members.some((member) => member.member_id === action.member_id) ||
        !action.task_id ||
        action.execution_generation == null ||
        !action.request_id
      )
        throw new ORPCError("CONFLICT", { message: "Nothing waits for that answer any more." });
      const { member_id, task_id, execution_generation, request_id } = action;
      await inRoom(() =>
        groups.approveTask(
          hub,
          input.groupId,
          { member_id, task_id, execution_generation, request_id },
          input.choice,
        ),
      );
      void groupLive(hub, input.groupId, context).refresh();
      return { ok: true };
    }),

  /** Tries again a member's turn that ended without an answer. */
  retry: protectedProcedure
    .input(groupInput.extend({ retryId: z.string().min(1).max(300) }))
    .output(okSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const state = await activeRoom(context, hub, input.groupId);
      const action = state.driver_status?.pending_actions?.find(
        (each) => each.kind === "retry" && each.task_id === input.retryId,
      );
      if (
        !action?.member_id ||
        !state.room.members.some((member) => member.member_id === action.member_id) ||
        !action.task_id ||
        action.execution_generation == null
      )
        throw new ORPCError("CONFLICT", { message: "Nothing waits to be tried again." });
      const { member_id, task_id, execution_generation } = action;
      await inRoom(() =>
        groups.retryTask(hub, input.groupId, { member_id, task_id, execution_generation }),
      );
      void groupLive(hub, input.groupId, context).refresh();
      return { ok: true };
    }),

  rename: protectedProcedure
    .input(groupInput.extend({ name: z.string().trim().min(1).max(GROUP_NAME_MAX) }))
    .output(okSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      await inRoom(() => groups.renameRoom(hub, input.groupId, randomUUID(), input.name));
      void groupLive(hub, input.groupId, context).refresh();
      void groupsWatch(hub).refresh();
      return { ok: true };
    }),

  /**
   * Who answers a message that names nobody (everyone, a lead, or picked for each message) and what
   * the group is for. The group's notes are kept as they are.
   */
  setup: protectedProcedure
    .input(
      groupInput.extend({
        answers: groupAnswersSchema,
        lead: botIdSchema.nullable(),
        purpose: z.string().trim().max(GROUP_PURPOSE_MAX),
      }),
    )
    .output(okSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      await inRoom(() =>
        groups.withRoomRouting(hub, input.groupId, "setup", async () => {
          const state = await activeRoom(context, hub, input.groupId);
          const lead =
            input.answers === "lead" && input.lead ? roomMemberId(input.lead) : undefined;
          if (
            input.answers === "lead" &&
            !state.room.members.some((member) => member.member_id === lead)
          )
            throw new ORPCError("BAD_REQUEST", { message: "The lead is a member of the group." });
          await groups.setRoomContext(hub, input.groupId, {
            eventId: randomUUID(),
            purpose: input.purpose,
            notes: state.context?.notes ?? "",
            routing: input.answers,
            lead: lead ?? null,
          });
        }),
      );
      void groupLive(hub, input.groupId, context).refresh();
      return { ok: true };
    }),

  /** Deletes the group for good. Its Bots, their own chats and memory stay. */
  remove: personProcedure
    .input(groupInput)
    .output(okSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const { room } = await inRoom(() => groups.roomState(hub, input.groupId));
      if (room.room_id !== input.groupId) throw new ORPCError("CONFLICT");
      await revokeRoomPeers(context, hub, room);
      groupLive(hub, input.groupId, context).close();
      void groupsWatch(hub).refresh();
      return { ok: true };
    }),
};

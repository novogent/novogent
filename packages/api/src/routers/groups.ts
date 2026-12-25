import { randomBytes, randomUUID } from "node:crypto";

import { BotConnection, groups, labelled, type HermesHub } from "@novogent/hermes";
import { ORPCError, eventIterator } from "@orpc/server";
import { z } from "zod";

import { companyDirectory, type CompanySource } from "../company/installations";
import {
  createCompanyRoom,
  verifyRoomPeers,
  revokeRoomPeers,
  roomEligibility,
} from "../company/room-peers";
import {
  deleteShared,
  keepAuthor,
  readAuthors,
  readSharedOne,
} from "@novogent/auth/shared-conversations";
import { requireApart } from "../company/apart";
import { addLine, markTold, untold } from "../company/group-lines";
import { peopleNamed, tellNamed } from "../company/group-named";
import { budgetDesk, PAUSED_ERROR } from "../company/budget";
import {
  changeRoomMembers,
  handlesFor,
  MEMBERS_ERRORS,
  MembersRefused,
} from "../company/room-members";
import { inRoom, requireEnding } from "../company/rooms";
import { AUDIENCE_ERROR, openShared, PersonNotAllowed, sameAudience } from "../company/shared";
import { refuseTypedFiles } from "../files/refs";
import { uploadName } from "../files/upload-names";
import { protectedProcedure, signedInProcedure } from "../index";
import {
  seatBotId,
  groupLive,
  groupsWatch,
  readSteps,
  groupInfo,
  roomMemberId,
  sealSteps,
  toGroupFile,
  withSteps,
} from "../live/group-live";
import { streamFrom } from "../live/stream";
import { botIdSchema } from "../schemas/bots";
import { GROUP_MAX_FILE_BYTES, GROUP_MAX_FILES } from "../schemas/group-limits";
import {
  GROUP_NAME_MAX,
  GROUP_PURPOSE_MAX,
  GROUP_TEXT_MAX,
  groupAnswersSchema,
  groupEventSchema,
  groupFileSchema,
  groupHistorySchema,
  groupIdSchema,
  groupInfoSchema,
  groupMessageIdSchema,
  newGroupSchema,
} from "../schemas/groups";
import { audienceRevisionSchema } from "../schemas/shared";
import { personId } from "../schemas/person";

import { groupNotes } from "./group-notes";
import { groupTurns, letSpeak } from "./group-turns";

const groupInput = z.object({ groupId: groupIdSchema });
const okSchema = z.object({ ok: z.boolean() });

const stateOf = (hub: HermesHub, roomId: string) => inRoom(() => groups.roomState(hub, roomId));

/** Only the permanent members of this room may take a turn, including a retry or approval. */
async function activeRoom(
  source: CompanySource,
  hub: HermesHub,
  roomId: string,
): Promise<groups.HermesRoomState> {
  const state = await stateOf(hub, roomId);
  if (state.room.room_id !== roomId)
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "A group member is no longer available.",
    });
  const budget = budgetDesk(source);
  for (const seat of state.room.members) {
    const id = seatBotId(seat);
    if (!id || !(await budget.canStart(id)))
      throw new ORPCError("PRECONDITION_FAILED", { message: "A group member is unavailable." });
    await requireApart(source, id).catch(() => {
      throw new ORPCError("PRECONDITION_FAILED", { message: "A group member is unavailable." });
    });
  }
  await verifyRoomPeers(source, hub, state);
  return state;
}

/** A file's name as Hermes keeps it and as the Bots read it: one line without a path, at most 255. */
const roomFileName = (name: string): string =>
  uploadName(BotConnection.words.quoted(name.replace(/[\\/\p{Cc}]+/gu, " ").trim()))
    .slice(-255)
    .replace(/^\.+$/, "") || "file";

/** Refuses files for a group with a Bot on another computer, which Hermes hands none. */
function refuseFilesElsewhere(room: groups.HermesRoom): void {
  if (room.members.some((seat) => seat.target?.kind === "peer"))
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "A Bot of this group is on another computer, so the group takes no files.",
    });
}

/** A new room id: Novogent's own prefix, a time and randomness, never reused (Hermes forbids it). */
const newRoomId = () => `g-${Date.now().toString(36)}${randomBytes(5).toString("hex")}`;

export const groupsRouter = {
  ...groupNotes,
  ...groupTurns,
  eligibility: protectedProcedure
    .output(z.object({ unavailable: z.array(botIdSchema), unsupported: z.array(botIdSchema) }))
    .handler(async ({ context, signal }) => {
      const { unavailable, unsupported } = await roomEligibility(context, signal);
      const seen = (botId: string) => context.access.sees(botId);
      return { unavailable: unavailable.filter(seen), unsupported: unsupported.filter(seen) };
    }),
  /** Who a group is. */
  get: protectedProcedure
    .input(groupInput)
    .output(groupInfoSchema)
    .handler(async ({ context, input }) => {
      const state = await stateOf(await context.hermes(), input.groupId);
      return groupInfo(context.db, state.room);
    }),

  /**
   * Makes a group of 2 to 6 Bots under a name (the screen sends the members' names when the
   * person gave none), for whoever makes it and the `people` picked. Its Bots can change
   * (`setBots`), and its host adds people (`shared.add`).
   */
  create: protectedProcedure
    .input(newGroupSchema)
    .output(z.object({ id: groupIdSchema }))
    .errors({ PERSON_NOT_ALLOWED: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const { id: userId } = context.access.requirePerson();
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
      const roomId = newRoomId();
      // Recorded first, so the group never stands without its audience.
      await openShared(context.db, context.actor, {
        id: roomId,
        kind: "group",
        createdBy: userId,
        botIds: ids,
        people: input.people,
      }).catch((error: unknown) => {
        throw error instanceof PersonNotAllowed ? errors.PERSON_NOT_ALLOWED() : error;
      });
      const room = await inRoom(() =>
        createCompanyRoom(context, hub, {
          roomId,
          name: name.slice(0, 200),
          members: members.map((member, index) => ({
            memberId: roomMemberId(member.id),
            botId: member.id,
            profile: member.profileName,
            handle: handles[index] ?? member.profileName,
            name: member.name,
          })),
        }),
      ).finally(() => void groupsWatch(hub, context.db).refresh());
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
      const state = await stateOf(hub, input.groupId);
      const end = Math.min(input.before ?? Infinity, (state.room.latest_seq ?? 0) + 1);
      const since = Math.max(0, end - 1 - input.limit);
      const events =
        end - 1 > since
          ? (await inRoom(() => groups.roomLog(hub, input.groupId, since, end - 1 - since))).events
          : [];
      const entries = await groupLive(hub, input.groupId, context).conversation(
        state.room,
        events.filter((event) => event.seq < end),
        { since, end },
      );
      const steps = await readSteps(hub, input.groupId, entries, context);
      return {
        group: await groupInfo(context.db, state.room),
        items: await sealSteps(context, input.groupId, withSteps(entries, steps)),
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
      const hub = await context.hermes();
      const live = groupLive(hub, input.groupId, context);
      await inRoom(() => live.start());
      yield* streamFrom((listener) => live.subscribe(listener), signal, live.snapshot());
    }),

  /**
   * Keeps a file for a message `send` then names; Hermes drops it after an hour when none does. A
   * group with a Bot on another computer takes none (`members[].elsewhere`).
   */
  attach: signedInProcedure
    .input(
      groupInput.extend({ id: groupMessageIdSchema, file: z.file().max(GROUP_MAX_FILE_BYTES) }),
    )
    .output(groupFileSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      refuseFilesElsewhere((await stateOf(hub, input.groupId)).room);
      const bytes = new Uint8Array(await input.file.arrayBuffer());
      const kept = await inRoom(() =>
        groups.uploadRoomFile(hub, input.groupId, {
          uploadId: input.id,
          name: roomFileName(input.file.name),
          type: input.file.type,
          bytes,
        }),
      );
      return toGroupFile(kept);
    }),

  /** A file of the group's message `messageId`, for whoever takes part in the group. */
  file: protectedProcedure
    .input(
      groupInput.extend({
        messageId: z.string().min(1).max(300),
        fileId: groupFileSchema.shape.id,
      }),
    )
    .output(z.instanceof(File))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const { file, bytes } = await inRoom(() =>
        groups.downloadRoomFile(hub, input.groupId, input.messageId, input.fileId),
      );
      return new File([bytes], file.name, { type: file.mime });
    }),

  /**
   * Posts the person's message; Hermes then gives the members their turns. Mentions are handles
   * already (`@ada`). `id` makes a retry the same message, `files` are what `attach` answered.
   * `audience` is the `revision` of the readers the sender saw; with other readers now,
   * `AUDIENCE_CHANGED` and nothing is sent. A reader the text names (`@Deniz`) is told. A message
   * that names people and no Bot asks no Bot; the Bots read it with the next one that does.
   */
  send: signedInProcedure
    .input(
      groupInput
        .extend({
          id: groupMessageIdSchema,
          text: z.string().trim().max(GROUP_TEXT_MAX),
          files: z.array(groupFileSchema).max(GROUP_MAX_FILES).default([]),
          audience: audienceRevisionSchema.optional(),
        })
        .refine(({ text, files }) => text.length > 0 || files.length > 0, "Nothing to send."),
    )
    // `id` is the message's id in the conversation.
    .output(z.object({ seq: z.number(), id: z.string() }))
    .errors({ ...PAUSED_ERROR, ...AUDIENCE_ERROR })
    .handler(async ({ context, input, errors }) => {
      const { id: userId, name } = context.access.requirePerson();
      const { groupId } = input;
      refuseTypedFiles(context.access, input.text);
      const shared = await readSharedOne(context.db, groupId);
      const hub = await context.hermes();
      const eventId = groups.roomEventId(input.id);
      const { room } = await stateOf(hub, groupId);
      const { named, words } = peopleNamed(shared, room, input.text, userId);
      const asks = groups.askedIn(room, words);
      // The message stands whether or not they could be told.
      const tell = () =>
        tellNamed(context.db, {
          people: named,
          by: name,
          room,
          at: eventId,
          text: input.text,
        }).catch(() => undefined);
      if (named.length > 0 && !asks.everyone && asks.handles.length === 0) {
        if (input.files.length)
          throw new ORPCError("BAD_REQUEST", {
            message: "A file goes only with a question to a Bot.",
          });
        if (!(await sameAudience(context.db, groupId, input.audience, userId)))
          throw errors.AUDIENCE_CHANGED();
        const after = room.latest_seq ?? 0;
        const line = await addLine(context.db, {
          conversation: groupId,
          id: eventId,
          after,
          kind: "said",
          userId,
          name,
          text: input.text,
          people: named,
          told: false,
        });
        groupLive(hub, groupId, context).show([line]);
        void groupsWatch(hub, context.db).refresh();
        await tell();
        return { seq: line.seq, id: eventId };
      }
      const typed = BotConnection.words.typed(words);
      // The Bots of a group read who wrote each message where several people write.
      const own =
        shared && shared.people.length > 1
          ? labelled({ id: personId(userId), name }, typed)
          : typed;
      const size = Buffer.byteLength(own, "utf8");
      if (size > groups.ROOM_MAX_TEXT_BYTES)
        throw new ORPCError("PAYLOAD_TOO_LARGE", { message: "The message is too long." });
      const sent = await inRoom(() =>
        groups.withRoomRouting(hub, input.groupId, "send", async () => {
          if (await budgetDesk(context).isPaused()) throw errors.PAUSED();
          const state = await activeRoom(context, hub, groupId);
          if (input.files.length) refuseFilesElsewhere(state.room);
          if (!(await sameAudience(context.db, groupId, input.audience, userId)))
            throw errors.AUDIENCE_CHANGED();
          await letSpeak(context, hub, state.room, asks.handles);
          const carried = shared ? await untold(context.db, groupId) : null;
          const fits =
            carried && size + Buffer.byteLength(carried.text) <= groups.ROOM_MAX_TEXT_BYTES;
          if (shared)
            await keepAuthor(context.db, {
              conversation: groupId,
              eventId,
              userId,
              name,
              people: named.length > 0 ? named : null,
              before: fits ? carried.text : null,
            });
          // The same id sent again is the same message, with what the first attempt put before it.
          const kept = shared && (await readAuthors(context.db, groupId, [eventId])).get(eventId);
          const answer = await groups.sendToRoom(hub, state, {
            eventId: input.id,
            text: `${kept ? kept.before : ""}${own}`,
            files: input.files.map(({ id, ...file }) => ({ attachment_id: id, ...file })),
          });
          if (carried && kept && kept.before === carried.text)
            await markTold(context.db, groupId, carried.ids);
          return answer;
        }),
      );
      if (named.length > 0) await tell();
      void groupLive(hub, input.groupId, context).refresh();
      return { ...sent, id: eventId };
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

  /** Answers a member's approval in the group: once, or not. A Bot never answers one. */
  approve: signedInProcedure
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
      void groupsWatch(hub, context.db).refresh();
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
      void groupsWatch(hub, context.db).refresh();
      return { ok: true };
    }),

  /**
   * Gives the group exactly these 2 to 6 Bots, while none of them works. Whoever takes part adds
   * only a Bot they and every other reader may share; a Bot that joins reads the last
   * `GROUP_NEWCOMER_READS` messages and none before them.
   */
  setBots: protectedProcedure
    .input(groupInput.extend({ botIds: newGroupSchema.shape.botIds }))
    .output(okSchema)
    .errors(MEMBERS_ERRORS)
    .handler(async ({ context, input, errors }) => {
      const wanted = [...new Set(input.botIds)];
      if (wanted.length !== input.botIds.length)
        throw new ORPCError("BAD_REQUEST", { message: "A Bot can be in a group once." });
      const hub = await context.hermes();
      // A message waiting behind the change goes to the Bots it leaves the group with.
      await inRoom(() =>
        groups.withRoomRouting(hub, input.groupId, "setup", () =>
          changeRoomMembers(context, hub, input.groupId, wanted),
        ),
      ).catch((error: unknown) => {
        throw error instanceof MembersRefused ? errors[error.problem]() : error;
      });
      void groupLive(hub, input.groupId, context).refresh();
      void groupsWatch(hub, context.db).refresh();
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

  /**
   * Deletes the group for good, only while a person asks (`requireEnding`). Its Bots, their own chats
   * and memory stay. While another computer in it does not answer, Hermes keeps the room and so does
   * the record, and the same call tries again.
   */
  remove: protectedProcedure
    .input(groupInput)
    .output(okSchema)
    .handler(async ({ context, input }) => {
      await requireEnding({ ...context, access: context.access }, input.groupId);
      const hub = await context.hermes();
      const { room } = await stateOf(hub, input.groupId);
      if (room.room_id !== input.groupId) throw new ORPCError("CONFLICT");
      await revokeRoomPeers(context, hub, room);
      await deleteShared(context.db, input.groupId);
      groupLive(hub, input.groupId, context).close();
      void groupsWatch(hub, context.db).refresh();
      return { ok: true };
    }),
};

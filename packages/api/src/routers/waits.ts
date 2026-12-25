import { ORPCError } from "@orpc/server";
import { z } from "zod";

import type { Access } from "../access/access";
import { runTeammateAction } from "../company/ability-dispatch";
import { chatInput } from "../company/chat-input";
import type { CompanySource } from "../company/installations";
import { inChat } from "../company/shared";
import { personProcedure, protectedProcedure, signedInProcedure } from "../index";
import {
  cancelWaitSchema,
  changeWaitSchema,
  endedWaitSchema,
  placedWaitSchema,
  RETURNS_IN_A_ROW,
  RETURNS_MAX,
  setWaitSchema,
  waitRefSchema,
  waitSchema,
  type Wait,
} from "../schemas/waits";
import {
  ChainRefused,
  TooManyReturns,
  TooManyWaits,
  WaitNotFound,
  WaitTimeRefused,
  WaitUnread,
  type WaitPlace,
  type WaitRow,
} from "../waits/desk";
import { waitDesk, waitThatBegan } from "../waits/start";

// "Tell me when" and "I come back at 15:40" in a chat (rung 4: Hermes's routines and page monitor
// start a run of their own on a schedule until somebody removes it, and none goes on with a chat
// once and then ends. Its `/loop --later --times 1` does, but a session holds one loop at a time).

const ref = chatInput.extend(waitRefSchema.shape);

/** Who asked for a wait decides about it, and whoever manages the Bot. */
const decides = (access: Access, { botId, userId }: Pick<WaitRow, "botId" | "userId">) =>
  access.person !== null && (access.person.id === userId || access.may(botId, "manage"));

const stateOf = ({ end, due }: WaitRow): Wait["state"] =>
  end === "failed" || end === "missed" || end === "written" ? end : due ? "due" : "waiting";

export const toWait = (access: Access, row: WaitRow): Wait => ({
  id: row.id,
  kind: row.condition.kind,
  label: row.label,
  until: row.until.getTime(),
  state: stateOf(row),
  unlessWritten: row.condition.kind === "time" && row.condition.after !== undefined,
  mine: decides(access, row),
});

async function refused<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof WaitNotFound)
      throw new ORPCError("NOT_FOUND", {
        message: "There is no such wait, task or question, or it is over already.",
      });
    if (error instanceof TooManyWaits)
      throw new ORPCError("CONFLICT", {
        message: "This Bot already waits for ten things. One has to end first.",
      });
    if (error instanceof TooManyReturns)
      throw new ORPCError("CONFLICT", {
        message: `You already come back to this chat ${RETURNS_MAX} times. One has to end first.`,
      });
    if (error instanceof ChainRefused)
      throw new ORPCError("FORBIDDEN", {
        message: `A wait started this turn, so it can only set a time to come back, and at most ${RETURNS_IN_A_ROW} in a row. The person can ask for more.`,
      });
    if (error instanceof WaitUnread)
      throw new ORPCError("BAD_REQUEST", {
        message:
          "It cannot be read now, so nothing was set. A page has to open without signing in, and be no larger than 256 KB.",
      });
    if (error instanceof WaitTimeRefused)
      throw new ORPCError("BAD_REQUEST", {
        message: "Pick a time within the next seven days, or 31 days to come back to the chat.",
      });
    throw error;
  }
}

/** The chat the Bot's session is. A group's seat, a side session or a messaging app is none. */
async function chatOf(
  source: CompanySource,
  botId: string,
  session: string | null | undefined,
): Promise<string | null> {
  if (session) {
    const origin = await runTeammateAction(source, botId, { op: "origin", session });
    if (origin.op === "origin" && origin.topic !== null) return origin.topic;
    const main = await runTeammateAction(source, botId, { op: "canonical", session });
    if (main.op === "canonical" && main.main) return null;
  }
  throw new ORPCError("BAD_REQUEST", {
    message: "You can only wait in your own chat with a person in Novogent.",
  });
}

async function owned(
  context: CompanySource & { access: Access },
  place: WaitPlace,
  id: string,
): Promise<WaitRow> {
  const row = await refused(waitDesk(context).one(place, id));
  if (!decides(context.access, row)) throw new ORPCError("FORBIDDEN");
  return row;
}

const placeOf = ({ botId, topic }: z.infer<typeof chatInput>): WaitPlace => ({
  botId,
  topic: topic ?? null,
});

export const waitsRouter = {
  /**
   * Waits for one thing in the chat the person asked in, and goes on there once: when it happened,
   * or at the deadline to say that it did not. `already` when it holds now; nothing is kept then,
   * so go on at once. With a `time` you come back to this chat then. Only a person's own message
   * sets one; a turn you came back in may set one more `time`, ten in a row.
   */
  set: personProcedure
    .input(setWaitSchema)
    .output(z.object({ already: z.boolean(), wait: waitSchema.nullable() }))
    .handler(async ({ context, input: { until, ...given } }) => {
      const { bot, person, access } = context;
      if (!bot)
        throw new ORPCError("BAD_REQUEST", { message: "Ask the Bot in its chat to wait for it." });
      const topic = await chatOf(context, bot.profile, bot.session);
      const place = { botId: bot.profile, topic };
      if (!(await inChat(context.db, access, { ...place, userId: person.id })))
        throw new ORPCError("NOT_FOUND", { message: "No such conversation." });
      const after = await waitThatBegan(context, place);
      const row = await refused(
        waitDesk(context).set(
          { ...place, userId: person.id },
          { ...given, ...(until ? { until: Date.parse(until) } : {}) },
          after,
        ),
      );
      return { already: row === null, wait: row && toWait(access, row) };
    }),

  /** What the Bot waits for in this chat, and how the newest waits here ended. */
  list: protectedProcedure
    .input(chatInput)
    .output(z.object({ waits: z.array(waitSchema), ended: z.array(endedWaitSchema) }))
    .handler(async ({ context, input }) => {
      const { open, ended } = await waitDesk(context).list(placeOf(input));
      return { waits: open.map((row) => toWait(context.access, row)), ended };
    }),

  /** Every open wait of the chats the person takes part in, the next one first. */
  all: signedInProcedure
    .output(z.object({ waits: z.array(placedWaitSchema) }))
    .handler(async ({ context }) => {
      const { access, db } = context;
      const userId = context.session.user.id;
      const rows = await waitDesk(context).open();
      const read = await Promise.all(
        rows.map(({ botId, topic }) => inChat(db, access, { botId, topic, userId })),
      );
      return {
        waits: rows
          .filter((_, index) => read[index])
          .map((row) => ({ ...toWait(access, row), botId: row.botId, topic: row.topic })),
      };
    }),

  /**
   * Has the Bot come back to the chat now rather than at its time, or after a time it missed. Never
   * a Bot's call: it could go on by itself for as long as it brings itself back.
   */
  bringBack: signedInProcedure
    .input(ref)
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context, input }) => {
      const { id } = await owned(context, placeOf(input), input.id);
      await refused(waitDesk(context).bringBack(id));
      return { ok: true };
    }),

  /** Another deadline, at most seven days from now; for a time to come back, 31. */
  change: personProcedure
    .input(ref.extend(changeWaitSchema.shape))
    .output(waitSchema)
    .handler(async ({ context, input }) => {
      const { id } = await owned(context, placeOf(input), input.id);
      return toWait(
        context.access,
        await refused(waitDesk(context).move(id, Date.parse(input.until))),
      );
    }),

  /** Ends a wait, or takes that back. One that is over is put out of sight. */
  cancel: personProcedure
    .input(ref.extend(cancelWaitSchema.shape))
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context, input }) => {
      const { id } = await owned(context, placeOf(input), input.id);
      const desk = waitDesk(context);
      await refused(input.canceled ? desk.cancel(id, context.person.id) : desk.restore(id));
      return { ok: true };
    }),
};

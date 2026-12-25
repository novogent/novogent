import { activeBinding } from "../company/bindings";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { companyDirectory } from "../company/installations";
import { personProcedure, protectedProcedure, signedInProcedure } from "../index";
import { runningTopic } from "../live/running-topic";
import { notifierFor, NotificationsError } from "../push/notifier";
import {
  callPersonInputSchema,
  callPersonResultSchema,
  settleCallInputSchema,
  settleCallResultSchema,
} from "../schemas/calls";
import {
  deviceIdSchema,
  notificationsOverviewSchema,
  presenceInputSchema,
  registerDeviceInputSchema,
  setBotDefaultInputSchema,
  setBotNotifyInputSchema,
  setDeviceInputSchema,
  setProgressInputSchema,
  setRoutineNotifyInputSchema,
  testNoteSchema,
  updateNotificationsInputSchema,
  type BotChoices,
} from "../schemas/notifications";

const okSchema = z.object({ ok: z.boolean() });

/** Words a Bot read could ask it to give itself this, so only the person's own device does. */
const onlyTheirDevice = () =>
  new ORPCError("FORBIDDEN", {
    message:
      "Only the person lets a Bot call on its own judgment, or as asked again, in Settings, Notifications, on their own device.",
  });

/** Runs a change to one of the person's devices; a device that is not theirs is NOT_FOUND. */
async function onDevice(work: () => Promise<void>, notFound: () => Error): Promise<{ ok: true }> {
  try {
    await work();
  } catch (error) {
    if (error instanceof NotificationsError && error.code === "NOT_FOUND") throw notFound();
    throw error;
  }
  return { ok: true };
}

/**
 * A person's notifications: the devices they get them on (this browser signs up with its push
 * subscription), what they hear about, and where they are, so the server tells only the right
 * device. Every procedure acts on the signed-in person's own records.
 */
export const notificationsRouter = {
  /** The push key to subscribe with, the person's devices and choices, and whether the asking browser is known. */
  overview: personProcedure
    .input(z.object({ device: deviceIdSchema.optional() }))
    .output(notificationsOverviewSchema)
    .handler(async ({ context, input }) => {
      const { access, db, person, session } = context;
      const seen = await notifierFor(db).overview(person.id, input.device, session?.session.id);
      const visible = (choices: BotChoices): BotChoices => ({
        ...choices,
        bots: Object.fromEntries(Object.entries(choices.bots).filter(([id]) => access.sees(id))),
      });
      return {
        ...seen,
        bots: visible(seen.bots),
        devices: seen.devices.map((each) => ({ ...each, bots: each.bots && visible(each.bots) })),
        mutedRoutines: seen.mutedRoutines.filter(({ botId }) => access.sees(botId)),
        calls: {
          ...seen.calls,
          offBots: seen.calls.offBots.filter((id) => access.sees(id)),
          notAskedBots: seen.calls.notAskedBots.filter((id) => access.sees(id)),
          ownBots: seen.calls.ownBots.filter((id) => access.sees(id)),
        },
      };
    }),

  /** Signs this browser up, or refreshes it (new keys, language or name); returns its device id. */
  register: signedInProcedure
    .input(registerDeviceInputSchema)
    .output(z.object({ device: z.string() }))
    .errors({ BAD_SUBSCRIPTION: { status: 422 } })
    .handler(async ({ context, input, errors }) => {
      try {
        const device = await notifierFor(context.db).register(
          context.session.user.id,
          context.session.session.id,
          input,
        );
        return { device };
      } catch (error) {
        if (error instanceof NotificationsError) throw errors.BAD_SUBSCRIPTION();
        throw error;
      }
    }),

  /** Forgets one of the person's devices; nothing is sent to it again. */
  remove: personProcedure
    .input(z.object({ device: deviceIdSchema }))
    .output(okSchema)
    .handler(async ({ context, input }) => {
      await notifierFor(context.db).remove(context.person.id, input.device);
      return { ok: true };
    }),

  /** Sends one note to one of the person's devices, to see that notes arrive there. */
  test: personProcedure
    .input(z.object({ device: deviceIdSchema }))
    .output(testNoteSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      try {
        return await notifierFor(context.db).test(context.person.id, input.device);
      } catch (error) {
        if (error instanceof NotificationsError && error.code === "NOT_FOUND")
          throw errors.NOT_FOUND();
        throw error;
      }
    }),

  /**
   * Turns one of the person's devices on or off, keeping it signed up, and gives it its own Bot
   * choices or sends it back to the person's.
   */
  setDevice: personProcedure
    .input(setDeviceInputSchema)
    .output(okSchema)
    .errors({ NOT_FOUND: {} })
    .handler(({ context, input, errors }) =>
      onDevice(
        () => notifierFor(context.db).setDevice(context.person.id, input.device, input),
        () => errors.NOT_FOUND(),
      ),
    ),

  /** The asking phone says whether it shows the progress of long replies on its lock screen. */
  setProgress: signedInProcedure
    .input(setProgressInputSchema)
    .output(okSchema)
    .errors({ NOT_FOUND: {} })
    .handler(({ context, input, errors }) =>
      onDevice(
        () =>
          notifierFor(context.db).setProgress(
            context.session.user.id,
            context.session.session.id,
            input.device,
            input.shows,
          ),
        () => errors.NOT_FOUND(),
      ),
    ),

  /** Hides what notes say, sets or clears the quiet hours, or sets what Bots may call about. */
  update: personProcedure
    .input(updateNotificationsInputSchema)
    .output(okSchema)
    .handler(async ({ context, input }) => {
      if (context.bot && (input.calls?.own || input.calls?.ownInQuietHours))
        throw onlyTheirDevice();
      await notifierFor(context.db).update(context.person.id, input);
      return { ok: true };
    }),

  /** How much the person, or one of their devices, hears from this Bot, and whether it may call. */
  setBot: personProcedure
    .input(setBotNotifyInputSchema)
    .output(okSchema)
    .errors({ NOT_FOUND: {} })
    .handler(({ context, input, errors }) =>
      onDevice(
        async () => {
          const { botId, level, device, mayCall, callsWhenAsked, callsOnItsOwn } = input;
          if (context.bot && (callsWhenAsked || callsOnItsOwn)) throw onlyTheirDevice();
          await activeBinding(context.db, botId);
          const notifier = notifierFor(context.db);
          if (level !== undefined) await notifier.setBot(context.person.id, botId, level, device);
          if ([mayCall, callsWhenAsked, callsOnItsOwn].some((each) => each !== undefined))
            await notifier.calls.setBot(context.person.id, botId, {
              may: mayCall,
              asked: callsWhenAsked,
              own: callsOnItsOwn,
            });
        },
        () => errors.NOT_FOUND(),
      ),
    ),

  /** How much the person, or one of their devices, hears from every Bot not chosen for. */
  setBotDefault: personProcedure
    .input(setBotDefaultInputSchema)
    .output(okSchema)
    .errors({ NOT_FOUND: {} })
    .handler(({ context, input, errors }) =>
      onDevice(
        () => notifierFor(context.db).setBotDefault(context.person.id, input.level, input.device),
        () => errors.NOT_FOUND(),
      ),
    ),

  /** Mutes one routine's results for the person; a failing run still reaches them. */
  setRoutine: personProcedure
    .input(setRoutineNotifyInputSchema)
    .output(okSchema)
    .handler(async ({ context, input }) => {
      await activeBinding(context.db, input.botId);
      await notifierFor(context.db).setRoutine(
        context.person.id,
        input.botId,
        input.routineId,
        input.muted,
      );
      return { ok: true };
    }),

  /** One tab says where the person is: on every change, every 20 seconds, and as it closes. */
  presence: signedInProcedure
    .input(presenceInputSchema)
    .output(okSchema)
    .handler(({ context, input }) => {
      notifierFor(context.db).presenceReport(
        context.session.user.id,
        context.session.session.id,
        input,
      );
      return { ok: true };
    }),

  /**
   * A Bot rings the person its turn, routine or card runs for, on their open apps: because they
   * asked for the call, or on its own judgment where they allowed it that.
   */
  callPerson: protectedProcedure
    .input(callPersonInputSchema)
    .output(callPersonResultSchema)
    .handler(async ({ context, input }) => {
      const { bot, db } = context;
      const userId = bot?.person?.id ?? bot?.work?.userId;
      if (!bot || !userId)
        throw new ORPCError("FORBIDDEN", {
          message: "A Bot calls the person its own turn runs for, and this turn runs for nobody.",
        });
      const botId = bot.profile;
      const talking = bot.person !== null || bot.work?.shared === true;
      const [name, topic] = await Promise.all([
        companyDirectory(context)
          .then(({ bots }) => bots.find((each) => each.id === botId)?.name)
          .catch(() => undefined),
        talking ? runningTopic(context, userId, botId) : undefined,
      ]);
      return notifierFor(db).calls.place(
        {
          userId,
          botId,
          botName: name || botId,
          topic,
          unprompted: bot.person === null && bot.work?.outside === true,
        },
        input,
      );
    }),

  /** Answers or declines the call ringing for the person; the first device to answer gets it. */
  settleCall: signedInProcedure
    .input(settleCallInputSchema)
    .output(settleCallResultSchema)
    .handler(async ({ context, input }) => ({
      call: await notifierFor(context.db).calls.settle(context.session.user.id, input),
    })),
};

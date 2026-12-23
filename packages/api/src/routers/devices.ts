import { eventIterator } from "@orpc/server";
import { z } from "zod";

import { answersOnApps, severalReach } from "../company/several";
import { deviceDesk } from "../devices/desk";
import { signedInProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import {
  botAllowedInput,
  deviceAnswerInput,
  deviceMessageSchema,
  openDeviceLinkInput,
} from "../schemas/devices";

/** What a person's desktop app opens and answers for the computer it runs on (ADR-031). */
export const devicesRouter = {
  /**
   * The stream on which the server says the workspace's rule on where Bots work, has marks confirmed
   * and asks for work on this computer. It ends with the sign-in, and a second one of the same
   * sign-in and computer takes its place.
   */
  link: signedInProcedure
    .input(openDeviceLinkInput)
    .output(eventIterator(deviceMessageSchema))
    .handler(({ context, input, signal }) => {
      const { user, session } = context.session;
      return deviceDesk(context.db).open(
        { ...input, userId: user.id, sessionId: session.id },
        signal,
      );
    }),

  /** Answers what the stream asked. `taken` is false once nobody waits for the answer. */
  answer: signedInProcedure
    .input(deviceAnswerInput)
    .output(z.object({ taken: z.boolean() }))
    .handler(({ context, input }) => {
      const { user, session } = context.session;
      return {
        taken: deviceDesk(context.db).answer({ userId: user.id, sessionId: session.id }, input),
      };
    }),

  /**
   * Puts into the change log that the caller allowed or turned off a Bot on this computer. The switch
   * itself is on the computer, and nothing here turns it. `recorded` is false without the computer's
   * open link, or for a Bot the caller does not see.
   */
  allowed: signedInProcedure
    .input(botAllowedInput)
    .output(z.object({ recorded: z.boolean() }))
    .handler(async ({ context, input }) => {
      const { user, session } = context.session;
      return {
        recorded:
          context.access.sees(input.botId) &&
          (await deviceDesk(context.db).allowed({ userId: user.id, sessionId: session.id }, input)),
      };
    }),

  /**
   * Whether the Bot is one person's alone, without which it works on nobody's computer. A Hermes
   * that does not say which messaging apps are on counts as one that has some.
   */
  alone: signedInProcedure
    .input(z.strictObject({ botId: botIdSchema }))
    .output(z.object({ alone: z.boolean() }))
    .handler(async ({ context, input: { botId } }) => ({
      alone:
        !(await severalReach(context.db, botId)) &&
        !(await answersOnApps(context.hermes, botId).catch(() => true)),
    })),
};

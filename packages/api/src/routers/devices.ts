import { eventIterator } from "@orpc/server";
import { z } from "zod";

import { deviceDesk } from "../devices/desk";
import { signedInProcedure } from "../index";
import { deviceAnswerInput, deviceMessageSchema, openDeviceLinkInput } from "../schemas/devices";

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
};

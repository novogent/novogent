import { profileName } from "../company/identity";
import type { HermesHub } from "@novogent/hermes";

import { readScanRequest, startScan, type ScanLook } from "../bot-calls";
import { signedInProcedure } from "../index";
import { scanRequestSchema, scanStartSchema } from "../schemas/scan-requests";
import { cardAnswerInputSchema, requestCallInputSchema } from "../schemas/secret-requests";
import { requestChat } from "./secrets";

/**
 * The Bot's link as the server follows it. A WhatsApp code is read without keeping it alive: only a
 * screen that shows it does that, so a code nobody looks at any more ends.
 */
function lookOf(hub: HermesHub): ScanLook {
  const setups = hub.channelSetups;
  return (app, botId) => {
    if (app === "telegram") {
      const setup = setups.telegram.get(profileName(hub, botId));
      return (
        setup && {
          phase: setup.phase,
          account: null,
          username: setup.username,
          failure: setup.failure,
        }
      );
    }
    const link = setups.whatsapp.get(profileName(hub, botId));
    return (
      link && { phase: link.phase, account: link.account, username: null, failure: link.failure }
    );
  };
}

/**
 * The codes a Bot asks a person to scan with its `request_scan` tool. Only a person's own device
 * calls these: the link starts with their rights, and its code reaches only their screen, which
 * reads it from `messaging.setups`.
 */
export const scansRouter = {
  /** The request a chat's card stands for: what it links, for which Bot, and how it ended. */
  request: signedInProcedure
    .input(requestCallInputSchema)
    .output(scanRequestSchema)
    .handler(async ({ context, input }) => {
      const person = context.session.user;
      const chat = requestChat(
        await context.hermes(input.botId),
        { botId: input.botId, topic: input.topic ?? null, origins: context.trustedOrigins },
        person,
      );
      return readScanRequest(chat, input.callId, person);
    }),

  /** Starts the link the request names (again, after one ended) and follows it to its end. */
  start: signedInProcedure
    .input(cardAnswerInputSchema)
    .output(scanStartSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const chat = requestChat(
        hub,
        { botId: input.botId, topic: input.topic ?? null, origins: context.trustedOrigins },
        context.session.user,
      );
      return startScan(context, chat, input, async (target) =>
        lookOf(await context.hermes(target)),
      );
    }),
};

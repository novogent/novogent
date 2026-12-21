import { runScanAction } from "../company/ability-dispatch";
import { locateProfile } from "../company/profile-dispatch";
import { BindingError } from "../company/bindings";
import type { CompanySource } from "../company/installations";

import { readScanRequest, startScan, type ScanLook } from "../bot-calls";
import { signedInProcedure } from "../index";
import { scanRequestSchema, scanStartSchema } from "../schemas/scan-requests";
import { cardAnswerInputSchema, requestCallInputSchema } from "../schemas/secret-requests";
import { requestChat } from "./secrets";

/**
 * The Bot's link as the server follows it. A WhatsApp code is read without keeping it alive: only a
 * screen that shows it does that, so a code nobody looks at any more ends.
 */
async function lookOf(context: CompanySource, id: string): Promise<ScanLook> {
  const target = await locateProfile(context, id);
  return async (app, botId) => {
    if (botId !== id) throw new BindingError("mismatch");
    await target.verify();
    const reply = await runScanAction(context, id, { op: "setups", watching: false });
    if (reply.op !== "setups") throw new BindingError("mismatch");
    await target.verify();
    if (app === "telegram") {
      const setup = reply.setups.telegram;
      return (
        setup && {
          phase: setup.phase,
          account: null,
          username: setup.username,
          failure: setup.failure,
        }
      );
    }
    const link = reply.setups.whatsapp;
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
      const chat = await requestChat(context, input, person);
      return readScanRequest(chat, input.callId, person);
    }),

  /** Starts the link the request names (again, after one ended) and follows it to its end. */
  start: signedInProcedure
    .input(cardAnswerInputSchema)
    .output(scanStartSchema)
    .handler(async ({ context, input }) => {
      const chat = await requestChat(context, input, context.session.user);
      return startScan(context, chat, input, (target) => lookOf(context, target));
    }),
};

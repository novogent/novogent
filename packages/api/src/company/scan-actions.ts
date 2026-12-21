import { messaging, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import {
  channelSetupsSchema,
  setupsInputSchema,
  telegramSetupSchema,
  telegramStartInputSchema,
  telegramStartResultSchema,
  whatsAppLinkSchema,
  whatsAppStartInputSchema,
} from "../schemas/messaging";
import { BindingError } from "./bindings";

/** The verified target selects the profile. A scan action cannot redirect a setup. */
export const scanAction = z.discriminatedUnion("op", [
  setupsInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("setups") }),
  telegramStartInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("telegramStart") }),
  z.strictObject({ op: z.literal("telegramCancel") }),
  whatsAppStartInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("whatsAppStart") }),
  z.strictObject({ op: z.literal("whatsAppDecide"), claim: z.uuid(), allowed: z.boolean() }),
  z.strictObject({ op: z.literal("whatsAppCancel") }),
]);
export type ScanAction = z.infer<typeof scanAction>;

export const scanResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("setups"),
    setups: channelSetupsSchema,
    claim: z.uuid().nullable(),
  }),
  z.strictObject({ op: z.literal("telegramStart"), result: telegramStartResultSchema }),
  z.strictObject({ op: z.literal("telegramCancel") }),
  z.strictObject({ op: z.literal("whatsAppStart"), link: whatsAppLinkSchema }),
  z.strictObject({ op: z.literal("whatsAppDecide"), link: whatsAppLinkSchema.nullable() }),
  z.strictObject({ op: z.literal("whatsAppCancel") }),
]);
export type ScanResult = z.infer<typeof scanResult>;

const toWhatsAppLink = (link: messaging.WhatsAppLink) =>
  whatsAppLinkSchema.parse({ ...link, mode: link.mode === "self-chat" ? "self" : "spare" });

export async function executeScan(
  hub: HermesHub,
  profile: string,
  action: ScanAction,
): Promise<ScanResult> {
  const { op } = action;
  const { telegram, whatsapp } = hub.channelSetups;
  try {
    switch (op) {
      case "setups": {
        const link = whatsapp.get(profile, action.watching);
        return {
          op,
          claim: whatsapp.pendingClaim(profile),
          setups: channelSetupsSchema.parse({
            telegram: telegram.get(profile),
            whatsapp: link ? toWhatsAppLink(link) : null,
          }),
        };
      }
      case "telegramStart": {
        const setup = await telegram.start(profile, action.name);
        return { op, result: { ok: true, setup: telegramSetupSchema.parse(setup) } };
      }
      case "telegramCancel":
        telegram.cancel(profile);
        return { op };
      case "whatsAppStart": {
        const mode = action.mode === "self" ? "self-chat" : "bot";
        return { op, link: toWhatsAppLink(whatsapp.start(profile, mode, action.fresh)) };
      }
      case "whatsAppDecide": {
        const link = await whatsapp.decide(profile, action.claim, action.allowed);
        return { op, link: link ? toWhatsAppLink(link) : null };
      }
      case "whatsAppCancel":
        whatsapp.cancel(profile);
        return { op };
    }
  } catch (error) {
    if (op === "telegramStart" && error instanceof messaging.TelegramStartError) {
      return { op, result: { ok: false, reason: error.reason } };
    }
    // Setup errors can contain the pairing link or a code.
    throw new BindingError("unreachable");
  }
}

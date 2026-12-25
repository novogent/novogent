import { mailAddress, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { secret } from "../schemas/secret";

// What the mailbox behind a Bot's mail address is asked, on the home that Bot runs in. The company
// server decided before each of these whose mail it is and what may happen with it.

const address = z.string().min(3).max(320);
const mail = { validity: z.number().int().nonnegative(), uid: z.number().int().positive() };
const receiver = z.string().min(1).max(300);

export const mailAction = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("setUp"),
    mailbox: address,
    password: secret(z.string().min(1).max(1000)),
    imap: z.string().min(1).max(300),
    smtp: z.string().min(1).max(300),
  }),
  z.strictObject({ op: z.literal("clear") }),
  z.strictObject({
    op: z.literal("look"),
    address,
    receiver,
    validity: mail.validity.nullable(),
    after: z.number().int().nonnegative().nullable(),
  }),
  z.strictObject({ op: z.literal("take"), ...mail, receiver, sender: address }),
  z.strictObject({
    op: z.literal("send"),
    address,
    name: z.string().max(400),
    to: address,
    subject: z.string().max(400),
    text: z.string().min(1).max(200_000),
    key: z.string().min(8).max(80),
    answers: z.string().max(400).nullable(),
    thread: z.array(z.string().max(400)).max(21),
  }),
  z.strictObject({ op: z.literal("remove"), ...mail }),
]);
export type MailAction = z.infer<typeof mailAction>;

export const mailResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("setUp"),
    trouble: mailAddress.mailTroubleSchema.nullable(),
    /** Null: the mail server's checks of senders cannot be told from a forger's, or trouble. */
    receiver: z.string().max(300).nullable(),
  }),
  z.strictObject({ op: z.literal("clear") }),
  z.strictObject({ op: z.literal("look"), value: mailAddress.mailLookSchema }),
  z.strictObject({ op: z.literal("take"), value: mailAddress.mailTakeSchema }),
  z.strictObject({ op: z.literal("send"), value: mailAddress.mailSentSchema }),
  z.strictObject({ op: z.literal("remove"), value: mailAddress.mailMovedSchema }),
]);
export type MailResult = z.infer<typeof mailResult>;

export async function executeMail(
  hub: HermesHub,
  profile: string,
  action: MailAction,
): Promise<MailResult> {
  const { op } = action;
  switch (op) {
    case "setUp": {
      const learned = await mailAddress.setUpMailbox(hub, profile, action);
      return learned.trouble === null
        ? { op, trouble: null, receiver: learned.receiver }
        : { op, trouble: learned.trouble, receiver: null };
    }
    case "clear":
      await mailAddress.clearMailbox(hub, profile);
      return { op };
    case "look": {
      const { op: _, ...asked } = action;
      return { op, value: await mailAddress.look(hub.api, profile, asked) };
    }
    case "take": {
      const { op: _, ...asked } = action;
      return { op, value: await mailAddress.take(hub.api, profile, asked) };
    }
    case "send": {
      const { op: _, ...sent } = action;
      return { op, value: await mailAddress.send(hub.api, profile, sent) };
    }
    case "remove":
      return {
        op,
        value: await mailAddress.remove(hub.api, profile, {
          validity: action.validity,
          uid: action.uid,
        }),
      };
  }
}

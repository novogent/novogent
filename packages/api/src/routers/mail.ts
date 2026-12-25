import { channelOwner } from "@novogent/db/schema/routines";
import { botMailbox } from "@novogent/db/schema/mail";
import { eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { currentPerson } from "../access/access";
import { runMailAction } from "../company/ability-dispatch";
import { platformIdentity } from "../company/channel-owner";
import type { Context } from "../context";
import {
  protectedProcedure,
  signedInOwnerProcedure,
  signedInProcedure,
  superadminProcedure,
} from "../index";
import { LinkExpired, LinkRefused } from "../mail/desk";
import { mailDesk } from "../mail/start";
import { botIdSchema } from "../schemas/bots";
import {
  botMailAddressSchema,
  keptMailSchema,
  linkRefusalSchema,
  mailAddressSchema,
  mailNoticeSchema,
  mailRefusalSchema,
  myMailSchema,
  setUpMailSchema,
  type MailRefusal,
} from "../schemas/mail";

const okSchema = z.object({ ok: z.boolean() });
const botInput = z.object({ botId: botIdSchema });
const idSchema = z.string().min(1).max(64);

const refusedLink = {
  LINK_REFUSED: { status: 409, data: z.object({ reason: linkRefusalSchema }) },
};

/** Runs `work`, and answers a refused link with its reason through `refuse`. */
async function linked<T>(
  work: Promise<T>,
  refuse: (refusal: { data: { reason: LinkRefused["reason"] } }) => Error,
): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof LinkRefused) throw refuse({ data: { reason: error.reason } });
    throw error;
  }
}

/** Whether a Bot reads this mailbox through Hermes's own email channel, which would answer as well. */
async function readsAsChannel({ db }: Pick<Context, "db">, mailbox: string): Promise<boolean> {
  const digest = platformIdentity({
    platform: "email",
    values: { EMAIL_ADDRESS: mailbox },
    clear: [],
  });
  if (!digest) return false;
  const [held] = await db
    .select({ botId: channelOwner.botId })
    .from(channelOwner)
    .where(eq(channelOwner.digest, digest));
  return held !== undefined;
}

/**
 * The mail address of a Bot and the addresses people write to it from (ADR-029; rung 3: Hermes's own
 * email channel knows no person of the company and says nothing of the mail it drops).
 */
export const mailRouter = {
  /** The Bot's address, whether its mailbox can be read, and which of the caller's addresses count. */
  address: protectedProcedure
    .input(botInput)
    .output(botMailAddressSchema)
    .handler(async ({ context, input: { botId } }) => {
      const desk = mailDesk(context);
      const { person, owner } = context.access;
      const [box, mine] = await Promise.all([
        desk.box(botId),
        person ? desk.addresses(person.id) : [],
      ]);
      return {
        address: box?.address ?? null,
        lookedAt: box?.lookedAt?.getTime() ?? null,
        trouble: box?.trouble ?? null,
        ...(owner && box ? { mailbox: box.mailbox } : {}),
        mine: mine.flatMap((row) => (row.confirmedAt ? [row.address] : [])),
      };
    }),

  /** Gives the Bot the address of a mailbox the owner has, or changes the mailbox behind it. */
  setUp: superadminProcedure
    .input(setUpMailSchema)
    .output(okSchema)
    .errors({ MAIL_REFUSED: { status: 409, data: z.object({ reason: mailRefusalSchema }) } })
    .handler(async ({ context, input, errors, signal }) => {
      const { botId, mailbox, password, imap, smtp } = input;
      const address = input.address ?? mailbox;
      const desk = mailDesk(context);
      if (await desk.isTaken(botId, { address, mailbox }))
        throw errors.MAIL_REFUSED({ data: { reason: "taken" } });
      if (await readsAsChannel(context, mailbox))
        throw errors.MAIL_REFUSED({ data: { reason: "channel" } });
      const before = await desk.box(botId);
      const { trouble, receiver } = await runMailAction(
        context,
        botId,
        { op: "setUp", mailbox, password, imap, smtp },
        signal,
      );
      const reason: MailRefusal | null = trouble ?? (receiver ? null : "receiver");
      if (reason || !receiver) {
        // The profile holds the new account now; one that does not work must not stay behind the
        // address of another mailbox.
        if (before?.mailbox === mailbox) {
          if (trouble) await desk.trouble(botId, trouble);
        } else if (trouble !== "channel") {
          await runMailAction(context, botId, { op: "clear" });
          if (before) await desk.dropBox(botId);
        }
        throw errors.MAIL_REFUSED({ data: { reason: reason ?? "receiver" } });
      }
      await desk.keepBox({
        botId,
        address,
        mailbox,
        receiver,
        setUpBy: context.access.person?.id ?? null,
      });
      return { ok: true };
    }),

  /** Takes the address away and forgets the mailbox and the mails listed; the mailbox keeps them. */
  turnOff: superadminProcedure
    .input(botInput)
    .output(okSchema)
    .handler(async ({ context, input: { botId } }) => {
      await runMailAction(context, botId, { op: "clear" });
      await mailDesk(context).dropBox(botId);
      return { ok: true };
    }),

  /** Mail that started nothing, with why. Strangers wrote its subjects, so no Bot reads the list. */
  others: signedInOwnerProcedure
    .input(botInput)
    .output(z.array(keptMailSchema))
    .handler(async ({ context, input: { botId } }) =>
      (await mailDesk(context).others(botId)).flatMap(
        ({ id, sender, senderName, subject, at, reason }) =>
          reason ? [{ id, from: sender, name: senderName, subject, at: at.getTime(), reason }] : [],
      ),
    ),

  /** Deletes a listed mail; `moved` false: it stays in the mailbox, which has no bin to offer. */
  deleteOther: signedInOwnerProcedure
    .input(botInput.extend({ id: idSchema }))
    .output(z.object({ moved: z.boolean() }))
    .handler(async ({ context, input: { botId, id } }) => {
      const desk = mailDesk(context);
      const mail = await desk.keptMail(botId, id);
      if (!mail) throw new ORPCError("NOT_FOUND", { message: "No such mail." });
      const { value } = await runMailAction(context, botId, {
        op: "remove",
        validity: mail.uidValidity,
        uid: mail.uid,
      });
      if (value.trouble !== null) throw new ORPCError("SERVICE_UNAVAILABLE");
      await desk.forget(id);
      return { moved: value.moved };
    }),

  /** Mails the sender of a listed mail the link that makes the address `userId`'s. */
  addSender: signedInOwnerProcedure
    .input(botInput.extend({ id: idSchema, userId: idSchema }))
    .output(okSchema)
    .errors(refusedLink)
    .handler(async ({ context, input: { botId, id, userId }, errors }) => {
      const desk = mailDesk(context);
      const mail = await desk.keptMail(botId, id);
      const address = mailAddressSchema.safeParse(mail?.sender);
      if (!mail || !address.success || !(await currentPerson(context, userId)))
        throw new ORPCError("NOT_FOUND", { message: "No such mail or person." });
      await linked(desk.invite(botId, userId, address.data), errors.LINK_REFUSED);
      return { ok: true };
    }),

  /** The caller's own addresses, confirmed or not. */
  mine: signedInProcedure.output(z.array(myMailSchema)).handler(async ({ context }) =>
    (await mailDesk(context).addresses(context.session.user.id)).map(
      ({ address, confirmedAt, sentAt }) => ({
        address,
        confirmed: confirmedAt !== null,
        sentAt: sentAt.getTime(),
      }),
    ),
  ),

  /** Mails a link to an address of the caller's, from the mailbox of a Bot they may write to. */
  addMine: signedInProcedure
    .input(z.object({ address: mailAddressSchema }))
    .output(okSchema)
    .errors(refusedLink)
    .handler(async ({ context, input: { address }, errors }) => {
      const boxes = await context.db
        .select({ botId: botMailbox.botId, trouble: botMailbox.trouble })
        .from(botMailbox);
      const usable = boxes.filter(({ botId }) => context.access.may(botId, "message"));
      const sender = usable.find(({ trouble }) => trouble === null) ?? usable[0];
      if (!sender) throw errors.LINK_REFUSED({ data: { reason: "noMailbox" } });
      await linked(
        mailDesk(context).invite(sender.botId, context.session.user.id, address),
        errors.LINK_REFUSED,
      );
      return { ok: true };
    }),

  removeMine: signedInProcedure
    .input(z.object({ address: z.string().min(3).max(320) }))
    .output(okSchema)
    .handler(async ({ context, input: { address } }) => {
      await mailDesk(context).removeAddress(context.session.user.id, address);
      return { ok: true };
    }),

  /** Makes the address the link was sent to the caller's own. */
  confirm: signedInProcedure
    .input(z.object({ key: z.string().min(20).max(200) }))
    .output(z.object({ address: z.string() }))
    .errors({ ...refusedLink, LINK_EXPIRED: { status: 410 } })
    .handler(async ({ context, input: { key }, errors }) => {
      try {
        const address = await linked(
          mailDesk(context).confirm(context.session.user.id, key),
          errors.LINK_REFUSED,
        );
        return { address };
      } catch (error) {
        if (error instanceof LinkExpired) throw errors.LINK_EXPIRED();
        throw error;
      }
    }),

  /** Mail in the caller's name that started nothing or whose answer did not go. */
  notices: signedInProcedure.output(z.array(mailNoticeSchema)).handler(async ({ context }) =>
    (await mailDesk(context).notices(context.session.user.id)).flatMap(({ mail, address }) => {
      const what = mail.failure ?? mail.reason;
      const { id, botId, subject, at, topic } = mail;
      return what ? [{ id, botId, address, subject, at: at.getTime(), what, topic }] : [];
    }),
  ),

  /** Puts one of these away. */
  seeNotice: signedInProcedure
    .input(z.object({ id: idSchema }))
    .output(okSchema)
    .handler(async ({ context, input: { id } }) => {
      await mailDesk(context).seeNotice(context.session.user.id, id);
      return { ok: true };
    }),
};

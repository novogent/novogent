import type { Database } from "@novogent/db";
import { deliveredReply, NoSuchTopic, teammates, type mailAddress } from "@novogent/hermes";
import { loadFixedT } from "@novogent/i18n/catalog";

import { accessFor } from "../access/access";
import { runMailAction, runTeammateAction } from "../company/ability-dispatch";
import { requireApart } from "../company/apart";
import { BindingError } from "../company/bindings";
import { budgetDesk } from "../company/budget";
import { runChat } from "../company/chat-dispatch";
import { conversationFor, keepTopic } from "../company/conversations";
import { companyDirectory } from "../company/installations";
import { installationLanguage, personLanguage } from "../company/person-language";
import { dropQuestion, keepQuestion } from "../company/turn";
import type { ServerContext } from "../context";
import { TOPIC_TITLE_MAX } from "../schemas/topic-id";
import { MailDesk, type MailboxRow, type MailTurn } from "./desk";

type Server = Pick<
  ServerContext,
  "db" | "hermes" | "installations" | "trustedOrigins" | "installation"
>;

const CREATE_TRIES = 3;

/** Where people outside the house open Novogent, for a link in a mail. */
const webOrigin = ({ trustedOrigins }: Server): string =>
  trustedOrigins.find((each) => each.startsWith("https://")) ?? trustedOrigins[0] ?? "";

async function wordsFor({ db, installation }: Server, userId: string) {
  const language = await personLanguage(db, userId, installationLanguage(installation));
  return (await loadFixedT(language)).t;
}

async function nameOf(server: Server, botId: string): Promise<string> {
  const { bots } = await companyDirectory(server);
  return bots.find((bot) => bot.id === botId)?.name ?? "Bot";
}

const isGone = (error: unknown) =>
  error instanceof BindingError && ["unknown", "removed"].includes(error.reason);

async function ready(
  server: Server,
  userId: string,
  botId: string,
): Promise<"go" | "held" | "gone"> {
  try {
    if (await budgetDesk(server).isHeld(botId)) return "held";
    await requireApart(server, botId, { asker: userId });
    return "go";
  } catch (error) {
    if (isGone(error)) return "gone";
    // A computer that is away, or settings Hermes did not confirm: the mail waits.
    return "held";
  }
}

async function openTopic(
  server: Server,
  userId: string,
  botId: string,
  subject: string,
): Promise<string> {
  let title: string | undefined = subject.slice(0, TOPIC_TITLE_MAX).trim() || undefined;
  for (let attempt = 0; attempt < CREATE_TRIES; attempt += 1) {
    const reply = await runChat(server, botId, {
      kind: "topic",
      action: { op: "create", title },
    });
    if (reply.kind !== "topic" || reply.result.op !== "create") throw new BindingError("mismatch");
    const { outcome } = reply.result;
    // Hermes names one without a title after its first answer.
    if (outcome === "TITLE_TAKEN") title = undefined;
    else if (await keepTopic(server, { botId, userId }, outcome, title ?? null)) return outcome.id;
  }
  throw new BindingError("changed");
}

/**
 * Gives the mail to its Bot in the person's topic. The turn has the rights the person was given by
 * name and never `manage`, because a stranger's words stand beside theirs in it.
 */
async function work(
  server: Server,
  { userId, botId, topic, delivery, text }: MailTurn,
): Promise<teammates.TeammateAnswer> {
  // Also when only the receipt is read: a server that started anew knows of no turn before it.
  keepQuestion(server.db, delivery, { bot: botId, standing: { userId, outside: true }, line: [] });
  const read = await runTeammateAction(server, botId, {
    op: "relay",
    delivery: { id: delivery, message: text, from: { profile: botId, handle: "mail" } },
    topic,
  }).catch((error: unknown) => {
    // Asking again brings back no chat its person deleted for good.
    if (error instanceof NoSuchTopic) return null;
    throw error;
  });
  if (!read) {
    dropQuestion(server.db, delivery);
    return { status: "failed", error: "The chat is gone" };
  }
  if (read.op !== "relay") throw new BindingError("mismatch");
  const answer = teammates.answerIn(read.receipt);
  if (answer.status !== "waiting") dropQuestion(server.db, delivery);
  return answer;
}

async function look(server: Server, box: MailboxRow): Promise<mailAddress.MailLook> {
  try {
    const { value } = await runMailAction(server, box.botId, {
      op: "look",
      address: box.address,
      receiver: box.receiver,
      validity: box.uidValidity,
      after: box.lastUid,
    });
    return value;
  } catch (error) {
    // A deleted Bot can still be brought back, and its mailbox with it.
    if (isGone(error)) return { trouble: "missing" };
    throw error;
  }
}

const desks = new WeakMap<Database, MailDesk>();

/** The company's one desk; it looks into no mailbox until the server starts it. */
export function mailDesk(source: Server, log?: (line: string) => void): MailDesk {
  let desk = desks.get(source.db);
  if (!desk) {
    const { db, hermes, installations, trustedOrigins, installation } = source;
    const server: Server = {
      db,
      hermes,
      trustedOrigins,
      ...(installations ? { installations } : {}),
      ...(installation === undefined ? {} : { installation }),
    };
    desk = new MailDesk({
      db,
      look: (box) => look(server, box),
      take: async (box, mail) =>
        (
          await runMailAction(server, box.botId, {
            op: "take",
            validity: mail.uidValidity,
            uid: mail.uid,
            receiver: box.receiver,
            sender: mail.sender,
          })
        ).value,
      send: async (botId, mail) =>
        (await runMailAction(server, botId, { op: "send", ...mail })).value,
      may: async (userId, botId) => {
        const access = await accessFor(server, userId);
        return access.may(botId, "message") && access.may(botId, "assign");
      },
      ready: (userId, botId) => ready(server, userId, botId),
      holds: (userId, botId, topic) =>
        conversationFor(server, botId, userId, topic).then(
          (held) => held === topic,
          () => false,
        ),
      openTopic: (userId, botId, title) => openTopic(server, userId, botId, title),
      work: (turn) => work(server, turn),
      deliveryId: teammates.deliveryId,
      letter: async ({ userId, botId, topic }, reply) => {
        const t = await wordsFor(server, userId);
        const name = await nameOf(server, botId);
        const url = `${webOrigin(server)}/bots/${botId}?topic=${encodeURIComponent(topic)}`;
        return {
          name,
          text: `${deliveredReply(reply).trim()}\n\n-- \n${t("mail.letter.answer", { name, url })}\n`,
        };
      },
      invitation: async ({ userId, address, key, botId }) => {
        const t = await wordsFor(server, userId);
        const name = await nameOf(server, botId);
        const url = `${webOrigin(server)}/settings/mail?confirm=${key}`;
        return {
          name,
          subject: t("mail.letter.confirmSubject"),
          text: `${t("mail.letter.confirm", { name, address, url })}\n`,
        };
      },
      ...(log ? { log } : {}),
    });
    desks.set(db, desk);
  }
  return desk;
}

import type { Database } from "@novogent/db";
import { call, ORPCError } from "@orpc/server";

import { currentPerson } from "../access/access";
import { BindingError } from "../company/bindings";
import { budgetDesk } from "../company/budget";
import type { Context, Person, ServerContext } from "../context";
import type { Upload } from "../schemas/chat";
import { conversationPlace, type ConversationPlace } from "../schemas/conversation";
import type { GroupFile } from "../schemas/groups";
import type { LaterProblem } from "../schemas/later";
import { LaterDesk, type LaterOutcome, type LaterTry } from "./desk";

type Server = Pick<ServerContext, "db" | "hermes" | "installations" | "trustedOrigins">;

/** The call its writer would make now; what they may do is read again with every procedure. */
function signedInAs(server: Server, person: Person): Context {
  const now = new Date();
  return {
    ...server,
    session: {
      user: person,
      session: {
        id: "later",
        userId: person.id,
        token: "",
        expiresAt: new Date(now.getTime() + 3_600_000),
        createdAt: now,
        updatedAt: now,
      },
    },
  };
}

const PROBLEMS: Readonly<Record<string, LaterProblem>> = {
  PAUSED: "paused",
  BUDGET_STOPPED: "budget",
  AUDIENCE_CHANGED: "readers",
  UNAUTHORIZED: "gone",
  FORBIDDEN: "gone",
  NOT_FOUND: "gone",
  GONE: "gone",
};

/** Refusals Novogent gives before anything reaches the Bot, and that may pass by themselves. */
const PASSING = new Set(["NOT_KEPT_APART"]);

/** What a refusal means for the message; null for one that says nothing about whether it arrived. */
export function outcomeOf(error: unknown): LaterOutcome | null {
  if (!(error instanceof ORPCError)) return null;
  const code = String(error.code);
  const problem = PROBLEMS[code];
  if (problem) return { kind: "problem", problem };
  if (PASSING.has(code)) return { kind: "again" };
  return error.status < 500 && code !== "CONFLICT" ? { kind: "problem", problem: "refused" } : null;
}

const file = ({ name, type, bytes }: Awaited<ReturnType<LaterTry["files"]>>[number]) =>
  new File([bytes], name, { type });

async function toChat(
  context: Context,
  { botId, topic }: Extract<ConversationPlace, { kind: "chat" }>,
  message: LaterTry,
): Promise<LaterOutcome> {
  const { appRouter } = await import("../routers/index");
  const place = () => ({ botId, ...(topic === null ? {} : { topic }) });
  const uploads: Upload[] = [];
  try {
    // Reaches the Bot's Hermes first, so one that is away is found out before anything is sent.
    await call(appRouter.bots.history, { ...place(), limit: 1 }, { context });
    for (const each of await message.files())
      uploads.push(
        await call(appRouter.bots.upload, { ...place(), file: file(each) }, { context }),
      );
  } catch (error) {
    return outcomeOf(error) ?? { kind: "again" };
  }
  try {
    await call(
      appRouter.bots.send,
      {
        ...place(),
        text: message.text,
        images: uploads.flatMap((each) =>
          each.kind === "image" ? [{ path: each.path, mime: each.mime }] : [],
        ),
        files: uploads.flatMap(({ ref }) => (ref ? [ref] : [])),
        // Nobody watches it arrive, so it never changes the course of a running reply.
        how: "queue",
        clientId: message.key,
        ...(message.audience === null ? {} : { audience: message.audience }),
      },
      { context },
    );
    return { kind: "sent" };
  } catch (error) {
    return outcomeOf(error) ?? { kind: "problem", problem: "unknown" };
  }
}

/** The group keeps one message per key, so a try that broke off is made again. */
async function toGroup(
  context: Context,
  { groupId }: Extract<ConversationPlace, { kind: "group" }>,
  message: LaterTry,
): Promise<LaterOutcome> {
  const { appRouter } = await import("../routers/index");
  try {
    const files: GroupFile[] = [];
    for (const each of await message.files())
      files.push(
        await call(
          appRouter.groups.attach,
          { groupId, id: each.id, file: file(each) },
          { context },
        ),
      );
    await call(
      appRouter.groups.send,
      {
        groupId,
        id: message.key,
        text: message.text,
        files,
        ...(message.audience === null ? {} : { audience: message.audience }),
      },
      { context },
    );
    return { kind: "sent" };
  } catch (error) {
    return outcomeOf(error) ?? { kind: "again" };
  }
}

/** Sends the message through the chat's own send, with its writer's rights as they are now. */
async function send(server: Server, message: LaterTry): Promise<LaterOutcome> {
  const place = conversationPlace(message.chat);
  const person = await currentPerson(server, message.userId);
  if (!person || !place) return { kind: "problem", problem: "gone" };
  const context = signedInAs(server, person);
  return place.kind === "group"
    ? toGroup(context, place, message)
    : toChat(context, place, message);
}

/** Whether a stop still holds the chat's Bot; one that is gone lets the send say so. */
async function mayWork(server: Server, chat: string): Promise<boolean> {
  const place = conversationPlace(chat);
  if (place?.kind !== "chat") return true;
  try {
    return await budgetDesk(server).canStart(place.botId);
  } catch (error) {
    return error instanceof BindingError && ["unknown", "removed"].includes(error.reason);
  }
}

const desks = new WeakMap<Database, LaterDesk>();

/** The company's one desk; it sends nothing by itself until the server starts it. */
export function laterDesk(source: Server, log?: (line: string) => void): LaterDesk {
  let desk = desks.get(source.db);
  if (!desk) {
    const { db, hermes, installations, trustedOrigins } = source;
    const server: Server = { db, hermes, installations, trustedOrigins };
    desk = new LaterDesk({
      db,
      log,
      send: (message) => send(server, message),
      mayWork: (chat) => mayWork(server, chat),
    });
    desks.set(db, desk);
  }
  return desk;
}

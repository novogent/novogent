import { readSharedOne } from "@novogent/auth/shared-conversations";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { BindingError } from "../company/bindings";
import {
  controlFields,
  processList,
  reactionResult,
  type CommandKind,
} from "../company/chat-controls";
import { runChat } from "../company/chat-dispatch";
import { chatInput } from "../company/chat-input";
import { refuseTypedFiles } from "../files/refs";
import { protectedProcedure, signedInProcedure } from "../index";
import type { Access } from "../access/access";
import {
  askFirstStateSchema,
  commandResultSchema,
  commandSchema,
  CONVERSATION_COMMANDS,
  leadingCommand,
} from "../schemas/chat";

const ok = z.object({ ok: z.boolean() });

type Caller = Parameters<typeof runChat>[0] & { access: Access };

const mayRun = (access: Access, name: string, kind: CommandKind) =>
  access.owner || CONVERSATION_COMMANDS.has(name.toLowerCase()) || kind === "skill";

const ownerRuns = () => new ORPCError("FORBIDDEN", { message: "Only an owner runs this command." });

/** Commands that cut the last exchange out of the conversation, whoever wrote it. */
const CUTS: ReadonlySet<string> = new Set(["undo", "retry"]);

/** Refuses a cutting command where others write too; each edits their own message there instead. */
async function refuseSharedCut(
  { db }: Caller,
  topic: string | null | undefined,
  name: string,
): Promise<void> {
  if (!topic || !CUTS.has(name.toLowerCase())) return;
  if (((await readSharedOne(db, topic))?.people.length ?? 0) > 1)
    throw new ORPCError("FORBIDDEN", {
      message: "Several people write in this conversation. Edit your own message instead.",
    });
}

async function kindOf(
  context: Caller,
  chat: { botId: string; topic?: string | null | undefined },
  name: string,
  signal?: AbortSignal,
): Promise<CommandKind> {
  const reply = await runChat(
    context,
    chat.botId,
    { kind: "control", action: { op: "commandKind", topic: chat.topic ?? null, name } },
    signal,
  );
  if (reply.kind !== "control" || reply.result.op !== "commandKind")
    throw new BindingError("mismatch");
  return reply.result.kind;
}

/**
 * Refuses a message that starts with a command only an owner runs, because Hermes runs a command
 * it receives as a message too. A name Hermes does not know is a message like any other.
 */
export async function refuseOwnerCommand(
  context: Caller,
  chat: { botId: string; topic?: string | null | undefined },
  text: string,
): Promise<void> {
  const name = leadingCommand(text);
  if (!name) return;
  await refuseSharedCut(context, chat.topic, name);
  if (context.access.owner || CONVERSATION_COMMANDS.has(name)) return;
  if ((await kindOf(context, chat, name)) === "setting") throw ownerRuns();
}

export const chatControlsRouter = {
  /**
   * Reacts to a stored message, or to the Bot's newest reply when no row is given. Null takes the
   * person's reaction off. A reaction is one emoji, and a person has one per message (a new one
   * replaces it). The Bot reads it as written. Returns the row's reactions now, and every other app
   * following the chat gets them as a reaction event.
   */
  react: signedInProcedure
    .input(chatInput.extend(controlFields.react))
    .output(ok.extend(reactionResult.shape))
    .handler(async ({ context, input, signal }) => {
      const { botId, topic, ...fields } = input;
      const reply = await runChat(
        context,
        botId,
        { kind: "control", action: { op: "react", topic: topic ?? null, ...fields } },
        signal,
      );
      if (reply.kind !== "control" || reply.result.op !== "react")
        throw new BindingError("mismatch");
      const { rowId, reactions } = reply.result;
      return { ok: true, rowId, reactions };
    }),

  /** Stops one helper the Bot sent off. The rest of the turn keeps going. */
  stopHelper: protectedProcedure
    .input(chatInput.extend(controlFields.stopHelper))
    .output(ok)
    .handler(async ({ context, input, signal }) => {
      const reply = await runChat(
        context,
        input.botId,
        {
          kind: "control",
          action: { op: "stopHelper", topic: input.topic ?? null, helperId: input.helperId },
        },
        signal,
      );
      if (reply.kind !== "control" || reply.result.op !== "stopHelper")
        throw new BindingError("mismatch");
      return { ok: true };
    }),

  /**
   * Says something to a helper at work, which reads it at its next step. `taken` is false when the
   * helper had ended before, and nothing was said.
   */
  tellHelper: protectedProcedure
    .input(chatInput.extend(controlFields.tellHelper))
    .output(z.object({ taken: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      const { botId, topic, ...fields } = input;
      const reply = await runChat(
        context,
        botId,
        { kind: "control", action: { op: "tellHelper", topic: topic ?? null, ...fields } },
        signal,
      );
      if (reply.kind !== "control" || reply.result.op !== "tellHelper")
        throw new BindingError("mismatch");
      return { taken: reply.result.taken };
    }),

  /** Commands the Bot left running in the background. */
  processes: protectedProcedure
    .input(chatInput)
    .output(processList)
    .handler(async ({ context, input, signal }) => {
      const reply = await runChat(
        context,
        input.botId,
        { kind: "control", action: { op: "processes", topic: input.topic ?? null } },
        signal,
      );
      if (reply.kind !== "control" || reply.result.op !== "processes")
        throw new BindingError("mismatch");
      return reply.result.processes;
    }),

  stopProcess: protectedProcedure
    .input(chatInput.extend(controlFields.stopProcess))
    .output(ok)
    .handler(async ({ context, input, signal }) => {
      const reply = await runChat(
        context,
        input.botId,
        {
          kind: "control",
          action: { op: "stopProcess", topic: input.topic ?? null, processId: input.processId },
        },
        signal,
      );
      if (reply.kind !== "control" || reply.result.op !== "stopProcess")
        throw new BindingError("mismatch");
      if (!reply.result.stopped) {
        throw new ORPCError("NOT_FOUND", { message: "No such background command." });
      }
      return { ok: true };
    }),

  /** Slash commands the caller may run in the chat, besides the chat's own. */
  commands: protectedProcedure
    .input(chatInput)
    .output(z.array(commandSchema))
    .handler(async ({ context, input, signal }) => {
      const reply = await runChat(
        context,
        input.botId,
        { kind: "control", action: { op: "commands", topic: input.topic ?? null } },
        signal,
      );
      if (reply.kind !== "control" || reply.result.op !== "commands")
        throw new BindingError("mismatch");
      return reply.result.commands
        .filter((each) => mayRun(context.access, each.name, each.kind))
        .map(({ kind: _kind, ...command }) => command);
    }),

  /**
   * Runs a Hermes slash command. The client sends, shows or prefills what comes back. `FORBIDDEN`
   * for one that reaches past the conversation, unless an owner asks.
   */
  command: signedInProcedure
    .input(chatInput.extend(controlFields.command))
    .output(commandResultSchema)
    .handler(async ({ context, input, signal }) => {
      const { botId, topic, ...fields } = input;
      if (
        !mayRun(context.access, input.name, "setting") &&
        (await kindOf(context, input, input.name, signal)) !== "skill"
      )
        throw ownerRuns();
      await refuseSharedCut(context, topic, input.name);
      refuseTypedFiles(context.access, input.arg);
      const reply = await runChat(
        context,
        botId,
        { kind: "control", action: { op: "command", topic: topic ?? null, ...fields } },
        signal,
      );
      if (reply.kind !== "control" || reply.result.op !== "command")
        throw new BindingError("mismatch");
      if (reply.result.outcome === "unavailable") {
        throw new ORPCError("BAD_REQUEST", {
          message: "This command is not available in a Bot Chat.",
        });
      }
      return reply.result.outcome;
    }),

  /** Pauses, resumes or clears the goal the Bot works toward, or stops its loop. */
  control: protectedProcedure
    .input(chatInput.extend(controlFields.control))
    .output(ok)
    .handler(async ({ context, input, signal }) => {
      const { botId, topic, ...fields } = input;
      const reply = await runChat(
        context,
        botId,
        { kind: "control", action: { op: "control", topic: topic ?? null, ...fields } },
        signal,
      );
      if (reply.kind !== "control" || reply.result.op !== "control")
        throw new BindingError("mismatch");
      return { ok: true };
    }),

  /** Whether the Bot asks before risky steps in this chat, and whether that is off everywhere. */
  askFirst: protectedProcedure
    .input(chatInput)
    .output(askFirstStateSchema)
    .handler(async ({ context, input, signal }) => {
      const reply = await runChat(
        context,
        input.botId,
        { kind: "control", action: { op: "askFirst", topic: input.topic ?? null } },
        signal,
      );
      if (reply.kind !== "control" || reply.result.op !== "askFirst")
        throw new BindingError("mismatch");
      return reply.result.state;
    }),

  /**
   * Switches "ask first" on or off for this chat only. The Bot's own setting stays as it is. Off
   * lets every later step run unasked, so whoever manages the Bot chooses it.
   */
  setAskFirst: signedInProcedure
    .input(chatInput.extend(controlFields.setAskFirst))
    .output(ok)
    .handler(async ({ context, input, signal }) => {
      if (!input.on && !context.access.may(input.botId, "manage"))
        throw new ORPCError("FORBIDDEN", {
          message: "Only someone who manages the Bot turns asking first off.",
        });
      const reply = await runChat(
        context,
        input.botId,
        {
          kind: "control",
          action: { op: "setAskFirst", topic: input.topic ?? null, on: input.on },
        },
        signal,
      );
      if (reply.kind !== "control" || reply.result.op !== "setAskFirst")
        throw new BindingError("mismatch");
      return { ok: true };
    }),
};

import { CommandRefused, type CommandsCatalog, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { connectionLive, endHelper } from "../live/bot-live";
import {
  askFirstStateSchema,
  commandResultSchema,
  commandSchema,
  controlTargetSchema,
  UNAVAILABLE_COMMANDS,
} from "../schemas/chat";
import { topicIdSchema } from "../schemas/topics";

/** The chat handles these commands itself, including Hermes's alias for background. */
const OWN_COMMANDS = new Set(["goal", "btw", "background", "bg", "stop", "model"]);

/** The public procedures and the host accept the same control parameters. */
export const controlFields = {
  react: {
    rowId: z.number().int().nonnegative().optional(),
    emoji: z.string().min(1).max(16).nullable(),
  },
  stopHelper: { helperId: z.string().min(1).max(256) },
  tellHelper: {
    helperId: z.string().min(1).max(256),
    text: z.string().trim().min(1).max(4000),
  },
  stopProcess: { processId: z.string().min(1).max(256) },
  command: {
    name: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/i),
    arg: z.string().max(10_000).default(""),
  },
  control: { target: controlTargetSchema, action: z.enum(["pause", "resume", "clear"]) },
  setAskFirst: { on: z.boolean() },
};

/**
 * What a slash name is to this Bot's Hermes: a `skill` puts know-how into the conversation, a
 * `setting` is any other registered command, and an `unknown` name is only text.
 */
const commandKindSchema = z.enum(["skill", "setting", "unknown"]);
export type CommandKind = z.infer<typeof commandKindSchema>;

const slashKey = (name: string) => name.toLowerCase().replace(/^\//, "").replaceAll("_", "-");

/** Hermes lists skills in `pairs` alone; what it registers itself also has an entry or a category. */
export function commandKind(catalog: CommandsCatalog, name: string): CommandKind {
  // Without the registry nothing tells a skill from a setting.
  if (!catalog.commands) return "setting";
  const key = slashKey(name);
  const listed = (names: Iterable<string>) => [...names].some((each) => slashKey(each) === key);
  const first = (pairs: readonly [string, string][] | null | undefined) =>
    (pairs ?? []).map(([slashed]) => slashed);
  if (listed(Object.keys(catalog.commands))) return "setting";
  if (listed((catalog.categories ?? []).flatMap((category) => first(category.pairs))))
    return "setting";
  return listed(first(catalog.pairs)) ? "skill" : "unknown";
}

const topic = topicIdSchema.nullable();
export const controlAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("react"), topic, ...controlFields.react }),
  z.strictObject({ op: z.literal("stopHelper"), topic, ...controlFields.stopHelper }),
  z.strictObject({ op: z.literal("tellHelper"), topic, ...controlFields.tellHelper }),
  z.strictObject({ op: z.literal("processes"), topic }),
  z.strictObject({ op: z.literal("stopProcess"), topic, ...controlFields.stopProcess }),
  z.strictObject({ op: z.literal("commands"), topic }),
  z.strictObject({ op: z.literal("commandKind"), topic, name: controlFields.command.name }),
  z.strictObject({ op: z.literal("command"), topic, ...controlFields.command }),
  z.strictObject({ op: z.literal("control"), topic, ...controlFields.control }),
  z.strictObject({ op: z.literal("askFirst"), topic }),
  z.strictObject({ op: z.literal("setAskFirst"), topic, ...controlFields.setAskFirst }),
]);

export const reactionResult = z.strictObject({
  rowId: z.number().int(),
  reactions: z.array(z.strictObject({ emoji: z.string(), author: z.string() })),
});
export const processList = z.array(
  z.strictObject({ id: z.string(), command: z.string().nullable() }),
);
const [send, show, prefill] = commandResultSchema.options;
const commandReply = z.discriminatedUnion("action", [
  send.strict(),
  show.strict(),
  prefill.strict(),
]);

export const controlResult = z.discriminatedUnion("op", [
  reactionResult.extend({ op: z.literal("react") }),
  z.strictObject({ op: z.literal("stopHelper") }),
  z.strictObject({ op: z.literal("tellHelper"), taken: z.boolean() }),
  z.strictObject({ op: z.literal("processes"), processes: processList }),
  z.strictObject({ op: z.literal("stopProcess"), stopped: z.boolean() }),
  z.strictObject({
    op: z.literal("commands"),
    commands: z.array(commandSchema.extend({ kind: commandKindSchema }).strict()),
  }),
  z.strictObject({ op: z.literal("commandKind"), kind: commandKindSchema }),
  z.strictObject({ op: z.literal("command"), outcome: commandReply.or(z.literal("unavailable")) }),
  z.strictObject({ op: z.literal("control") }),
  z.strictObject({ op: z.literal("askFirst"), state: askFirstStateSchema }),
  z.strictObject({ op: z.literal("setAskFirst") }),
]);

/** The verified profile and its open topic share one connection for checks, writes and events. */
export async function executeControl(
  hub: HermesHub,
  profile: string,
  action: z.infer<typeof controlAction>,
): Promise<z.infer<typeof controlResult>> {
  const { op, topic } = action;
  const bot = hub.bot(profile);
  switch (op) {
    case "react": {
      const { rowId, reactions } = await bot.react(
        action.rowId !== undefined ? { rowId: action.rowId } : { newestRole: "assistant" },
        action.emoji,
        topic,
      );
      connectionLive(hub, bot, topic).reacted({ type: "reaction", rowId, reactions });
      return { op, rowId, reactions };
    }
    case "stopHelper":
      await endHelper(hub, bot, action.helperId, topic);
      return { op };
    case "tellHelper":
      return { op, taken: await bot.steerHelper(action.helperId, action.text, topic) };
    case "processes": {
      const processes = await bot.runningProcesses(topic);
      return {
        op,
        processes: processes.map((p) => ({ id: p.session_id, command: p.command ?? null })),
      };
    }
    case "stopProcess": {
      const known = await bot.runningProcesses(topic);
      if (!known.some((p) => p.session_id === action.processId)) return { op, stopped: false };
      await bot.killProcess(action.processId, topic);
      return { op, stopped: true };
    }
    case "commands": {
      const catalog = await bot.commands(topic);
      const seen = new Set<string>();
      const commands: (z.infer<typeof commandSchema> & { kind: CommandKind })[] = [];
      for (const [slashed, description] of catalog.pairs ?? []) {
        const name = slashed.replace(/^\//, "");
        const meta = catalog.commands?.[slashed];
        if (!name || seen.has(name) || OWN_COMMANDS.has(name) || UNAVAILABLE_COMMANDS.has(name))
          continue;
        if (meta?.desktop === "terminal") continue;
        seen.add(name);
        commands.push({
          name,
          description: description.replace(/\s*\(usage:[^)]*\)\s*$/, ""),
          takesArgument: meta?.argument_mode != null || /\(usage:/.test(description),
          kind: commandKind(catalog, name),
        });
      }
      return { op, commands };
    }
    case "commandKind":
      return { op, kind: commandKind(await bot.commands(topic), action.name) };
    case "command": {
      if (UNAVAILABLE_COMMANDS.has(action.name.toLowerCase()))
        return { op, outcome: "unavailable" };
      const result = await bot
        .dispatchCommand(action.name, action.arg.trim(), topic)
        .catch((error: unknown) => {
          if (error instanceof CommandRefused) return null;
          throw error;
        });
      if (!result) return { op, outcome: "unavailable" };
      const notice = result.notice?.trim();
      if (result.type === "send" && result.message) {
        return {
          op,
          outcome: { action: "send", text: result.message, ...(notice ? { notice } : {}) },
        };
      }
      if (result.type === "prefill" && result.message) {
        return { op, outcome: { action: "prefill", text: result.message } };
      }
      return {
        op,
        outcome: {
          action: "show",
          text: (result.output ?? notice ?? result.message ?? "").trim(),
        },
      };
    }
    case "control":
      await bot.control(action.target, action.action, topic);
      return { op };
    case "askFirst": {
      const sessionId = (await bot.open(topic)).sessionId;
      const setting = (key: string) =>
        bot.call("config.get", { key, session_id: sessionId }, z.object({ value: z.unknown() }));
      const [mode, yolo] = await Promise.all([setting("approvals.mode"), setting("yolo")]);
      if (mode.value === "off") return { op, state: "everywhere-off" };
      const off = yolo.value === "1" || yolo.value === true || yolo.value === "on";
      return { op, state: off ? "off" : "on" };
    }
    case "setAskFirst":
      await bot.setAskFirst(action.on, topic);
      await connectionLive(hub, bot, topic).refreshInfo();
      return { op };
  }
}

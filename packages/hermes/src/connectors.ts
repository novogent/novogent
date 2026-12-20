import { z } from "zod";

import type { BotConnection } from "./connection";

// When a Bot asks to connect something mid-chat (its `manage_connections` tool), Hermes opens a
// connection operation on the Bot Chat: a `connection.request` event, then `connection.update`
// frames, each with the full target snapshot. The card answers through `connection.respond`.
// Shapes: `tui_gateway/contracts/connectors_operation.py` at the installed version. For a call about
// a session the client holds, `connectors.operation.status` and `connection.respond` are served.

// Hermes's words for a row, read into Novogent's own: an MCP server is a "connection", a service
// Hermes reaches through its partner is a "partner", and a row that did not connect is "failed".
const KIND = { connector: "partner", mcp: "connection", plugin: "plugin", skill: "skill" } as const;
const ACTION = {
  authorize: "sign-in",
  connect: "connect",
  enable: "turn-on",
  install: "add",
  reconnect: "sign-in-again",
} as const;
const STATE = {
  pending: "waiting",
  initiated: "started",
  connected: "connected",
  skipped: "skipped",
  failed: "failed",
  not_connected: "failed",
  expired: "expired",
} as const;

const targetSchema = z.object({
  name: z.string(),
  kind: z.enum(["connector", "mcp", "plugin", "skill"]).transform((kind) => KIND[kind]),
  action: z
    .enum(["authorize", "connect", "enable", "install", "reconnect"])
    .transform((action) => ACTION[action]),
  state: z
    .enum(["pending", "initiated", "connected", "skipped", "failed", "expired", "not_connected"])
    .transform((state) => STATE[state]),
  resolved: z.boolean().nullish(),
  connect_url: z.string().nullish(),
  required_env: z
    .array(
      z.object({
        name: z.string(),
        required: z.boolean(),
        secret: z.boolean(),
        prompt: z.string().nullish(),
      }),
    )
    .nullish(),
  display: z.string().nullish(),
  description: z.string().nullish(),
});

const operationSchema = z.object({
  op_id: z.string(),
  seq: z.number(),
  deadline_at: z.number(),
  settled: z.boolean().nullish(),
  settled_at: z.number().nullish(),
  targets: z.array(targetSchema),
  display: z.object({ suggested: z.array(z.string()) }).nullish(),
});

const respondSchema = z.object({ status: z.literal("ok"), settled: z.boolean() });

/** One thing a Bot asked to connect, as the card shows it. */
export interface ConnectionTarget {
  name: string;
  /** `connection` is an MCP server; `partner` a service Hermes reaches through its partner. */
  kind: (typeof KIND)[keyof typeof KIND];
  action: (typeof ACTION)[keyof typeof ACTION];
  state: (typeof STATE)[keyof typeof STATE];
  /** Nothing more is needed from the person for this row. */
  resolved: boolean;
  /** The sign-in Hermes minted for the row, when it has one. */
  signInUrl: string | null;
  /** Values the person types to add it; each secret one is masked. */
  fields: { key: string; required: boolean; secret: boolean; prompt: string }[];
  title: string;
  description: string;
}

/** An open connection operation on a Bot Chat. */
export interface ConnectionOperation {
  id: string;
  /** Write counter: a frame whose `seq` is not higher than the one held is older. */
  seq: number;
  /** When Hermes gives up waiting for the person, in epoch milliseconds. */
  deadlineAt: number;
  settled: boolean;
  targets: ConnectionTarget[];
  /** A directory card: connections the Bot suggests, with no rows of its own. */
  suggested: string[];
}

/**
 * Reads a `connection.request` or `connection.update` payload, or a status answer, into the shape
 * the API's `connectionOperationSchema` carries to clients unchanged. Null for anything else.
 */
export function readConnectionOperation(payload: unknown): ConnectionOperation | null {
  const parsed = operationSchema.safeParse(payload);
  if (!parsed.success) return null;
  const operation = parsed.data;
  return {
    id: operation.op_id,
    seq: operation.seq,
    deadlineAt: Math.round(operation.deadline_at * 1000),
    settled: operation.settled ?? operation.settled_at != null,
    targets: operation.targets.map((target) => ({
      name: target.name,
      kind: target.kind,
      action: target.action,
      state: target.state,
      resolved: target.resolved ?? false,
      signInUrl: target.connect_url ?? null,
      fields: (target.required_env ?? []).map((field) => ({
        key: field.name,
        required: field.required,
        secret: field.secret,
        prompt: field.prompt ?? field.name,
      })),
      title: target.display ?? target.name,
      description: target.description ?? "",
    })),
    suggested: operation.display?.suggested ?? [],
  };
}

/** The person's answer to a card: per row approved or skipped, and whether they are done. */
export interface ConnectionAnswer {
  targets: { name: string; approved: boolean; env?: Record<string, string> }[];
  /** "Continue": the Bot goes on with what is connected now. */
  finish: boolean;
}

async function sessionOwner(bot: BotConnection) {
  return { type: "session", session_id: await bot.botChatSessionId() };
}

/** The current snapshot of an operation open on the Bot Chat, or null when Hermes has none. */
export async function connectionStatus(
  bot: BotConnection,
  operationId: string,
): Promise<ConnectionOperation | null> {
  const raw = await bot.call(
    "connectors.operation.status",
    { owner: await sessionOwner(bot), op_id: operationId },
    z.unknown(),
  );
  return readConnectionOperation(raw);
}

/** Answers the card. Values typed for a row go to Hermes in the answer and are never logged. */
export async function respondConnection(
  bot: BotConnection,
  operationId: string,
  answer: ConnectionAnswer,
): Promise<{ settled: boolean }> {
  const result = await bot.call(
    "connection.respond",
    {
      owner: await sessionOwner(bot),
      op_id: operationId,
      result: {
        targets: answer.targets.map((target) => ({
          name: target.name,
          status: target.approved ? "approved" : "skipped",
          ...(target.env && Object.keys(target.env).length ? { env: target.env } : {}),
        })),
        ...(answer.finish ? { settled_by: "continue" } : {}),
      },
    },
    respondSchema,
  );
  return { settled: result.settled };
}

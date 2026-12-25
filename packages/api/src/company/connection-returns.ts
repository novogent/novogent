import { randomBytes, randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { mcp } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import type { z } from "zod";

import { digest } from "../files/attachments";
import type { SignInReturn, SignInState } from "../schemas/connections";
import { executeConnection, type callback, type ConnectionAction } from "./connection-actions";
import type { CompanySource } from "./installations";
import { locateProfile } from "./profile-dispatch";
import { BindingError } from "./bindings";
import { noteConnected } from "../waiting/holds";

type Destination = Awaited<ReturnType<typeof locateProfile>>;
interface Flow {
  owner: string;
  connection: string;
  principal: string;
  target: Destination;
  key: string;
  id: string;
  until: number;
  used: boolean;
}
const pending = new WeakMap<Database, Map<string, Flow>>();
function flows(db: Database) {
  let active = pending.get(db);
  if (!active) {
    active = new Map();
    pending.set(db, active);
  }
  for (const [id, value] of active)
    if (
      value.until <= Date.now() ||
      (value.target.kind === "remote" && value.target.home.signal.aborted)
    )
      active.delete(id);
  return active;
}
const keyOf = (connection: string, state: string) =>
  digest(Buffer.from(JSON.stringify([connection, state])));

async function onTarget(target: Destination, action: ConnectionAction) {
  const bound = await target.verify();
  if (target.kind === "local") {
    const result = await executeConnection(target.hub, bound.profile.name, action);
    await target.verify();
    return result;
  }
  const answer = await target.home.ability(bound, { kind: "connection", action });
  await target.verify();
  if (answer.kind !== "connection" || answer.result.op !== action.op)
    throw new BindingError("mismatch");
  return answer.result;
}

/** The return URL carries no routing authority. Only this process holds the exact original destination. */
export async function beginConnection(
  source: CompanySource,
  botId: string,
  owner: string,
  action:
    | Omit<Extract<ConnectionAction, { op: "add" }>, "owner">
    | Omit<Extract<ConnectionAction, { op: "connect" }>, "owner">,
) {
  const target = await locateProfile(source, botId);
  const principal = randomUUID();
  const reply = await onTarget(target, { ...action, owner: principal });
  if (reply.op !== action.op || (reply.op !== "connect" && reply.op !== "add"))
    throw new BindingError("mismatch");
  const { result } = reply;
  if (!result)
    throw new ORPCError("BAD_REQUEST", {
      message: `Open /bots/${botId}/connections on your own device to sign in.`,
    });
  const connection = action.op === "add" ? action.name : action.connection;
  if (result.state === "connected")
    await noteConnected(source.db, { botId, name: connection, userId: owner });
  if (result.state !== "signing-in") return result;
  const url = new URL(result.url);
  const state = url.searchParams.get("state");
  if (!state || !["https:", "http:"].includes(url.protocol) || url.username || url.password)
    throw new BindingError("mismatch");
  const key = keyOf(connection, state);
  const active = flows(source.db);
  const signInId = randomBytes(18).toString("base64url");
  const collision = [...active.values()].find((flow) => flow.key === key);
  if (collision) {
    collision.used = true;
    await onTarget(target, { op: "cancel", owner: principal, signInId: result.signInId });
    throw new ORPCError("CONFLICT");
  }
  active.set(signInId, {
    owner,
    connection,
    principal,
    target,
    key,
    id: result.signInId,
    until: Date.now() + mcp.SIGN_IN_TTL_MS,
    used: false,
  });
  return { ...result, signInId };
}

export async function finishConnection(
  db: Database,
  owner: string,
  input: z.infer<typeof callback>,
): Promise<SignInReturn> {
  const key = keyOf(input.connection, input.state);
  const flow = [...flows(db).values()].find((v) => v.key === key);
  if (!flow) return "expired";
  if (flow.owner !== owner) return "refused";
  if (flow.used) return "used";
  flow.used = true;
  try {
    const reply = await onTarget(flow.target, {
      op: "finish",
      owner: flow.principal,
      signInId: flow.id,
      ...input,
    });
    if (reply.op !== "finish") throw new BindingError("mismatch");
    return reply.result;
  } catch {
    return "failed";
  }
}

export async function connectionStatus(
  db: Database,
  owner: string,
  botId: string,
  id: string,
): Promise<SignInState> {
  const active = flows(db);
  const flow = active.get(id);
  if (!flow || flow.owner !== owner || flow.target.bot.botId !== botId)
    return { state: "failed", reason: "expired" };
  const reply = await onTarget(flow.target, {
    op: "status",
    owner: flow.principal,
    signInId: flow.id,
  });
  if (reply.op !== "status") throw new BindingError("mismatch");
  if (reply.result.state !== "waiting") active.delete(id);
  if (reply.result.state === "connected")
    await noteConnected(db, { botId, name: flow.connection, userId: owner });
  return reply.result;
}

export async function cancelConnection(db: Database, owner: string, botId: string, id: string) {
  const active = flows(db);
  const flow = active.get(id);
  if (!flow || flow.owner !== owner || flow.target.bot.botId !== botId) return { cancelled: false };
  active.delete(id);
  const reply = await onTarget(flow.target, {
    op: "cancel",
    owner: flow.principal,
    signInId: flow.id,
  });
  if (reply.op !== "cancel") throw new BindingError("mismatch");
  return { cancelled: reply.cancelled };
}

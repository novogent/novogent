import { createHash } from "node:crypto";

import type { Database } from "@novogent/db";
import { channelOwner } from "@novogent/db/schema/routines";
import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";

import type { Channel } from "../schemas/messaging";
import { NotKeptApart } from "./apart";
import { activeBinding } from "./bindings";

// Only identifiers declared by the corresponding Hermes platform. A token, a bridge URL,
// an allowlist and a delivery destination cannot establish the receiving account.
const accountKeys = new Map([
  ["signal", "SIGNAL_ACCOUNT"],
  ["email", "EMAIL_ADDRESS"],
  ["matrix", "MATRIX_USER_ID"],
  ["sms", "TWILIO_ACCOUNT_SID"],
  ["teams", "TEAMS_CLIENT_ID"],
  ["whatsapp_cloud", "WHATSAPP_CLOUD_PHONE_NUMBER_ID"],
  ["dingtalk", "DINGTALK_CLIENT_ID"],
  ["qqbot", "QQ_APP_ID"],
  ["wecom", "WECOM_BOT_ID"],
  ["weixin", "WEIXIN_ACCOUNT_ID"],
  ["feishu", "FEISHU_APP_ID"],
  ["yuanbao", "YUANBAO_APP_ID"],
]);

function digest(platform: string, account: string) {
  return createHash("sha256")
    .update("novogent:channel-owner\0")
    .update(platform)
    .update("\0")
    .update(account)
    .digest("hex");
}

/** Telegram rotates the secret after the colon without changing the numeric bot ID. */
export function telegramIdentity(token: string) {
  const id = /^(\d+):/.exec(token)?.[1];
  if (!id) throw new ORPCError("BAD_REQUEST");
  return digest("telegram", BigInt(id).toString());
}

function phone(value: string) {
  const digits = value.replace(/[ ()-]/g, "").replace(/^\+/, "");
  return /^\d+$/.test(digits) ? digits : null;
}

export function whatsappIdentity(account: { phone: string | null } | null) {
  const id = account?.phone && phone(account.phone);
  return id ? digest("whatsapp", id) : undefined;
}

/** Missing means unchanged. An explicit clear removes the account even if its switch stays on. */
export function platformIdentity(input: {
  platform: string;
  values: Record<string, string>;
  clear: readonly string[];
}) {
  const key = accountKeys.get(input.platform);
  if (!key) return undefined;
  const raw = input.values[key]?.trim();
  if (!raw) return input.clear.includes(key) ? null : undefined;
  const id =
    input.platform === "signal"
      ? phone(raw)
      : input.platform === "email"
        ? raw.replace(/@[^@]+$/, (domain) => domain.toLowerCase())
        : input.platform === "teams" || input.platform === "sms"
          ? raw.toLowerCase()
          : raw;
  return id ? digest(input.platform, id) : undefined;
}

type Row = typeof channelOwner.$inferSelect;
type Target = Pick<Row, "botId" | "platform">;
const sameChannel = ({ botId, platform }: Target) =>
  and(eq(channelOwner.botId, botId), eq(channelOwner.platform, platform));
const unchanged = (row: Row) =>
  and(
    sameChannel(row),
    eq(channelOwner.digest, row.digest),
    eq(channelOwner.updatedAt, row.updatedAt),
  );

const writing = Symbol("writing");
const active = new WeakMap<Database, Map<string, symbol>>();
function operations(db: Database) {
  const slots = active.get(db) ?? new Map<string, symbol>();
  active.set(db, slots);
  return slots;
}

/** An enabled link can predate enrollment. Never reclaim it from an overview that was
 * still in flight when somebody changed the account or turned the channel off. */
export async function observeWhatsApp<T extends { channels: { whatsapp: Channel } }>(
  db: Database,
  botId: string,
  read: () => Promise<T>,
): Promise<T> {
  const slots = operations(db);
  const slot = `${botId}/whatsapp`;
  if (slots.has(slot)) return read();
  const reading = Symbol();
  slots.set(slot, reading);
  try {
    const overview = await read();
    const link = overview.channels.whatsapp;
    const identity = whatsappIdentity(link.account);
    if (identity && !link.shared && link.state !== "off" && slots.get(slot) === reading) {
      const [owner] = await db.select().from(channelOwner).where(eq(channelOwner.digest, identity));
      if (!owner && slots.get(slot) === reading) {
        await db
          .insert(channelOwner)
          .values({ botId, platform: "whatsapp", digest: identity })
          .onConflictDoNothing();
      }
    }
    return overview;
  } finally {
    if (slots.get(slot) === reading) slots.delete(slot);
  }
}

/**
 * Reserve before dispatch. A rejected edit releases only its new reservation. A confirmed switch
 * or disconnect releases only the rows seen before the call. A lost acknowledgement keeps both.
 * `write` throws NotKeptApart only before it connects anything, which is a rejected edit as well.
 */
export async function changeChannel<T>(
  db: Database,
  target: Target,
  identity: string | null | undefined,
  write: () => Promise<T>,
  outcome: (reply: T) => "applied" | "refused" | "uncertain",
  conflict?: () => Promise<T>,
): Promise<T> {
  const slot = `${target.botId}/${target.platform}`;
  const busy = operations(db);
  if (busy.get(slot) === writing) throw new ORPCError("CONFLICT");
  busy.set(slot, writing);
  try {
    if (identity === undefined) return await write();
    await activeBinding(db, target.botId);
    const before = await db.select().from(channelOwner).where(sameChannel(target));
    let created: Row | undefined;
    if (identity !== null) {
      const current = before.find((row) => row.digest === identity);
      if (current) {
        const updatedAt = new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1));
        const [renewed] = await db
          .update(channelOwner)
          .set({ updatedAt })
          .where(unchanged(current))
          .returning();
        if (!renewed) throw new ORPCError("CONFLICT");
      } else {
        [created] = await db
          .insert(channelOwner)
          .values({
            botId: target.botId,
            platform: target.platform,
            digest: identity,
          })
          .onConflictDoNothing()
          .returning();
        if (!created) {
          if (conflict) return await conflict();
          throw new ORPCError("CONFLICT");
        }
      }
    }
    const reply = await write().catch(async (error: unknown) => {
      if (error instanceof NotKeptApart && created)
        await db.delete(channelOwner).where(unchanged(created));
      throw error;
    });
    const result = outcome(reply);
    if (result === "refused" && created) {
      await db.delete(channelOwner).where(unchanged(created));
    } else if (result === "applied") {
      for (const row of before) {
        if (row.digest !== identity) await db.delete(channelOwner).where(unchanged(row));
      }
    }
    return reply;
  } finally {
    busy.delete(slot);
  }
}

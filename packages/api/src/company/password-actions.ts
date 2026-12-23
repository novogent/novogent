import { keys, mcp, vault, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import {
  botKeySchema,
  keyNameSchema,
  newKeyNameSchema,
  newPasswordSchema,
  passwordFailureSchema,
  passwordItemSchema,
  passwordSourceSchema,
  passwordsOverviewSchema,
  type NewPassword,
  type PasswordItem,
  type PasswordsOverview,
} from "../schemas/passwords";
import { ownKey, secret } from "../schemas/secret";

export const sourceName = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
export const masterPassword = secret(z.string().min(1).max(1024));
export const keyValue = ownKey(secret(z.string().trim().min(1).max(8192)));

const [login, card, address] = newPasswordSchema.options;
const item = z.discriminatedUnion("kind", [login.strict(), card.strict(), address.strict()]);

/** Each invocation acts on one verified profile. Only the company server chooses recipients. */
export const passwordAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("overview") }),
  z.strictObject({ op: z.literal("summary") }),
  z.strictObject({ op: z.literal("add"), item }),
  z.strictObject({ op: z.literal("remove"), id: passwordItemSchema.shape.id }),
  z.strictObject({ op: z.literal("setSource"), source: sourceName, enabled: z.boolean() }),
  z.strictObject({ op: z.literal("unlock"), source: sourceName, password: masterPassword }),
  z.strictObject({ op: z.literal("lock"), source: sourceName }),
  z.strictObject({ op: z.literal("keys") }),
  z.strictObject({ op: z.literal("addKey"), name: newKeyNameSchema, value: keyValue }),
  z.strictObject({ op: z.literal("replaceKey"), name: keyNameSchema, value: keyValue }),
  z.strictObject({ op: z.literal("removeKey"), name: keyNameSchema }),
]);
export type PasswordAction = z.infer<typeof passwordAction>;

const [available, unavailable] = passwordsOverviewSchema.options;
const metadata = z.discriminatedUnion("available", [
  available.strict().extend({
    items: z.array(passwordItemSchema.strict()),
    sources: z.array(passwordSourceSchema.strict()),
  }),
  unavailable.strict(),
]);
const saved = z.object({ available: z.literal(true), saved: z.number().int() });
export const summaryOutput = z.discriminatedUnion("available", [saved, unavailable]);
const passwordSummary = z.discriminatedUnion("available", [saved.strict(), unavailable.strict()]);
export const okOutput = z.object({ ok: z.literal(true) });
const failedOutput = z.object({ ok: z.literal(false), reason: passwordFailureSchema });
export const changeOutput = z.discriminatedUnion("ok", [okOutput, failedOutput]);
const passwordChange = z.discriminatedUnion("ok", [okOutput.strict(), failedOutput.strict()]);

export const passwordResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("overview"), overview: metadata }),
  z.strictObject({ op: z.literal("summary"), summary: passwordSummary }),
  z.strictObject({ op: z.literal("add"), result: passwordChange }),
  z.strictObject({ op: z.literal("remove"), result: passwordChange }),
  z.strictObject({ op: z.literal("setSource"), result: passwordChange }),
  z.strictObject({ op: z.literal("unlock"), result: passwordChange }),
  z.strictObject({ op: z.literal("lock"), result: passwordChange }),
  z.strictObject({ op: z.literal("keys"), keys: z.array(botKeySchema.strict()) }),
  z.strictObject({ op: z.literal("addKey"), status: z.enum(["added", "refused", "taken"]) }),
  z.strictObject({ op: z.literal("replaceKey") }),
  z.strictObject({ op: z.literal("removeKey"), removed: z.boolean() }),
]);
export type PasswordResult = z.infer<typeof passwordResult>;

const KIND = { login: "login", payment: "card", address: "address" } as const;

const toItem = (item: vault.VaultItem): PasswordItem => ({
  id: item.id,
  kind: KIND[item.kind],
  label: item.label,
  site: item.origin,
  identifier: item.identifier,
  hasCode: item.hasCode,
  createdAt: item.createdAt,
  source: item.source === "local" ? "own" : item.source,
});

/** Hermes requires a scheme when a person types a bare site name. */
function siteOrigin(site: string | undefined): string | undefined {
  const value = site?.trim();
  if (!value) return undefined;
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
}

function toVault(item: NewPassword): { label: string; origin?: string; secret: vault.VaultSecret } {
  const origin = siteOrigin(item.site);
  const at = origin ? { origin } : {};
  switch (item.kind) {
    case "login":
      return {
        label: item.label,
        ...at,
        secret: {
          kind: "login",
          identifierType: item.identifierType,
          identifier: item.identifier,
          password: item.password,
          ...(item.codeKey ? { otpSecret: item.codeKey } : {}),
        },
      };
    case "card":
      return {
        label: item.label,
        ...at,
        secret: {
          kind: "payment",
          cardNumber: item.number,
          expMonth: item.expMonth,
          expYear: item.expYear,
          cvc: item.cvc,
          ...(item.name ? { cardholderName: item.name } : {}),
          ...(item.postalCode ? { postalCode: item.postalCode } : {}),
        },
      };
    case "address":
      return {
        label: item.label,
        ...at,
        secret: {
          kind: "address",
          line1: item.line1,
          ...(item.line2 ? { line2: item.line2 } : {}),
          city: item.city,
          ...(item.region ? { state: item.region } : {}),
          postalCode: item.postalCode,
          country: item.country,
        },
      };
  }
}

async function overview(hub: HermesHub, profile: string): Promise<PasswordsOverview> {
  const bot = hub.bot(profile);
  try {
    const [items, sources] = await Promise.all([vault.listVault(bot), vault.vaultSources(bot)]);
    return { available: true, items: items.map(toItem), sources };
  } catch (error) {
    if (error instanceof vault.VaultError && error.reason === "unavailable") {
      return { available: false };
    }
    throw error;
  }
}

/** A connection reads its key when it connects. Only reconnect the connection that uses it. */
async function reconnect(hub: HermesHub, profile: string, key: keys.BotKey): Promise<void> {
  if (key.connection)
    await mcp
      .reconnectServer(hub.api, hub.bot(profile), profile, key.connection)
      .catch(() => undefined);
}

export async function executePassword(
  hub: HermesHub,
  profile: string,
  action: PasswordAction,
): Promise<PasswordResult> {
  const { op } = action;
  try {
    switch (op) {
      case "overview":
        return { op, overview: await overview(hub, profile) };
      case "summary": {
        const result = await overview(hub, profile);
        return {
          op,
          summary: result.available ? { available: true, saved: result.items.length } : result,
        };
      }
      case "keys":
        return { op, keys: await keys.botKeys(hub.api, profile) };
      case "addKey":
        await keys.addBotKey(hub.api, profile, action.name, action.value);
        return { op, status: "added" };
      case "replaceKey": {
        const key = await keys.replaceBotKey(hub.api, profile, action.name, action.value);
        await reconnect(hub, profile, key);
        return { op };
      }
      case "removeKey": {
        const key = await keys.removeBotKey(hub.api, profile, action.name);
        await reconnect(hub, profile, key);
        return { op, removed: key.removed };
      }
      case "add":
        await vault.addVaultItem(hub.bot(profile), toVault(action.item));
        break;
      case "remove":
        if (!(await vault.removeVaultItem(hub.bot(profile), action.id)))
          return { op, result: { ok: false, reason: "not_found" } };
        break;
      case "setSource":
        await vault.setVaultSource(hub.bot(profile), action.source, action.enabled);
        break;
      case "unlock":
        await vault.unlockVaultSource(hub.bot(profile), action.source, action.password);
        break;
      case "lock":
        await vault.lockVaultSource(hub.bot(profile), action.source);
        break;
    }
    return { op, result: { ok: true } };
  } catch (error) {
    if (op === "addKey") {
      if (error instanceof keys.KeyNameRefused) return { op, status: "refused" };
      if (error instanceof keys.KeyNameTaken) return { op, status: "taken" };
    }
    if (error instanceof keys.KeyNotHeld) throw new ORPCError("NOT_FOUND");
    if (
      error instanceof vault.VaultError &&
      (op === "add" || op === "remove" || op === "setSource" || op === "unlock" || op === "lock")
    )
      return { op, result: { ok: false, reason: error.reason } };
    // A provider exception may contain credentials. Never forward the exception or its cause.
    throw new ORPCError("SERVICE_UNAVAILABLE");
  }
}

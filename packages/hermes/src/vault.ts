import { z } from "zod";

import type { BotConnection } from "./connection";

// Each Bot has its own encrypted vault (`<profile home>/vault/`). Hermes fills its items into pages
// for the Bot's browser; the Bot itself sees handles and a login's identifier, never a secret. The
// `vault.*` gateway methods are answered by an older handler at the installed version
// (`tui_gateway/methods_vault.py`), so a refusal (-32601) means "not on this Hermes".

const itemSchema = z.object({
  id: z.string(),
  kind: z.string(),
  label: z.string(),
  origin: z.string().nullish(),
  created_at: z.string().nullish(),
  identifier: z.string().nullish(),
  identifier_type: z.string().nullish(),
  has_otp: z.boolean().nullish(),
  backend: z.string(),
});
const listSchema = z.object({ items: z.array(itemSchema) });
const sourcesSchema = z.object({
  sources: z.array(
    z.object({
      name: z.string(),
      display_name: z.string(),
      enabled: z.boolean(),
      needs_unlock: z.boolean(),
      unlocked: z.boolean(),
      installed: z.boolean(),
    }),
  ),
});
const addSchema = z.object({ id: z.string() });
const removeSchema = z.object({ removed: z.boolean() });

/** A saved item as Hermes lists it: metadata only, never a secret. */
export interface VaultItem {
  id: string;
  kind: "login" | "payment" | "address";
  label: string;
  origin: string | null;
  createdAt: string | null;
  identifier: string | null;
  identifierType: "email" | "phone" | "username" | null;
  hasCode: boolean;
  /** `local` is the Bot's own vault; any other name is an unlocked password manager. */
  source: string;
}

/** A place logins come from: the Bot's own vault or a password manager on the server. */
export interface VaultSource {
  name: string;
  displayName: string;
  enabled: boolean;
  needsUnlock: boolean;
  unlocked: boolean;
  installed: boolean;
}

/** What the person types for one item; it goes straight to Hermes's encrypted store. */
export type VaultSecret =
  | {
      kind: "login";
      identifierType: "email" | "phone" | "username";
      identifier: string;
      password: string;
      /** An authenticator key (base32 or an `otpauth://` link) so Hermes can make sign-in codes. */
      otpSecret?: string;
    }
  | {
      kind: "payment";
      cardNumber: string;
      expMonth: string;
      expYear: string;
      cvc: string;
      cardholderName?: string;
      postalCode?: string;
    }
  | {
      kind: "address";
      line1: string;
      line2?: string;
      city: string;
      state?: string;
      postalCode: string;
      country: string;
    };

/** Why the vault refused; Hermes's text (already scrubbed of secrets by Hermes) stays on the server. */
export type VaultFailure =
  | "unavailable"
  | "origin"
  | "code_key"
  | "incomplete"
  | "unlock"
  | "not_found"
  | "failed";

export class VaultError extends Error {
  override name = "VaultError";
  constructor(readonly reason: VaultFailure) {
    super(`Vault refused: ${reason}`);
  }
}

const kindSchema = z.enum(["login", "payment", "address"]);
const identifierSchema = z.enum(["email", "phone", "username"]);
const codeOf = z.object({ code: z.number() });

/** The JSON-RPC error code a gateway refusal carries, if any. */
export function gatewayErrorCode(error: unknown): number | null {
  const parsed = codeOf.safeParse(error);
  return parsed.success ? parsed.data.code : null;
}

function vaultFailure(error: unknown): VaultError {
  if (gatewayErrorCode(error) === -32601) return new VaultError("unavailable");
  const message = error instanceof Error ? error.message : "";
  if (/origin/i.test(message)) return new VaultError("origin");
  if (/authenticator|otp|base32/i.test(message)) return new VaultError("code_key");
  if (/require|missing|is required/i.test(message)) return new VaultError("incomplete");
  if (/unlock|master password|locked/i.test(message)) return new VaultError("unlock");
  return new VaultError("failed");
}

async function vaultCall<T>(
  bot: BotConnection,
  method: string,
  params: Record<string, unknown>,
  schema: z.ZodType<T>,
): Promise<T> {
  try {
    return await bot.call(method, { ...params, profile: bot.profile }, schema);
  } catch (error) {
    if (error instanceof z.ZodError) throw error;
    throw vaultFailure(error);
  }
}

export async function listVault(bot: BotConnection): Promise<VaultItem[]> {
  const { items } = await vaultCall(bot, "vault.list", {}, listSchema);
  // A kind a later Hermes adds is left out rather than shown as something it is not.
  return items.flatMap((item): VaultItem[] => {
    const kind = kindSchema.safeParse(item.kind);
    if (!kind.success) return [];
    const identifierType = identifierSchema.safeParse(item.identifier_type);
    return [
      {
        id: item.id,
        kind: kind.data,
        label: item.label,
        origin: item.origin ?? null,
        createdAt: item.created_at ?? null,
        identifier: item.identifier ?? null,
        identifierType: identifierType.success ? identifierType.data : null,
        hasCode: item.has_otp ?? false,
        source: item.backend,
      },
    ];
  });
}

export async function vaultSources(bot: BotConnection): Promise<VaultSource[]> {
  const { sources } = await vaultCall(bot, "vault.sources", {}, sourcesSchema);
  return sources.map((source) => ({
    name: source.name,
    displayName: source.display_name,
    enabled: source.enabled,
    needsUnlock: source.needs_unlock,
    unlocked: source.unlocked,
    installed: source.installed,
  }));
}

/** Saves an item in the Bot's own vault. The secret is never logged or returned. */
export async function addVaultItem(
  bot: BotConnection,
  item: { label: string; origin?: string; secret: VaultSecret },
): Promise<string> {
  const { id } = await vaultCall(
    bot,
    "vault.add",
    {
      kind: item.secret.kind,
      label: item.label,
      ...(item.origin ? { origin: item.origin } : {}),
      secret: hermesSecret(item.secret),
    },
    addSchema,
  );
  return id;
}

export async function removeVaultItem(bot: BotConnection, id: string): Promise<boolean> {
  const { removed } = await vaultCall(bot, "vault.remove", { id }, removeSchema);
  return removed;
}

/** Turns a password manager on or off for this Bot; off also locks it. */
export async function setVaultSource(
  bot: BotConnection,
  name: string,
  enabled: boolean,
): Promise<void> {
  await vaultCall(bot, "vault.source.set", { name, enabled }, z.unknown());
}

/** Unlocks a password manager until the server restarts; the master password is never stored. */
export async function unlockVaultSource(
  bot: BotConnection,
  name: string,
  password: string,
): Promise<void> {
  await vaultCall(bot, "vault.unlock", { name, password }, z.unknown());
}

export async function lockVaultSource(bot: BotConnection, name: string): Promise<void> {
  await vaultCall(bot, "vault.lock", { name }, z.unknown());
}

/** Hermes's field names are the ones checkout and sign-in pages are filled from. */
function hermesSecret(secret: VaultSecret): Record<string, string> {
  switch (secret.kind) {
    case "login":
      return {
        identifier_type: secret.identifierType,
        identifier: secret.identifier,
        password: secret.password,
        ...(secret.otpSecret ? { otp_secret: secret.otpSecret } : {}),
      };
    case "payment":
      return {
        card_number: secret.cardNumber,
        exp_month: secret.expMonth,
        exp_year: secret.expYear,
        cvc: secret.cvc,
        ...(secret.cardholderName ? { cardholder_name: secret.cardholderName } : {}),
        ...(secret.postalCode ? { billing_postal_code: secret.postalCode } : {}),
      };
    case "address":
      return {
        address_line1: secret.line1,
        ...(secret.line2 ? { address_line2: secret.line2 } : {}),
        city: secret.city,
        ...(secret.state ? { state: secret.state } : {}),
        postal_code: secret.postalCode,
        country: secret.country,
      };
  }
}

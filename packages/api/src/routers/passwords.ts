import { keys, mcp, vault, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { companyBot, discoverBots, profileName } from "../company/identity";
import { personProcedure, protectedProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import { secret } from "../schemas/secret";
import {
  addPasswordInputSchema,
  addPasswordResultSchema,
  botKeySchema,
  keyNameSchema,
  newKeyNameSchema,
  passwordFailureSchema,
  passwordsOverviewSchema,
  type NewPassword,
  type PasswordFailure,
  type PasswordItem,
} from "../schemas/passwords";

// Each Bot has its own vault, so its passwords are its own: every signed-in person may manage them
// for any Bot. "Also for" saves a separate copy in each other Bot's vault; Hermes has no sharing.

const botInput = z.object({ botId: botIdSchema });
const sourceInput = botInput.extend({ source: z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/) });
const failedOutput = z.object({ ok: z.literal(false), reason: passwordFailureSchema });
const okOutput = z.object({ ok: z.literal(true) });
const changeOutput = z.discriminatedUnion("ok", [okOutput, failedOutput]);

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

/** A site typed as `github.com` is meant as `https://github.com`; Hermes needs the scheme. */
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

/** Runs a vault change and answers its refusal as a reason the interface can say. */
async function change(run: () => Promise<unknown>): Promise<z.infer<typeof changeOutput>> {
  try {
    await run();
    return { ok: true };
  } catch (error) {
    if (error instanceof vault.VaultError) return { ok: false, reason: error.reason };
    throw error;
  }
}

const reasonOf = (error: unknown): PasswordFailure => {
  if (error instanceof vault.VaultError) return error.reason;
  throw error;
};

async function overview(hub: HermesHub, botId: string) {
  const bot = companyBot(hub, botId);
  try {
    const [items, sources] = await Promise.all([vault.listVault(bot), vault.vaultSources(bot)]);
    return { available: true as const, items: items.map(toItem), sources };
  } catch (error) {
    if (error instanceof vault.VaultError && error.reason === "unavailable") {
      return { available: false as const };
    }
    throw error;
  }
}

export const passwordsRouter = {
  /** The Bot's saved logins, cards and addresses, and the password managers it can read. */
  overview: protectedProcedure
    .input(botInput)
    .output(passwordsOverviewSchema)
    .handler(async ({ context, input }) =>
      overview(await context.hermes(input.botId), input.botId),
    ),

  /** What the Bot page tile says. */
  summary: protectedProcedure
    .input(botInput)
    .output(
      z.discriminatedUnion("available", [
        z.object({ available: z.literal(true), saved: z.number().int() }),
        z.object({ available: z.literal(false) }),
      ]),
    )
    .handler(async ({ context, input }) => {
      const result = await overview(await context.hermes(input.botId), input.botId);
      if (!result.available) return result;
      return { available: true as const, saved: result.items.length };
    }),

  /**
   * Saves what the person typed in this Bot's vault and in each Bot of `alsoFor`. The values go
   * straight to Hermes's encrypted store; nothing of them is returned or logged.
   */
  add: protectedProcedure
    .input(addPasswordInputSchema)
    .output(addPasswordResultSchema)
    .handler(async ({ context, input }) => {
      const item = toVault(input.item);
      // A stale recipient must be refused before the first copy of a secret is written.
      const targets = await Promise.all(
        [...new Set([input.botId, ...input.alsoFor])].map(async (botId) => {
          const hub = await context.hermes(botId);
          return { botId, bot: companyBot(hub, botId) };
        }),
      );
      const results = await Promise.all(
        targets.map(async ({ botId, bot }) => {
          try {
            await vault.addVaultItem(bot, item);
            return { botId, reason: null };
          } catch (error) {
            return { botId, reason: reasonOf(error) };
          }
        }),
      );
      return {
        saved: results.filter((result) => result.reason === null).map((result) => result.botId),
        failed: results.flatMap((result) =>
          result.reason === null ? [] : [{ botId: result.botId, reason: result.reason }],
        ),
      };
    }),

  /** Removes an item from this Bot's own vault; other Bots' copies stay. */
  remove: personProcedure
    .input(botInput.extend({ id: z.string().min(1).max(200) }))
    .output(changeOutput)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      return change(async () => {
        const removed = await vault.removeVaultItem(companyBot(hub, input.botId), input.id);
        if (!removed) throw new vault.VaultError("not_found");
      });
    }),

  /** Lets the Bot read logins from a password manager on the server, or stops it (and locks it). */
  setSource: protectedProcedure
    .input(sourceInput.extend({ enabled: z.boolean() }))
    .output(changeOutput)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      return change(() =>
        vault.setVaultSource(companyBot(hub, input.botId), input.source, input.enabled),
      );
    }),

  /** Unlocks a password manager until the server restarts; the master password is never kept. */
  unlock: protectedProcedure
    .input(sourceInput.extend({ password: secret(z.string().min(1).max(1024)) }))
    .output(changeOutput)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      return change(() =>
        vault.unlockVaultSource(companyBot(hub, input.botId), input.source, input.password),
      );
    }),

  lock: protectedProcedure
    .input(sourceInput)
    .output(changeOutput)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      return change(() => vault.lockVaultSource(companyBot(hub, input.botId), input.source));
    }),

  /**
   * The keys connections and services gave the Bot, from Hermes's credential store, never with a
   * value.
   */
  keys: protectedProcedure
    .input(botInput)
    .output(z.array(botKeySchema))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      return keys.botKeys(hub.api, profileName(hub, input.botId));
    }),

  /**
   * Stores a new key under a name the person chose, for this Bot or for every Bot, and lets their
   * commands read it. The value is a secret, so a person types it and it never passes through a
   * Bot. `failed` names the Bots the key did not reach.
   */
  addKey: protectedProcedure
    .input(
      botInput.extend({
        name: newKeyNameSchema,
        value: secret(z.string().trim().min(1).max(8192)),
        everyBot: z.boolean().default(false),
      }),
    )
    .output(z.object({ ok: z.literal(true), failed: z.array(botIdSchema) }))
    .errors({ KEY_NAME_REFUSED: { status: 400 }, KEY_NAME_TAKEN: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const hub = await context.hermes(input.botId);
      const add = (botId: string) =>
        keys.addBotKey(hub.api, profileName(hub, botId), input.name, input.value);
      try {
        await add(input.botId);
      } catch (error) {
        if (error instanceof keys.KeyNameRefused) throw errors.KEY_NAME_REFUSED();
        if (error instanceof keys.KeyNameTaken) throw errors.KEY_NAME_TAKEN();
        throw error;
      }
      const failed: string[] = [];
      if (input.everyBot)
        for (const { botId } of await discoverBots(hub))
          if (botId !== input.botId) await add(botId).catch(() => failed.push(botId));
      return { ok: true as const, failed };
    }),

  /**
   * Replaces the value of a key the Bot already holds; the value goes to Hermes's credential store
   * and is never returned or logged. Only a listed key can be written, so this sets no other setting.
   */
  replaceKey: protectedProcedure
    .input(
      botInput.extend({ name: keyNameSchema, value: secret(z.string().trim().min(1).max(8192)) }),
    )
    .output(okOutput)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const profile = profileName(hub, input.botId);
      const key = await keyChange(() =>
        keys.replaceBotKey(hub.api, profile, input.name, input.value),
      );
      await reconnect(hub, profile, key);
      return { ok: true as const };
    }),

  /** Removes a key the Bot holds; what used it stops working until a new key is added. */
  removeKey: personProcedure
    .input(botInput.extend({ name: keyNameSchema }))
    .output(z.object({ removed: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const profile = profileName(hub, input.botId);
      const key = await keyChange(() => keys.removeBotKey(hub.api, profile, input.name));
      await reconnect(hub, profile, key);
      return { removed: key.removed };
    }),
};

/** A key the Bot does not hold is not found, whatever setting its name would reach. */
async function keyChange<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof keys.KeyNotHeld) throw new ORPCError("NOT_FOUND");
    throw error;
  }
}

/** A connection reads its key only when it connects, so the one the key opens connects again. */
async function reconnect(hub: HermesHub, profile: string, key: keys.BotKey): Promise<void> {
  if (key.connection)
    await mcp
      .reconnectServer(hub.api, hub.bot(profile), profile, key.connection)
      .catch(() => undefined);
}

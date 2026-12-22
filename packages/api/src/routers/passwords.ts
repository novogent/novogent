import { z } from "zod";

import { runPasswordAction } from "../company/ability-dispatch";
import { BindingError } from "../company/bindings";
import { companyDirectory } from "../company/installations";
import {
  changeOutput,
  keyValue,
  masterPassword,
  okOutput,
  sourceName,
  summaryOutput,
} from "../company/password-actions";
import { locateProfile } from "../company/profile-dispatch";
import { personProcedure, protectedProcedure, superadminProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import {
  addPasswordInputSchema,
  addPasswordResultSchema,
  botKeySchema,
  keyNameSchema,
  newKeyNameSchema,
  passwordsOverviewSchema,
  passwordItemSchema,
  type PasswordFailure,
} from "../schemas/passwords";

// Each Bot has its own vault, so its passwords are its own, and whoever manages the Bot manages them.
// "Also for" saves a separate copy in each other Bot's vault; Hermes has no sharing. A password
// manager on the server is the installation's, so an owner opens it to a Bot.

const botInput = z.object({ botId: botIdSchema });
const sourceInput = botInput.extend({ source: sourceName });

export const passwordsRouter = {
  /** The Bot's saved logins, cards and addresses, and the password managers it can read. */
  overview: protectedProcedure
    .input(botInput)
    .output(passwordsOverviewSchema)
    .handler(async ({ context, input, signal }) => {
      const reply = await runPasswordAction(context, input.botId, { op: "overview" }, signal);
      if (reply.op !== "overview") throw new BindingError("mismatch");
      return reply.overview;
    }),

  /** What the Bot page tile says. */
  summary: protectedProcedure
    .input(botInput)
    .output(summaryOutput)
    .handler(async ({ context, input, signal }) => {
      const reply = await runPasswordAction(context, input.botId, { op: "summary" }, signal);
      if (reply.op !== "summary") throw new BindingError("mismatch");
      return reply.summary;
    }),

  /**
   * Saves what the person typed in this Bot's vault and in each Bot of `alsoFor`. The values go
   * straight to Hermes's encrypted store; nothing of them is returned or logged.
   */
  add: protectedProcedure
    .input(addPasswordInputSchema)
    .output(addPasswordResultSchema)
    .handler(async ({ context, input, signal }) => {
      // A stale recipient must be refused before the first copy of a secret is written.
      const ids = [...new Set([input.botId, ...input.alsoFor])];
      for (const id of ids) context.access.require(id, "manage");
      await Promise.all(ids.map((id) => locateProfile(context, id)));
      signal?.throwIfAborted();
      const results = await Promise.all(
        ids.map(async (botId): Promise<{ botId: string; reason: PasswordFailure | null }> => {
          try {
            const reply = await runPasswordAction(
              context,
              botId,
              { op: "add", item: input.item },
              signal,
            );
            if (reply.op !== "add") throw new BindingError("mismatch");
            return { botId, reason: reply.result.ok ? null : reply.result.reason };
          } catch (error) {
            // A home can go offline after the other recipients have already saved their copies.
            signal?.throwIfAborted();
            return { botId, reason: error instanceof BindingError ? "unavailable" : "failed" };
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
    .input(botInput.extend({ id: passwordItemSchema.shape.id }))
    .output(changeOutput)
    .handler(async ({ context, input, signal }) => {
      const reply = await runPasswordAction(
        context,
        input.botId,
        { op: "remove", id: input.id },
        signal,
      );
      if (reply.op !== "remove") throw new BindingError("mismatch");
      return reply.result;
    }),

  /** Lets the Bot read logins from a password manager on the server, or stops it (and locks it). */
  setSource: superadminProcedure
    .input(sourceInput.extend({ enabled: z.boolean() }))
    .output(changeOutput)
    .handler(async ({ context, input, signal }) => {
      const reply = await runPasswordAction(
        context,
        input.botId,
        { op: "setSource", source: input.source, enabled: input.enabled },
        signal,
      );
      if (reply.op !== "setSource") throw new BindingError("mismatch");
      return reply.result;
    }),

  /** Unlocks a password manager until the server restarts; the master password is never kept. */
  unlock: superadminProcedure
    .input(sourceInput.extend({ password: masterPassword }))
    .output(changeOutput)
    .handler(async ({ context, input, signal }) => {
      const reply = await runPasswordAction(
        context,
        input.botId,
        { op: "unlock", source: input.source, password: input.password },
        signal,
      );
      if (reply.op !== "unlock") throw new BindingError("mismatch");
      return reply.result;
    }),

  lock: superadminProcedure
    .input(sourceInput)
    .output(changeOutput)
    .handler(async ({ context, input, signal }) => {
      const reply = await runPasswordAction(
        context,
        input.botId,
        { op: "lock", source: input.source },
        signal,
      );
      if (reply.op !== "lock") throw new BindingError("mismatch");
      return reply.result;
    }),

  /**
   * The keys connections and services gave the Bot, from Hermes's credential store, never with a
   * value.
   */
  keys: protectedProcedure
    .input(botInput)
    .output(z.array(botKeySchema))
    .handler(async ({ context, input, signal }) => {
      const reply = await runPasswordAction(context, input.botId, { op: "keys" }, signal);
      if (reply.op !== "keys") throw new BindingError("mismatch");
      return reply.keys;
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
        value: keyValue,
        everyBot: z.boolean().default(false),
      }),
    )
    .output(z.object({ ok: z.literal(true), failed: z.array(botIdSchema) }))
    .errors({ KEY_NAME_REFUSED: { status: 400 }, KEY_NAME_TAKEN: { status: 409 } })
    .handler(async ({ context, input, errors, signal }) => {
      const others = new Set<string>();
      if (input.everyBot) {
        await locateProfile(context, input.botId);
        const directory = await companyDirectory(context);
        // Unknown recipients cannot be counted as successful. A known offline Bot is listed below.
        if (!directory.complete) throw new BindingError("unreachable");
        for (const bot of directory.bots) if (bot.id !== input.botId) others.add(bot.id);
        for (const id of others) context.access.require(id, "manage");
      }
      const add = async (id: string) => {
        const reply = await runPasswordAction(
          context,
          id,
          { op: "addKey", name: input.name, value: input.value },
          signal,
        );
        if (reply.op !== "addKey") throw new BindingError("mismatch");
        return reply.status;
      };
      const status = await add(input.botId);
      if (status === "refused") throw errors.KEY_NAME_REFUSED();
      if (status === "taken") throw errors.KEY_NAME_TAKEN();
      const failed: string[] = [];
      for (const id of others) {
        signal?.throwIfAborted();
        if ((await add(id).catch(() => null)) !== "added") failed.push(id);
      }
      return { ok: true as const, failed };
    }),

  /**
   * Replaces the value of a key the Bot already holds; the value goes to Hermes's credential store
   * and is never returned or logged. Only a listed key can be written, so this sets no other setting.
   */
  replaceKey: protectedProcedure
    .input(botInput.extend({ name: keyNameSchema, value: keyValue }))
    .output(okOutput)
    .handler(async ({ context, input, signal }) => {
      const reply = await runPasswordAction(
        context,
        input.botId,
        { op: "replaceKey", name: input.name, value: input.value },
        signal,
      );
      if (reply.op !== "replaceKey") throw new BindingError("mismatch");
      return { ok: true as const };
    }),

  /** Removes a key the Bot holds; what used it stops working until a new key is added. */
  removeKey: personProcedure
    .input(botInput.extend({ name: keyNameSchema }))
    .output(z.object({ removed: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      const reply = await runPasswordAction(
        context,
        input.botId,
        { op: "removeKey", name: input.name },
        signal,
      );
      if (reply.op !== "removeKey") throw new BindingError("mismatch");
      return { removed: reply.removed };
    }),
};

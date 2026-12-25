import { BindingError } from "../company/bindings";
import { runConnectionAction, runHostedAppAction } from "../company/ability-dispatch";
import { byAddress, callback } from "../company/connection-actions";
import {
  beginConnection,
  finishConnection,
  cancelConnection,
  connectionStatus,
} from "../company/connection-returns";
import { forgetToolPrices, setToolPrices, toolPricesOf } from "../company/tool-prices";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { CONNECTION_DIRECTORY } from "../connection-directory";
import type { Context } from "../context";
import { onOwnDevice } from "../access/own-device";
import { personProcedure, protectedProcedure, superadminProcedure } from "../index";
import {
  addByAddressResultSchema,
  connectionAnswerSchema,
  connectionHealthSchema,
  connectionNameSchema,
  connectionOperationSchema,
  connectionToolChoiceSchema,
  connectionToolsSchema,
  connectionsOverviewSchema,
  connectResultSchema,
  returnOriginSchema,
  signInIdSchema,
  signInReturnSchema,
  signInStateSchema,
} from "../schemas/connections";
import {
  hostedAccountIdSchema,
  hostedAccountNameSchema,
  hostedAppSlugSchema,
  hostedAppsSchema,
  hostedConnectResultSchema,
  hostedOperationSchema,
  hostedRenameResultSchema,
  hostedSignInSchema,
  hostedToolSchema,
} from "../schemas/hosted-apps";
import { setToolPricesSchema, toolPricesSchema } from "../schemas/tool-prices";
import { connectionsOut } from "../waiting/holds";
import { readHostedApps, repairDesk } from "../waiting/start";
import { botIdSchema } from "../schemas/bots";

// Connections are per Bot: Hermes keeps each profile's MCP servers and their sign-ins in that
// profile, so every signed-in person may change them for any Bot, as with the Bot's chat. The apps
// Hermes connects through its maker are not: every Bot on the same computer reaches their accounts.

const botInput = z.object({ botId: botIdSchema });
const connectionInput = botInput.extend({ connection: connectionNameSchema });
const appInput = botInput.extend({ app: hostedAppSlugSchema });
const accountInput = botInput.extend({ accountId: hostedAccountIdSchema });

/**
 * The sign-in comes back with its code to the return page, so it may only point at an origin this
 * installation serves; any other address would hand the code to a site Novogent does not control.
 * A Bot's call never sets it: the Bot can only guess it on the server, and a sign-in that came back
 * there would reach no page a person has open.
 */
function trustedReturn(context: Context, origin: string | undefined): string | null {
  if (origin === undefined || context.bot) return null;
  const wanted = new URL(origin).origin;
  if (!context.trustedOrigins.some((each) => new URL(each).origin === wanted)) {
    throw new ORPCError("BAD_REQUEST", {
      message: "This address is not one Novogent serves; open Novogent from its own address.",
    });
  }
  return wanted;
}

/** The Bot's connections and its sign-ins still open; `servers` is null when they are unavailable. */
async function listed(context: Context, botId: string, signal: AbortSignal | undefined) {
  const reply = await runConnectionAction(context, botId, { op: "list" }, signal);
  if (reply.op !== "list") throw new BindingError("mismatch");
  return reply;
}

/** What waited for this sign-in goes on now instead of at the next look. */
function signedIn(context: Context): void {
  void repairDesk(context)
    .check()
    .catch(() => undefined);
}

export const connectionsRouter = {
  /** The connections Novogent offers by name and the connections this Bot has. */
  overview: protectedProcedure
    .input(botInput)
    .output(connectionsOverviewSchema)
    .handler(async ({ context, input, signal }) => {
      const reply = await listed(context, input.botId, signal);
      if (!reply.servers) return { available: false as const };
      const out = await connectionsOut(context.db, input.botId);
      return {
        available: true as const,
        catalog: CONNECTION_DIRECTORY.map(({ name, signIn }) => ({ name, signIn })),
        connections: reply.servers.map((server) => {
          const state = server.enabled ? out.get(server.name) : undefined;
          return state ? { ...server, out: state } : server;
        }),
      };
    }),

  /** What the Bot page tile says: how many connections are on, sign-ins still open, and their names. */
  summary: protectedProcedure
    .input(botInput)
    .output(
      z.discriminatedUnion("available", [
        z.object({
          available: z.literal(true),
          on: z.number().int(),
          connecting: z.number().int(),
          /** The connections the Bot has, for "Also for" on another Bot's connection. */
          names: z.array(connectionNameSchema),
        }),
        z.object({ available: z.literal(false) }),
      ]),
    )
    .handler(async ({ context, input, signal }) => {
      const reply = await listed(context, input.botId, signal);
      if (!reply.servers) return { available: false as const };
      return {
        available: true as const,
        on: reply.servers.filter((s) => s.enabled).length,
        connecting: reply.waiting,
        names: reply.servers.map((s) => s.name),
      };
    }),

  /** Connects to the server once and lists its tools; a failure says whether to sign in again. */
  health: protectedProcedure
    .input(connectionInput)
    .output(z.object({ health: connectionHealthSchema, tools: z.number().int() }))
    .handler(async ({ context, input, signal }) => {
      const reply = await runConnectionAction(
        context,
        input.botId,
        { op: "health", connection: input.connection },
        signal,
      );
      if (reply.op !== "health") throw new BindingError("mismatch");
      return { health: reply.health, tools: reply.tools };
    }),

  /**
   * Adds a connection Novogent offers by name to the Bot and starts its sign-in, or signs a
   * connection the Bot already has in again. The sign-in returns to `returnOrigin`'s return page.
   */
  connect: superadminProcedure
    .input(connectionInput.extend({ returnOrigin: returnOriginSchema }))
    .output(connectResultSchema)
    .handler(async ({ context, input }) => {
      const origin = trustedReturn(context, input.returnOrigin);
      const result = await beginConnection(context, input.botId, context.person.id, {
        op: "connect",
        connection: input.connection,
        origin,
      });
      if (result.state === "taken") throw new BindingError("mismatch");
      if (result.state === "connected") signedIn(context);
      return result;
    }),

  /**
   * Adds a connection by its address: open, with the person's key, or with a sign-in on its page.
   * Its server gives the Bot instructions and reads what the Bot sends, so a person names it.
   */
  addByAddress: superadminProcedure
    .use(
      onOwnDevice("/bots/$botId/connections", {
        also: "connections.connect adds one Novogent offers by name; for a server that needs a key, request_secret opens a card that shows them its address and takes the key.",
      }),
    )
    .input(botInput.extend({ ...byAddress.shape, returnOrigin: returnOriginSchema }))
    .output(addByAddressResultSchema)
    .handler(async ({ context, input }) => {
      const { botId, returnOrigin, ...address } = input;
      const origin = trustedReturn(context, returnOrigin);
      return beginConnection(context, botId, context.person.id, { op: "add", origin, ...address });
    }),

  /** How a sign-in this person started is going; settles the connection when it is done. */
  signIn: superadminProcedure
    .input(botInput.extend({ signInId: signInIdSchema }))
    .output(signInStateSchema)
    .handler(async ({ context, input }) => {
      const { person } = context;
      const state = await connectionStatus(context.db, person.id, input.botId, input.signInId);
      if (state.state === "connected") signedIn(context);
      return state;
    }),

  /** Stops a sign-in, and takes away a connection that was added only for it. */
  cancelSignIn: superadminProcedure
    .input(botInput.extend({ signInId: signInIdSchema }))
    .output(z.object({ cancelled: z.boolean() }))
    .handler(async ({ context, input }) => {
      return cancelConnection(context.db, context.person.id, input.botId, input.signInId);
    }),

  /**
   * The return page's hand-off: forwards the service's answer to Hermes, but only for a sign-in the
   * signed-in caller started for that connection and still open.
   */
  finishSignIn: personProcedure
    .input(callback)
    .output(z.object({ result: signInReturnSchema }))
    .handler(async ({ context, input }) => {
      return { result: await finishConnection(context.db, context.person.id, input) };
    }),

  setEnabled: superadminProcedure
    .input(connectionInput.extend({ enabled: z.boolean() }))
    .output(z.object({ enabled: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      const reply = await runConnectionAction(
        context,
        input.botId,
        { op: "enable", connection: input.connection, enabled: input.enabled },
        signal,
      );
      if (reply.op !== "enable") throw new BindingError("mismatch");
      return { enabled: reply.enabled };
    }),

  /** Takes a connection away from the Bot. Its sign-in stays on the server, so adding it back is quick. */
  remove: superadminProcedure
    .input(connectionInput)
    .output(z.object({ removed: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      const reply = await runConnectionAction(
        context,
        input.botId,
        { op: "remove", connection: input.connection },
        signal,
      );
      if (reply.op !== "remove") throw new BindingError("mismatch");
      await forgetToolPrices(context.db, input);
      return { removed: reply.removed };
    }),

  /** Connects to the service once and says which of its tools the Bot gets. */
  tools: protectedProcedure
    .input(connectionInput)
    .output(connectionToolsSchema)
    .handler(async ({ context, input, signal }) => {
      const reply = await runConnectionAction(
        context,
        input.botId,
        { op: "tools", connection: input.connection },
        signal,
      );
      if (reply.op !== "tools") throw new BindingError("mismatch");
      return reply.offer;
    }),

  /**
   * Chooses which of a connection's tools the Bot gets, and whether one the service adds later comes
   * on. The choice before it is its undo. Open chats follow from their next message.
   */
  setTools: superadminProcedure
    .input(connectionInput.extend(connectionToolChoiceSchema.shape))
    .output(z.object({ saved: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      const { botId, ...choice } = input;
      const reply = await runConnectionAction(
        context,
        botId,
        { op: "chooseTools", ...choice },
        signal,
      );
      if (reply.op !== "chooseTools") throw new BindingError("mismatch");
      return { saved: reply.saved };
    }),

  /** What one use of each of a connection's tools costs, as an owner says, and this month's sum. */
  prices: protectedProcedure
    .input(connectionInput)
    .output(toolPricesSchema)
    .handler(({ context, input }) => toolPricesOf(context.db, input)),

  /**
   * Prices a connection's tools, or takes the prices away with `values` null. Each finished call
   * then adds to the Bot's spend, so budgets warn and stop on it. An audit entry with its undo.
   */
  setPrices: superadminProcedure
    .input(setToolPricesSchema)
    .output(toolPricesSchema)
    .handler(async ({ context, input: { values, ...connection } }) => {
      await setToolPrices(context, context.actor, connection, values);
      return toolPricesOf(context.db, connection);
    }),

  /** The apps Hermes connects through Nous Research, and the accounts the Bot's computer has. */
  apps: protectedProcedure
    .input(botInput)
    .output(hostedAppsSchema)
    .handler(({ context, input, signal }) => readHostedApps(context, input.botId, signal)),

  /**
   * What a Bot can do with an app. Asking makes the computer known to Nous Research, without a name
   * or an address, when nothing there is connected yet, so an owner asks and a page does not by itself.
   */
  appTools: superadminProcedure
    .input(appInput)
    .output(z.object({ tools: z.array(hostedToolSchema) }))
    .handler(async ({ context, input, signal }) => {
      const { tools } = await runHostedAppAction(
        context,
        input.botId,
        { op: "tools", app: input.app },
        signal,
      );
      return { tools };
    }),

  /**
   * Starts an app's sign-in: of a first account, of a further one with a name of its own, or of the
   * account `accountId` again.
   */
  connectApp: superadminProcedure
    .use(
      onOwnDevice("/bots/$botId/connections", {
        also: "Your manage_connections tool shows them a card with the sign-in in the chat.",
      }),
    )
    .input(
      appInput
        .extend({
          name: hostedAccountNameSchema.optional(),
          accountId: hostedAccountIdSchema.optional(),
        })
        .refine(({ name, accountId }) => !name || !accountId),
    )
    .output(hostedConnectResultSchema)
    .handler(async ({ context, input }) => {
      const { botId, ...sign } = input;
      const { result } = await runHostedAppAction(context, botId, { op: "connect", ...sign });
      const signIn = {
        botId,
        app: input.app,
        operationId: "",
        accountId: null,
        again: input.accountId ?? null,
        userId: context.person.id,
      };
      if (result.state === "waiting") {
        const { operationId, accountId } = result;
        repairDesk(context).appSignInBegan({ ...signIn, operationId, accountId });
      } else if (result.state === "connected")
        void repairDesk(context)
          .appSignInStands(signIn, result)
          .catch(() => undefined);
      return result;
    }),

  /** How an app's sign-in stands, also after Hermes let it go. */
  appSignIn: superadminProcedure
    .input(
      appInput.extend({
        operationId: hostedOperationSchema,
        accountId: hostedAccountIdSchema.nullable(),
      }),
    )
    .output(hostedSignInSchema)
    .handler(async ({ context, input, signal }) => {
      const { botId, ...open } = input;
      const { result } = await runHostedAppAction(
        context,
        botId,
        { op: "status", ...open },
        signal,
      );
      void repairDesk(context)
        .appSignInStands({ ...input, again: null, userId: context.person.id }, result)
        .catch(() => undefined);
      return result;
    }),

  cancelAppSignIn: superadminProcedure
    .input(appInput.extend({ operationId: hostedOperationSchema }))
    .output(z.object({ cancelled: z.boolean() }))
    .handler(async ({ context, input }) => {
      const { botId, ...open } = input;
      await runHostedAppAction(context, botId, { op: "cancel", ...open });
      await repairDesk(context).appSignInStands(
        { ...input, accountId: null, again: null, userId: context.person.id },
        { state: "cancelled" },
      );
      return { cancelled: true };
    }),

  renameApp: superadminProcedure
    .input(accountInput.extend({ name: hostedAccountNameSchema }))
    .output(hostedRenameResultSchema)
    .handler(async ({ context, input }) => {
      const { botId, ...account } = input;
      return (await runHostedAppAction(context, botId, { op: "rename", ...account })).result;
    }),

  /** Takes an account away from every Bot on the computer; only a new sign-in brings it back. */
  removeApp: superadminProcedure
    .input(accountInput)
    .output(z.object({ removed: z.boolean() }))
    .handler(async ({ context, input }) => {
      const { botId, accountId } = input;
      await runHostedAppAction(context, botId, { op: "remove", accountId });
      void repairDesk(context)
        .appRemoved(botId, accountId)
        .catch(() => undefined);
      return { removed: true };
    }),

  /** The current state of a connection the Bot asked for in its chat, or null once Hermes let it go. */
  operation: superadminProcedure
    .input(botInput.extend({ operationId: z.string().min(1).max(200) }))
    .output(connectionOperationSchema.nullable())
    .handler(async ({ context, input, signal }) => {
      const reply = await runConnectionAction(
        context,
        input.botId,
        { op: "operation", operationId: input.operationId },
        signal,
      );
      if (reply.op !== "operation") throw new BindingError("mismatch");
      return reply.card;
    }),

  /**
   * Answers a connection card: each row approved (with its values) or skipped, and Continue. The
   * card asks a person to agree to what a Bot wants to connect, so a Bot never answers it.
   */
  respond: superadminProcedure
    .use(onOwnDevice("/bots/$botId", { also: "The card you opened waits for them in the chat." }))
    .input(
      botInput.extend({ operationId: z.string().min(1).max(200), answer: connectionAnswerSchema }),
    )
    .output(z.object({ settled: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      const reply = await runConnectionAction(
        context,
        input.botId,
        { op: "respond", operationId: input.operationId, answer: input.answer },
        signal,
      );
      if (reply.op !== "respond") throw new BindingError("mismatch");
      return { settled: reply.settled };
    }),
};

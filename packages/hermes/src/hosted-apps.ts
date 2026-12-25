import { z } from "zod";

import type { BotConnection } from "./connection";
import { gatewayErrorCode } from "./vault";

// The apps Hermes reaches through its maker's servers (Gmail, Google Calendar, Slack): Hermes keeps
// the catalog, mints each sign-in and holds the accounts for its whole home, so every Bot of a home
// reaches the same ones. Shapes: `tui_gateway/contracts/connectors.py` at the installed version.
// `connect`, `tools`, `rename` and `remove` make Hermes's anonymous identity when the home has none;
// `catalog` and `accounts` do not.

const OWNER = { type: "account" };
/** Hermes waits up to 31 s for the address of a sign-in. */
const LINK_MS = 45_000;

const catalogSchema = z.object({
  connectors: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      description: z.string(),
      category: z.string(),
    }),
  ),
});

const accountSchema = z.object({
  connection_id: z.string(),
  connector: z.string(),
  status: z.enum(["pending", "active", "failed", "expired", "revoked", "inactive"]),
  label: z.string(),
  alias: z.string().nullish(),
  /** Retired by a sign-in that replaced it; Hermes never uses it again. */
  disabled: z.boolean().default(false),
  created_at: z.string(),
});
type RawAccount = z.infer<typeof accountSchema>;

const operationSchema = z.object({
  op_id: z.string(),
  targets: z.array(
    z.object({
      name: z.string(),
      state: z.enum([
        "pending",
        "initiated",
        "connected",
        "skipped",
        "failed",
        "expired",
        "not_connected",
      ]),
      connect_url: z.string().nullish(),
      connection_id: z.string().nullish(),
    }),
  ),
});

const toolsSchema = z.object({
  tools: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      facet: z.enum(["read", "write", "destructive", "unclassified"]),
      deprecated: z.boolean(),
    }),
  ),
});

/** An app Hermes offers. */
export interface HostedApp {
  slug: string;
  name: string;
  description: string;
  category: string;
}

/** An account of one, reached by every Bot of the home. */
export interface HostedAccount {
  id: string;
  app: string;
  /** `waiting`: its sign-in was never finished; `ended`: it needs a new one. */
  state: "active" | "waiting" | "ended";
  /** What the service calls it: an address or a workspace. */
  label: string;
  /** The name a person gave it. */
  name: string | null;
  connectedAt: string;
}

/** How a sign-in stands. `unknown`: Hermes let it go and does not show the account as connected. */
export type HostedSignIn =
  | { state: "waiting"; operationId: string; accountId: string | null; url: string | null }
  | { state: "connected" | "cancelled" | "failed" | "unknown" };

/** What a tool of an app does; `change` also holds what Hermes could not classify. */
export interface HostedTool {
  name: string;
  description: string;
  does: "read" | "change" | "delete" | "unclassified";
}

/** Why Hermes refused: apps are off, the home must sign in, or the name is another account's. */
export type HostedRefusal = "unavailable" | "sign_in" | "name_taken" | "failed";

const reasonOf = z.object({ data: z.object({ reason: z.string() }) });

export function hostedRefusal(error: unknown): HostedRefusal {
  if (gatewayErrorCode(error) === -32601) return "unavailable";
  const parsed = reasonOf.safeParse(error);
  switch (parsed.success ? parsed.data.data.reason : null) {
    case "CONNECTORS_UNAVAILABLE":
      return "unavailable";
    case "NEEDS_NOUS_AUTH":
      return "sign_in";
    case "ALIAS_TAKEN":
      return "name_taken";
    default:
      return "failed";
  }
}

const call = <T>(
  bot: BotConnection,
  method: string,
  params: Record<string, unknown>,
  schema: z.ZodType<T>,
  timeoutMs?: number,
) => bot.call(method, { ...params, profile: bot.profile }, schema, timeoutMs);

const toAccount = (row: RawAccount): HostedAccount => ({
  id: row.connection_id,
  app: row.connector,
  state: row.status === "active" ? "active" : row.status === "pending" ? "waiting" : "ended",
  label: row.label,
  name: row.alias ?? null,
  connectedAt: row.created_at,
});

async function accountRows(bot: BotConnection, app?: string): Promise<RawAccount[]> {
  const { accounts } = await call(
    bot,
    "connectors.accounts",
    app ? { connector: app } : {},
    z.object({ accounts: z.array(accountSchema) }),
  );
  return accounts.filter((row) => !row.disabled);
}

/** The apps Hermes offers and the accounts the Bot's home has; null when this Hermes has none. */
export async function hostedApps(
  bot: BotConnection,
): Promise<{ apps: HostedApp[]; accounts: HostedAccount[] } | null> {
  try {
    const [{ connectors }, accounts] = await Promise.all([
      call(bot, "connectors.catalog", {}, catalogSchema),
      accountRows(bot),
    ]);
    return { apps: connectors, accounts: accounts.map(toAccount) };
  } catch (error) {
    if (hostedRefusal(error) === "unavailable") return null;
    throw error;
  }
}

/**
 * How the accounts of the Bot's home stand, and nothing else of them; null when this Hermes has no
 * apps. Hermes asks its maker's service for them, and lists none when it has no sign-in to ask with.
 */
export async function hostedAccounts(
  bot: BotConnection,
): Promise<Pick<HostedAccount, "id" | "app" | "state">[] | null> {
  try {
    return (await accountRows(bot))
      .map(toAccount)
      .map(({ id, app, state }) => ({ id, app, state }));
  } catch (error) {
    if (hostedRefusal(error) === "unavailable") return null;
    throw error;
  }
}

const DOES = {
  read: "read",
  write: "change",
  destructive: "delete",
  unclassified: "unclassified",
} as const;

/** What a Bot can do with an app. */
export async function hostedTools(bot: BotConnection, app: string): Promise<HostedTool[]> {
  const { tools } = await call(bot, "connectors.tools", { slug: app }, toolsSchema);
  return tools
    .filter((tool) => !tool.deprecated)
    .map(({ name, description, facet }) => ({ name, description, does: DOES[facet] }));
}

/** Only an https address is opened, because the person types a password behind it. */
const secureUrl = (url: string | null | undefined) =>
  url && z.url({ protocol: /^https$/ }).safeParse(url).success ? url : null;

function readOperation(operation: z.infer<typeof operationSchema>, app: string): HostedSignIn {
  const target = operation.targets.find((each) => each.name === app);
  switch (target?.state) {
    case undefined:
      return { state: "unknown" };
    case "pending":
    case "initiated":
      return {
        state: "waiting",
        operationId: operation.op_id,
        accountId: target?.connection_id ?? null,
        url: secureUrl(target?.connect_url),
      };
    case "connected":
      return { state: "connected" };
    case "skipped":
      return { state: "cancelled" };
    default:
      return { state: "failed" };
  }
}

/**
 * Starts the sign-in of an app, or takes up the one already open for it. `name` tells a second
 * account of the app from the first; `accountId` signs one the home already has in again.
 */
export async function connectHosted(
  bot: BotConnection,
  { app, name, accountId }: { app: string; name?: string; accountId?: string },
): Promise<HostedSignIn> {
  const operation = await call(
    bot,
    "connectors.connect",
    {
      owner: OWNER,
      connectors: [app],
      reconnect: accountId !== undefined,
      ...(accountId ? { connection_id: accountId } : name ? { alias: name } : {}),
    },
    operationSchema,
    LINK_MS,
  );
  return readOperation(operation, app);
}

/**
 * How a sign-in stands. Hermes forgets it the moment it ends, so its account then says how it went;
 * an account that is missing or still waiting proves neither way.
 */
export async function hostedSignIn(
  bot: BotConnection,
  { app, operationId, accountId }: { app: string; operationId: string; accountId: string | null },
): Promise<HostedSignIn> {
  try {
    return readOperation(
      await call(
        bot,
        "connectors.operation.status",
        { owner: OWNER, op_id: operationId },
        operationSchema,
      ),
      app,
    );
  } catch (error) {
    if (gatewayErrorCode(error) !== 4004) throw error;
  }
  if (!accountId) return { state: "unknown" };
  const row = (await accountRows(bot, app)).find((each) => each.connection_id === accountId);
  if (row?.status === "active") return { state: "connected" };
  return { state: !row || row.status === "pending" ? "unknown" : "failed" };
}

/** Ends an open sign-in; one Hermes already let go counts as ended. */
export async function cancelHosted(
  bot: BotConnection,
  { app, operationId }: { app: string; operationId: string },
): Promise<void> {
  try {
    await call(
      bot,
      "connection.respond",
      {
        owner: OWNER,
        op_id: operationId,
        result: { targets: [{ name: app, status: "skipped" }] },
      },
      z.object({ status: z.literal("ok") }),
    );
  } catch (error) {
    if (gatewayErrorCode(error) !== 4004) throw error;
  }
}

export async function renameHosted(
  bot: BotConnection,
  accountId: string,
  name: string,
): Promise<void> {
  await call(
    bot,
    "connectors.accounts.rename",
    { connection_id: accountId, alias: name },
    accountSchema,
  );
}

/** Takes an account away from every Bot of the home; an account already gone counts as removed. */
export async function removeHosted(bot: BotConnection, accountId: string): Promise<void> {
  try {
    await call(
      bot,
      "connectors.accounts.remove",
      { connection_id: accountId },
      z.object({ status: z.literal("removed") }),
    );
  } catch (error) {
    const parsed = reasonOf.safeParse(error);
    if (!parsed.success || parsed.data.data.reason !== "CONNECTION_NOT_FOUND") throw error;
  }
}

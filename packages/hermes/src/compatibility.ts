import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import { ROUTE_LIST_PATH, type HermesApi } from "./api";
import { loadGatewayClient } from "./gateway-module";
import type { HermesHub } from "./hub";
import { readHealth } from "./novogent-plugin";

// Whether a Hermes newer than HERMES_TESTED_VERSION still serves what Novogent calls, read without
// touching a Bot: the gateway's methods from the contract file Hermes generates into its checkout,
// its HTTP routes from the API host's own list. It proves that a call is still served, never that it
// still means the same; only `pnpm hermes:contract` exercises the behavior.

/** The generated gateway contract inside a Hermes checkout. */
export const GATEWAY_CONTRACT_PATH = "apps/shared/src/gateway-contract.openrpc.json";

/**
 * What Novogent calls, by the part of Novogent that stops working without it. Parameters are `{}`.
 * `compatibility.test.ts` fails when a source file calls something missing here, and
 * `pnpm hermes:contract` when the tested Hermes does not serve an entry.
 */
export const HERMES_CALLS = {
  chat: [
    "approval.respond",
    "bot_relay.deliver",
    "clarify.respond",
    "client.capabilities",
    "command.dispatch",
    "commands.catalog",
    "config.get",
    "config.set",
    "file.attach",
    "image.attach_bytes",
    "message.react",
    "process.kill",
    "process.list",
    "prompt.background",
    "prompt.btw",
    "prompt.cancel",
    "prompt.receipt",
    "prompt.resolve_unknown",
    "prompt.submit",
    "rollback.diff",
    "rollback.list",
    "rollback.restore",
    "session.active_list",
    "session.control",
    "session.control.read",
    "session.create",
    "session.detach",
    "session.export",
    "session.info",
    "session.interrupt",
    "session.list",
    "session.mutate",
    "session.resume",
    "session.transcript",
    "subagent.interrupt",
    "subagent.list",
    "subagent.steer",
    "GET /api/sessions",
    "GET /api/sessions/search",
    "GET /api/sessions/{}",
    "GET /api/sessions/{}/messages",
  ],
  bots: [
    "profiles.configure",
    "profiles.create",
    "profiles.describe",
    "profiles.get_asset",
    "profiles.list",
    "profiles.set_asset",
    "GET /api/profiles",
    "POST /api/profiles",
    "PATCH /api/profiles/{}",
    "DELETE /api/profiles/{}",
    "POST /api/profiles/import",
    "GET /api/profiles/sessions",
    "POST /api/profiles/{}/export",
    "GET /api/profiles/{}/soul",
  ],
  groups: [
    "groups.approve",
    "groups.attachment.download",
    "groups.attachment.upload",
    "groups.capabilities",
    "groups.context",
    "groups.continue",
    "groups.create",
    "groups.disband",
    "groups.discard",
    "groups.list",
    "groups.log",
    "groups.members.update",
    "groups.peer.invite",
    "groups.peer.register",
    "groups.peer.revoke",
    "groups.rename",
    "groups.retry",
    "groups.send",
    "groups.state",
    "groups.stop",
  ],
  models: [
    "model.options",
    "setup.runtime_check",
    "setup.status",
    "GET /api/analytics/models",
    "GET /api/analytics/usage",
    "GET /api/credentials/pool",
    "POST /api/credentials/pool",
    "DELETE /api/credentials/pool/{}/{}",
    "POST /api/local-models/activate",
    "GET /api/local-models/catalog",
    "POST /api/local-models/download",
    "POST /api/local-models/download/pause",
    "POST /api/local-models/download/resume",
    "POST /api/local-models/eject",
    "GET /api/local-models/hardware",
    "GET /api/local-models/jobs",
    "DELETE /api/local-models/models/{}",
    "POST /api/local-models/runtime/install",
    "POST /api/local-models/server",
    "GET /api/local-models/status",
    "GET /api/model/auxiliary",
    "GET /api/model/options",
    "GET /api/model/recommended-default",
    "POST /api/model/set",
    "GET /api/providers/custom-endpoints",
    "POST /api/providers/custom-endpoints",
    "GET /api/providers/oauth",
    "DELETE /api/providers/oauth/sessions/{}",
    "DELETE /api/providers/oauth/{}",
    "GET /api/providers/oauth/{}/poll/{}",
    "POST /api/providers/oauth/{}/start",
    "POST /api/providers/oauth/{}/submit",
    "POST /api/providers/validate",
  ],
  connections: [
    "connection.respond",
    "connectors.accounts",
    "connectors.accounts.remove",
    "connectors.accounts.rename",
    "connectors.catalog",
    "connectors.connect",
    "connectors.operation.status",
    "connectors.tools",
    "mcp.servers.status",
    "reload.mcp",
    "GET /api/mcp/oauth/callback/{}",
    "GET /api/mcp/oauth/flows/{}",
    "DELETE /api/mcp/oauth/flows/{}",
    "GET /api/mcp/servers",
    "POST /api/mcp/servers",
    "DELETE /api/mcp/servers/{}",
    "POST /api/mcp/servers/{}/auth",
    "PUT /api/mcp/servers/{}/enabled",
    "POST /api/mcp/servers/{}/test",
    "PUT /api/mcp/servers/{}/tools",
  ],
  passwords: [
    "reload.env",
    "vault.add",
    "vault.list",
    "vault.lock",
    "vault.remove",
    "vault.source.set",
    "vault.sources",
    "vault.unlock",
    "GET /api/env",
    "PUT /api/env",
    "DELETE /api/env",
  ],
  abilities: [
    "plugins.manage",
    "GET /api/skills",
    "POST /api/skills",
    "GET /api/skills/content",
    "PUT /api/skills/content",
    "POST /api/skills/hub/install",
    "GET /api/skills/hub/scan",
    "GET /api/skills/hub/search",
    "PUT /api/skills/lock",
    "PUT /api/skills/toggle",
    "GET /api/tools/toolsets",
    "PUT /api/tools/toolsets/{}",
    "GET /api/tools/toolsets/{}/config",
    "PUT /api/tools/toolsets/{}/env",
    "POST /api/tools/toolsets/{}/post-setup",
    "PUT /api/tools/toolsets/{}/provider",
  ],
  tasks: [
    "DELETE /api/plugins/kanban/attachments/{}",
    "GET /api/plugins/kanban/attachments/{}",
    "GET /api/plugins/kanban/board",
    "POST /api/plugins/kanban/dispatch",
    "DELETE /api/plugins/kanban/links",
    "POST /api/plugins/kanban/links",
    "POST /api/plugins/kanban/tasks",
    "POST /api/plugins/kanban/tasks/{}/attachments",
    "POST /api/plugins/kanban/tasks/{}/comments",
    "POST /api/plugins/kanban/tasks/{}/reclaim",
    "GET /api/plugins/kanban/workers/active",
  ],
  routines: [
    "GET /api/cron/blueprints",
    "POST /api/cron/blueprints/instantiate",
    "GET /api/cron/delivery-targets",
    "GET /api/cron/jobs",
    "POST /api/cron/jobs",
    "PUT /api/cron/jobs/{}",
    "DELETE /api/cron/jobs/{}",
    "POST /api/cron/jobs/{}/cancel",
    "POST /api/cron/jobs/{}/pause",
    "POST /api/cron/jobs/{}/resume",
    "GET /api/cron/jobs/{}/runs",
    "POST /api/cron/jobs/{}/trigger",
    "GET /api/webhooks",
    "POST /api/webhooks/enable",
    "DELETE /api/webhooks/{}",
    "PUT /api/webhooks/{}/enabled",
  ],
  memory: [
    "GET /api/learning/graph",
    "GET /api/learning/node",
    "PUT /api/learning/node",
    "DELETE /api/learning/node",
    "POST /api/memory/reset",
  ],
  files: [
    "GET /api/files",
    "GET /api/files/download",
    "POST /api/files/mkdir",
    "GET /api/fs/export-report/preflight",
    "GET /api/fs/read-text",
    "POST /api/fs/export-report",
    "POST /api/fs/write-text",
  ],
  messaging: [
    "POST /api/gateway/restart",
    "POST /api/gateway/start",
    "GET /api/messaging/platforms",
    "PUT /api/messaging/platforms/{}",
    "POST /api/messaging/platforms/{}/test",
    "POST /api/messaging/telegram/onboarding/start",
    "GET /api/messaging/telegram/onboarding/{}",
    "DELETE /api/messaging/telegram/onboarding/{}",
    "POST /api/messaging/telegram/onboarding/{}/apply",
    "POST /api/messaging/whatsapp/onboarding/start",
    "GET /api/messaging/whatsapp/onboarding/{}",
    "DELETE /api/messaging/whatsapp/onboarding/{}",
    "POST /api/messaging/whatsapp/onboarding/{}/apply",
    "GET /api/pairing",
    "POST /api/pairing/approve",
    "POST /api/pairing/revoke",
  ],
  computer: [
    "display.install",
    "display.lease.acquire",
    "display.lease.release",
    "display.observe",
    "display.start",
    "display.status",
    "display.stop",
    "display.thumbnail",
    "PUT /api/tools/terminal/backend",
    "GET /api/tools/terminal/backends",
  ],
  voice: [
    "POST /api/audio/speak",
    "POST /api/audio/stt-lease",
    "POST /api/audio/tts-lease",
    "POST /api/audio/voice-live/release",
    "POST /api/audio/voice-live/session",
    "GET /api/audio/voice-live/status",
  ],
  apps: [
    "POST /api/dashboard/agent-plugins/activate",
    "DELETE /api/dashboard/agent-plugins/{}",
    "POST /api/dashboard/agent-plugins/{}/enable",
  ],
  settings: [
    "GET /api/actions/{}/status",
    "GET /api/config",
    "PUT /api/config",
    "GET /api/config/defaults",
    "GET /api/config/issues",
    "GET /api/config/raw",
    "GET /api/config/schema",
    "POST /api/hermes/update",
    "GET /api/hermes/update/active-work",
    "POST /api/hermes/update/cancel",
    "GET /api/hermes/update/check",
    "GET /api/logs",
    "POST /api/ops/dump",
    "POST /api/ops/security-audit",
    "GET /api/status",
  ],
} as const satisfies Record<string, readonly string[]>;

/** `connection` is Hermes's own gateway client and `plugin` Novogent's plugin inside Hermes. */
export type HermesPart = "connection" | "plugin" | keyof typeof HERMES_CALLS;

const named = z.array(z.object({ name: z.string() }));
const contractSchema = z.object({ methods: named, "x-canonical-methods": named });
const routesSchema = z.object({ paths: z.record(z.string(), z.record(z.string(), z.unknown())) });

async function servedMethods(agentDir: string): Promise<string[]> {
  const contract = contractSchema.parse(
    JSON.parse(await readFile(join(agentDir, GATEWAY_CONTRACT_PATH), "utf8")),
  );
  return [...contract.methods, ...contract["x-canonical-methods"]].map(({ name }) => name);
}

async function servedRoutes(api: Pick<HermesApi, "request">): Promise<string[]> {
  const { paths } = await api.request("GET", ROUTE_LIST_PATH, { schema: routesSchema });
  return Object.entries(paths).flatMap(([path, verbs]) =>
    Object.keys(verbs).map((verb) => `${verb.toUpperCase()} ${path.replace(/\{[^}]*\}/g, "{}")}`),
  );
}

type Missing = Partial<Record<HermesPart, string[]>>;

/** The calls of {@link HERMES_CALLS} that `served` does not hold, by part. */
export function missingCalls(served: ReadonlySet<string>): Missing {
  return Object.fromEntries(
    Object.entries(HERMES_CALLS)
      .map(([part, calls]) => [part, calls.filter((call) => !served.has(call))] as const)
      .filter(([, calls]) => calls.length > 0),
  );
}

export type Compatibility =
  /** Hermes's lists were read: what each part of Novogent calls that this Hermes does not serve. */
  | { checked: true; missing: Missing }
  /** This Hermes gave no list Novogent can read, so nothing is known either way. */
  | { checked: false };

/** Asks the installed Hermes, as it is on disk and as its API host answers now, what it serves. */
export async function checkCompatibility(
  hub: Pick<HermesHub, "api" | "install">,
): Promise<Compatibility> {
  const { agentDir } = hub.install;
  const client = await loadGatewayClient(agentDir).catch(() => null);
  let served: Set<string>;
  // Null when Hermes did not load the plugin; an answer that failed otherwise says nothing of it.
  let plugin: Awaited<ReturnType<typeof readHealth>>;
  try {
    const [methods, routes, health] = await Promise.all([
      servedMethods(agentDir),
      servedRoutes(hub.api),
      readHealth(hub.api),
    ]);
    served = new Set([...methods, ...routes]);
    plugin = health;
  } catch {
    return { checked: false };
  }
  return {
    checked: true,
    missing: {
      ...(client ? {} : { connection: ["GatewayClient"] }),
      ...(plugin ? {} : { plugin: ["GET /api/plugins/novogent/health"] }),
      ...missingCalls(served),
    },
  };
}

import { serve } from "@hono/node-server";
import { PluginRelay } from "@novogent/api/company/callbacks";
import { PEER_CONCURRENCY } from "@novogent/api/company/peer";
import { folder, novogentPlugin, provision, type HermesHub } from "@novogent/hermes";
import { getConnInfo } from "@hono/node-server/conninfo";
import {
  ACTION_ROUTE,
  APPROVAL_ROUTE,
  handlePluginCall,
  openToolChannel,
  type ToolChannel,
  type PluginEndpoint,
  MEMORY_ROUTE,
  REPLY_ROUTE,
  TOOL_ROUTE,
} from "@novogent/api/company/channel";
import { type Context, Hono } from "hono";

type Handler = typeof handlePluginCall;

export function pluginRoutes(app: Hono, options: () => PluginEndpoint) {
  const receive = (c: Context, route: Parameters<Handler>[1]) =>
    handlePluginCall(c.req.raw, route, { ...options(), remote: getConnInfo(c).remote.address });
  app.post(TOOL_ROUTE, (c) => receive(c, { kind: "tool", name: c.req.param("name") }));
  app.post(MEMORY_ROUTE, (c) => receive(c, { kind: "memory", op: c.req.param("op") }));
  app.post(ACTION_ROUTE, (c) => receive(c, { kind: "actions" }));
  app.post(APPROVAL_ROUTE, (c) => receive(c, { kind: "approval" }));
  app.post(REPLY_ROUTE, (c) => receive(c, { kind: "reply" }));
}

export async function verifyCompanion(hub: HermesHub, identity: string, signal: AbortSignal) {
  const discovery = await hub.discover();
  if (discovery.identity !== identity) throw new Error("Hermes identity changed");
  const [health, capabilities] = await Promise.all([
    novogentPlugin.readHealth(hub.api),
    novogentPlugin.readCapabilities(hub.api),
    folder.list(hub.api, ""),
  ]);
  if (
    !health ||
    !capabilities ||
    health.version !== capabilities.version ||
    !["files", "authority", "budget"].every((feature) => capabilities.modules.includes(feature))
  )
    throw new Error("Companion plugin unavailable");
  for (let i = 0; i < discovery.profiles.length; i += 4) {
    signal.throwIfAborted();
    const enabled = await Promise.all(
      discovery.profiles.slice(i, i + 4).map(async ({ profile, proof }) => {
        if (await novogentPlugin.isEnabled(hub, profile.name)) return true;
        signal.throwIfAborted();
        const restored = await provision.finishPlugin(hub, profile.name, proof, async () => {
          signal.throwIfAborted();
          await novogentPlugin.enable(hub, profile.name);
        });
        return restored && novogentPlugin.isEnabled(hub, profile.name);
      }),
    );
    if (!enabled.every(Boolean)) throw new Error("A Bot lacks the companion plugin");
  }
  signal.throwIfAborted();
}

/** The companion's only HTTP surface is a fresh, loopback-only plugin channel. */
export function companionRelay(hub: HermesHub, identity: string) {
  return new PluginRelay(async (forward, signal) => {
    await verifyCompanion(hub, identity, signal);
    const app = new Hono();
    let channel: ToolChannel | null = null;
    pluginRoutes(app, () => ({ channel, forward }));
    const bound = Promise.withResolvers<number>();
    const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 }, (info) =>
      bound.resolve(info.port),
    );
    server.once("error", bound.reject);
    const close = async () => {
      const current = channel;
      channel = null;
      server.close();
      if ("closeAllConnections" in server) server.closeAllConnections();
      await current?.close();
    };
    try {
      const port = await bound.promise;
      signal.throwIfAborted();
      channel = await openToolChannel(hub, { port, companion: identity });
      signal.throwIfAborted();
      if (!channel.holding()) throw new Error("Hermes channel already held");
      return close;
    } catch (error) {
      await close();
      throw error;
    }
  }, PEER_CONCURRENCY);
}

import { serve } from "@hono/node-server";
import { PluginRelay } from "@novogent/api/company/callbacks";
import { PEER_CONCURRENCY } from "@novogent/api/company/peer";
import type { HermesHub } from "@novogent/hermes";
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

/** The companion's only HTTP surface is a fresh, loopback-only plugin channel. */
export function companionRelay(hub: HermesHub, identity: string) {
  return new PluginRelay(async (forward, signal) => {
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

import { existsSync, statSync } from "node:fs";
import { Server } from "node:http";
import { dirname, join } from "node:path";
import { serve, type ServerType } from "@hono/node-server";
import { ORPCError } from "@orpc/server";

import { readAppearance } from "@novogent/api/company/appearance";
import type { WorkspaceManager } from "@novogent/api/context";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { hasAccount } from "@novogent/auth/access";
import { hermesRoot } from "@novogent/hermes/install";
import {
  adoptWorkspaces,
  layoutOf,
  provisionWorkspace,
  readState,
  setupLink,
  workspaceLayout,
  workspaceOrigin,
  workspaceSettings,
  type Layout,
  type WorkspaceEntry,
  type WorkspaceSource,
} from "@novogent/installer";
import { recoverInstalledRestore } from "@novogent/installer/backup";
import { isStartRefused, requireCompanyData } from "@novogent/installer/company-data";

import { workspaceApplication, type WorkspaceApplication } from "./application";
import type { CoercedEnvSchema } from "./env";
import { PEER_PATH } from "./peer-socket";
import { refuse } from "./sockets";

/** The longest `/api/auth` path: better-auth reads one in time that grows with its square. */
const AUTH_PATH_MAX = 512;

type Resolve = (host: string, path: string) => WorkspaceApplication | undefined;

async function listen(port: number, hostname: string | undefined, resolve: Resolve) {
  const ready = Promise.withResolvers<number>();
  const server = serve(
    {
      port,
      hostname,
      fetch(request, bindings) {
        const host = request.headers.get("host")?.toLowerCase();
        const { pathname } = new URL(request.url);
        if (pathname.startsWith("/api/auth/") && pathname.length > AUTH_PATH_MAX)
          return new Response(null, { status: 414 });
        const target = host && resolve(host, pathname);
        if (!target) return new Response(null, { status: 421 });
        return target.fetch(request, bindings);
      },
    },
    (info) => ready.resolve(info.port),
  );
  server.once("error", ready.reject);
  if (server instanceof Server) {
    server.on("upgrade", (request, socket, head) => {
      // Node takes its own listeners off a socket it hands over; an error nobody hears ends the server.
      socket.on("error", () => socket.destroy());
      const host = request.headers.host?.toLowerCase();
      const target = host && resolve(host, request.url ?? "");
      if (!target) return refuse(socket, 421, "Misdirected Request");
      try {
        target.upgrade(request, socket, head);
      } catch {
        socket.destroy();
      }
    });
  }
  return { server, port: await ready.promise };
}

/**
 * The same port on IPv6 loopback. A browser may try `::1` before `127.0.0.1` for `localhost`, so a
 * port left open there lets another account of this computer answer in Novogent's place. A taken
 * port stops the start; a computer without IPv6 has nothing to take.
 */
async function listenOnIPv6Loopback(port: number, resolve: Resolve) {
  try {
    return await listen(port, "::1", resolve);
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    if (code === "EADDRNOTAVAIL" || code === "EAFNOSUPPORT") return null;
    throw error;
  }
}

async function stopListening(server: ServerType) {
  const ended = new Promise<void>((done) => server.close(() => done()));
  if ("closeAllConnections" in server) server.closeAllConnections();
  await Promise.race([ended, new Promise<void>((resolve) => setTimeout(resolve, 5000).unref())]);
}

function runtimeSource(env: CoercedEnvSchema, port: number): WorkspaceSource | undefined {
  const home = env.NOVOGENT_HOME;
  if (!home) return;
  const layout = layoutOf(home);
  const state = readState(layout);
  const runtime = state ?? {
    version: NOVOGENT_VERSION,
    language: "en" as const,
    service: "none" as const,
    node: {
      source: "system" as const,
      version: process.version,
      folder: dirname(process.execPath),
    },
    hermes: {
      mode: "separate" as const,
      bin: env.HERMES_BIN || "hermes",
      agentDir: env.HERMES_AGENT_DIR || "",
      home: null,
      lockDir: null,
      version: null,
    },
  };
  return {
    home,
    port,
    runtime,
    plugin: join(
      existsSync(layout.current) ? layout.current : dirname(env.NOVOGENT_WEB_DIR ?? process.cwd()),
      "hermes-plugin",
    ),
    protectedPaths: [
      env.DATABASE_URL.replace(/^file:/, ""),
      env.NOVOGENT_WORKSPACE || join(home, "workspace"),
      hermesRoot({ home: env.HERMES_HOME }),
      env.HERMES_GATEWAY_LOCK_DIR || layout.hermesLocks,
    ],
  };
}

function browserHosts(env: CoercedEnvSchema) {
  return new Set(
    [
      env.BETTER_AUTH_URL,
      env.CORS_ORIGIN,
      ...(env.TRUSTED_ORIGINS ?? "").split(",").map((value) => value.trim()),
    ]
      .filter((origin) => /^https?:\/\//i.test(origin))
      .map((origin) => new URL(origin).host),
  );
}

function internalRoute(path: string) {
  return (
    path.startsWith("/plugin/") ||
    path.startsWith("/memory-model/") ||
    path === PEER_PATH ||
    path === "/api/health"
  );
}

/** One public listener selects a workspace before any route, session lookup or socket upgrade. */
export async function startWorkspaceServer(env: CoercedEnvSchema) {
  const port = env.PORT ?? 5731;
  const source = runtimeSource(env, port);
  const entries = source ? adoptWorkspaces(source.home, port) : [];
  const mounted = new Map<string, WorkspaceApplication>();
  const targets = new Map<string, WorkspaceApplication>();
  const listeners = new Set<ServerType>();
  let ready = false;
  let creating = false;
  let closing = false;

  async function prepare(record: WorkspaceEntry, layout: Layout, fresh: boolean) {
    if (!source) throw new Error("Missing installation");
    const local = new URL(workspaceOrigin(record.id, port)).host;
    if (targets.has(local)) throw new Error("Duplicate workspace host");
    if (!fresh) {
      await recoverInstalledRestore(layout.home);
      for (const line of requireCompanyData({ home: layout.home, url: `file:${layout.database}` }))
        console.log(`[${record.id}] ${line}`);
      if (!statSync(layout.database).size || !existsSync(layout.hermesHome))
        throw new Error("Workspace data missing");
    }
    const settings = workspaceSettings(layout, record, port);
    if (settings.BETTER_AUTH_SECRET === env.BETTER_AUTH_SECRET)
      throw new Error("Duplicate workspace secret");
    const config: CoercedEnvSchema = {
      ...settings,
      // The proxy in front of this server's one public port also carries every workspace's visitors.
      TRUSTED_PROXIES: [env.TRUSTED_PROXIES, settings.TRUSTED_PROXIES].filter(Boolean).join(","),
      NODE_ENV: env.NODE_ENV,
      NOVOGENT_WEB_DIR: env.NOVOGENT_WEB_DIR,
      NOVOGENT_PHONE_DIR: env.NOVOGENT_PHONE_DIR,
      NOVOGENT_TEMPLATES_DIR: env.NOVOGENT_TEMPLATES_DIR,
      NOVOGENT_MIGRATIONS_DIR: env.NOVOGENT_MIGRATIONS_DIR,
    };
    const external = browserHosts(config);
    external.delete(local);
    for (const other of mounted.values()) {
      if (
        other.env.BETTER_AUTH_SECRET === config.BETTER_AUTH_SECRET ||
        [...browserHosts(other.env)].some((host) => external.has(host))
      )
        throw new Error("Workspace address or secret is already in use");
    }
    const app = await workspaceApplication(config, (line) => console.log(`[${record.id}] ${line}`));
    let callback: ServerType;
    try {
      if (fresh) await readAppearance(app.db, record.name);
      // Hermes and Honcho use loopback without a custom Host header. Their port belongs to one workspace.
      const bound = await listen(record.port, settings.HOST, (host, path) => {
        if (mounted.get(record.id) !== app) return;
        if (host === `127.0.0.1:${record.port}` && internalRoute(path)) return app;
        return external.has(host) ? app : undefined;
      });
      callback = bound.server;
    } catch (error) {
      await app.close();
      throw error;
    }
    const abort = async () => {
      await stopListening(callback);
      await app.close();
    };
    return {
      abort,
      publish() {
        listeners.add(callback);
        mounted.set(record.id, app);
        targets.set(local, app);
        app.start(record.port);
      },
    };
  }

  const manager: WorkspaceManager = {
    list: () => entries.map(({ id, name }) => ({ id, name, available: mounted.has(id) })),
    async create(name, at) {
      if (!source || !ready || closing || creating) throw new ORPCError("CONFLICT");
      creating = true;
      try {
        let pending: Awaited<ReturnType<typeof prepare>> | undefined;
        const entry = await provisionWorkspace(
          source,
          name,
          async (record, layout) => {
            pending = await prepare(record, layout, true);
            if (closing) {
              await pending.abort();
              throw new Error("Server stopping");
            }
            return pending.abort;
          },
          at,
        );
        if (!pending) throw new Error("Workspace not ready");
        entries.push(entry);
        pending.publish();
        return { id: entry.id, name: entry.name, available: true };
      } catch {
        throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Workspace setup failed" });
      } finally {
        creating = false;
      }
    },
    async open(id) {
      const app = mounted.get(id);
      if (!app || id === "main") return null;
      const url = workspaceOrigin(id, port);
      const code = app.env.NOVOGENT_OWNER_CODE;
      return code && !(await hasAccount(app.db)) ? setupLink(url, code) : url;
    },
  };

  const primary = await workspaceApplication(
    env,
    (line) => console.log(line),
    source ? manager : undefined,
  );
  const hosts = browserHosts(env);
  for (const name of ["localhost", "127.0.0.1", "[::1]"]) hosts.add(`${name}:${port}`);
  for (const host of hosts) targets.set(host, primary);
  mounted.set("main", primary);
  const bind = env.HOST || (env.NODE_ENV === "development" ? undefined : "127.0.0.1");
  const dispatch: Resolve = (host, path) =>
    ready || (internalRoute(path) && path !== "/api/health") ? targets.get(host) : undefined;
  const main = await listen(port, bind, dispatch);
  listeners.add(main.server);
  if (bind === "127.0.0.1" || bind === "0.0.0.0") {
    try {
      const second = await listenOnIPv6Loopback(main.port, dispatch);
      if (second) listeners.add(second.server);
    } catch (error) {
      await Promise.all([stopListening(main.server), primary.close()]);
      throw error;
    }
  }
  primary.start(main.port);
  if (source) {
    for (const record of entries) {
      try {
        const layout = workspaceLayout(source.home, record.id, source.protectedPaths);
        const workspace = await prepare(record, layout, false);
        workspace.publish();
      } catch (error) {
        console.error(
          isStartRefused(error)
            ? `Workspace ${record.id} is offline. ${error.message}`
            : `Workspace ${record.id} is offline. Check its files, migrations and ports.`,
        );
      }
    }
  }
  ready = true;
  return {
    port: main.port,
    async close() {
      closing = true;
      await Promise.all([...listeners].map(stopListening));
      await Promise.all([...mounted.values()].map((app) => app.close()));
    },
  };
}

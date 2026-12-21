import { getConnInfo } from "@hono/node-server/conninfo";
import {
  ACTION_ROUTE,
  APPROVAL_ROUTE,
  handleActionRecord,
  handleApprovalRecord,
  handleMemoryCall,
  handleReplyCheck,
  handleToolCall,
  MEMORY_ROUTE,
  REPLY_ROUTE,
  TOOL_ROUTE,
} from "@novogent/api/company/channel";
import { APP_FRAME_ROUTE, frameKeyOf, serveAppFrame } from "@novogent/api/apps/frame";
import { BACKUP_FILE_ROUTE, serveBackup } from "@novogent/api/backups/files";
import { scheduleBackups } from "@novogent/api/backups/job";
import { type CompanyLayer, startCompany } from "@novogent/api/company/start";
import { viewDesk } from "@novogent/api/company/views";
import { keepAwakeDesk } from "@novogent/api/keep-awake";
import { BOT_IMAGE_ROUTE, serveBotImage } from "@novogent/api/bot-image";
import { FOLDER_FILE_ROUTE, serveFolderFile } from "@novogent/api/files/raw";
import {
  handleMemoryModelCall,
  MEMORY_CHAT_ROUTE,
  MEMORY_EMBEDDINGS_ROUTE,
} from "@novogent/api/memory/model";
import { appRouter } from "@novogent/api/routers/index";
import { forwardHook, HOOK_ROUTE } from "@novogent/api/routines/hook-route";
import type { TemplateLinkPayload } from "@novogent/api/schemas/templates";
import { TEMPLATE_ROUTE } from "@novogent/api/templates/link";
import { sharedFiles } from "@novogent/api/templates/shares";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { trustedOriginsFor } from "@novogent/auth";
import { APP_BRIDGE } from "@novogent/core/app-bridge";
import { markdownReport } from "@novogent/core/markdown";
import { applyMigrations, requireCompatibleStore } from "@novogent/db/migrate";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { OpenAPIReferencePlugin } from "@orpc/openapi/plugins";
import { onError, ORPCError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { RPCHandler as SocketRPCHandler } from "@orpc/server/ws";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import { createContext, serverContext } from "./context";
import { liveSocketRoute } from "./live-socket";
import { screenRoute } from "./screen-relay";
import { attachSockets } from "./sockets";
import { voiceRoute } from "./voice-relay";
import { ENV } from "./env.server";
import { startPush } from "./push/start";
import { db, hermes, installations, signIn } from "./services";
import { serveWebApp } from "./web-app";

// An installed server brings its database to the schema it ships with before it answers anyone;
// development applies the schema with `drizzle-kit push` and sets no folder.
if (ENV.NOVOGENT_MIGRATIONS_DIR) await applyMigrations(db, ENV.NOVOGENT_MIGRATIONS_DIR);
else await requireCompatibleStore(db.$client);

const app = new Hono();

// A query can carry a one-time secret, such as a passkey sign-up ticket; the log keeps the path.
app.use(logger((line) => console.log(line.replace(/\?\S*/, ""))));
// Cloudflare, the default remote access, answers with its own HTML page in place of a 502 or 504
// from the server, so a client would lose the error's code; a 503 reaches the client as sent.
app.use(async (c, next) => {
  await next();
  if (c.res.status !== 502 && c.res.status !== 504) return;
  const { body, headers } = c.res;
  c.res = undefined;
  c.res = new Response(body, { status: 503, headers });
});
app.use(
  "/*",
  cors({
    // Browsers send an http(s) origin; the app schemes never reach CORS.
    origin: trustedOriginsFor(ENV).filter((origin) => /^https?:\/\//.test(origin)),
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

app.on(["POST", "GET"], "/api/auth/*", async (c) => signIn.handler(c.req.raw));

// What an installer, a container's health check or a proxy asks to learn the server is up.
app.get("/api/health", (c) => c.json({ ok: true, version: NOVOGENT_VERSION }));

// Novogent's Hermes plugin calls the company tools here; it sits before the session middleware
// because a tool call carries the channel's token, not a person's session.
let company: CompanyLayer | null = null;
app.post(TOOL_ROUTE, (c) =>
  handleToolCall(c.req.raw, {
    name: c.req.param("name"),
    remote: getConnInfo(c).remote.address,
    channel: company?.channel() ?? null,
    server: serverContext,
  }),
);
// Novogent's memory provider calls here around each Bot turn (ADR-026), with the same token.
app.post(MEMORY_ROUTE, (c) =>
  handleMemoryCall(c.req.raw, {
    op: c.req.param("op"),
    remote: getConnInfo(c).remote.address,
    channel: company?.channel() ?? null,
    db,
    hermes,
  }),
);

// The memory service's model calls (ADR-026), with the key Settings, Memory shows the superadmin.
for (const [route, kind] of [
  [MEMORY_CHAT_ROUTE, "chat"],
  [MEMORY_EMBEDDINGS_ROUTE, "embedding"],
] as const) {
  app.post(route, (c) =>
    handleMemoryModelCall(c.req.raw, { kind, remote: getConnInfo(c).remote.address, db, hermes }),
  );
}

// The plugin's hook sends each Bot's tool calls here in batches, with the same token.
app.post(ACTION_ROUTE, (c) =>
  handleActionRecord(c.req.raw, {
    remote: getConnInfo(c).remote.address,
    channel: company?.channel() ?? null,
    db,
  }),
);

// The plugin's hook sends here the patterns a person's `always` approval kept, so it can be taken back.
app.post(APPROVAL_ROUTE, (c) =>
  handleApprovalRecord(c.req.raw, {
    remote: getConnInfo(c).remote.address,
    channel: company?.channel() ?? null,
    db,
  }),
);

// The plugin's hook asks here, before a Bot's turn, how its last reply came out; the chat's Markdown
// is read by core's parser, the one every client draws a reply with.
app.post(REPLY_ROUTE, (c) =>
  handleReplyCheck(c.req.raw, {
    remote: getConnInfo(c).remote.address,
    channel: company?.channel() ?? null,
    hermes,
    markdown: markdownReport,
    viewNamed: (name) => viewDesk(db).versionAt(name, Date.now()),
  }),
);

// A routine's webhook: a service outside the company calls it without a session, and Hermes starts
// the routine only for a call signed with the webhook's secret (ADR-013).
app.post(HOOK_ROUTE, (c) =>
  forwardHook(c.req.raw, { bot: c.req.param("bot"), hook: c.req.param("hook"), hermes }),
);

// A Bot template shared by link, read by another Novogent without a session: the token is the key,
// it reads only what was shared, and a stopped share answers 404 like an unknown one.
app.get(TEMPLATE_ROUTE, async (c) => {
  const files = await sharedFiles(db, c.req.param("token"));
  c.header("cache-control", "no-store");
  if (!files) return c.json({ error: "No such template" }, 404);
  return c.json({ kind: "novogent-template", version: 1, files } satisfies TemplateLinkPayload);
});

// A reader, a player or a download of a working-folder file: plain GET with Range, which an
// <img>, <audio> or <video> element can point at; the session cookie signs it.
app.get(FOLDER_FILE_ROUTE, async (c) => {
  const session = await signIn.getSession(c.req.raw.headers);
  return serveFolderFile(c.req.raw, { signedIn: Boolean(session?.user), hermes });
});

// A backup kept on this server, downloaded by the owner; the session cookie signs it.
app.get(BACKUP_FILE_ROUTE, async (c) => {
  const session = await signIn.getSession(c.req.raw.headers);
  return serveBackup(c.req.param("name"), {
    superadmin: session?.user.superadmin === true,
    installation: ENV.NOVOGENT_HOME,
  });
});

// A company app's built pages (ADR-028), loaded by its sandboxed frame with no cookie: the signed
// grant in the address is the key, and the page reaches the company only through its host.
app.on(["GET", "HEAD"], APP_FRAME_ROUTE, (c) =>
  serveAppFrame(c.req.raw, {
    db,
    key: serverContext.frameKey ?? frameKeyOf(undefined),
    bridge: APP_BRIDGE,
    ancestors: serverContext.trustedOrigins,
  }),
);

// The picture a Bot wears instead of its drawn look, for an <img>; the session cookie signs it.
app.get(BOT_IMAGE_ROUTE, async (c) => {
  const session = await signIn.getSession(c.req.raw.headers);
  return serveBotImage(c.req.raw, {
    signedIn: Boolean(session?.user),
    hermes,
    botId: c.req.param("bot"),
  });
});

/** Logs a failed call. A missing Bot, group or topic is an answer the request line already shows. */
function logFailure(error: unknown): void {
  if (error instanceof ORPCError && error.code === "NOT_FOUND") return;
  console.error(error);
}

export const apiHandler = new OpenAPIHandler(appRouter, {
  plugins: [
    new OpenAPIReferencePlugin({
      schemaConverters: [new ZodToJsonSchemaConverter()],
    }),
  ],
  interceptors: [onError(logFailure)],
});

export const rpcHandler = new RPCHandler(appRouter, {
  // Clients treat a live stream silent for 20 s as dead (LIVE_SILENCE_MS in packages/core).
  eventIteratorKeepAliveInterval: 5_000,
  interceptors: [onError(logFailure)],
});

const liveSocketHandler = new SocketRPCHandler(appRouter, { interceptors: [onError(logFailure)] });

app.use("/*", async (c, next) => {
  const context = await createContext({ context: c });

  const rpcResult = await rpcHandler.handle(c.req.raw, {
    prefix: "/rpc",
    context: context,
  });

  if (rpcResult.matched) {
    return c.newResponse(rpcResult.response.body, rpcResult.response);
  }

  const apiResult = await apiHandler.handle(c.req.raw, {
    prefix: "/api-reference",
    context: context,
  });

  if (apiResult.matched) {
    return c.newResponse(apiResult.response.body, apiResult.response);
  }

  await next();
});

if (ENV.NOVOGENT_WEB_DIR) serveWebApp(app, ENV.NOVOGENT_WEB_DIR);
else app.get("/", (c) => c.text("OK"));

import { serve } from "@hono/node-server";

const server = serve(
  {
    fetch: app.fetch,
    port: ENV.PORT ?? 5731,
    // Every interface in development, so a phone on the LAN reaches the dev server; loopback
    // otherwise, where the tunnel connector runs on the same machine.
    hostname: ENV.HOST || (ENV.NODE_ENV === "development" ? undefined : "127.0.0.1"),
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`);
    // Only a server that holds its port takes the Bots' channel; one that failed to listen would
    // point the plugin away from the server that already runs.
    company = startCompany({
      db,
      hermes,
      port: info.port,
      takeChannel: ENV.NOVOGENT_TAKE_CHANNEL ?? false,
      log: (line) => console.log(line),
    });
  },
);

attachSockets(server, [screenRoute, voiceRoute, liveSocketRoute(liveSocketHandler)]);
void startPush();
// The owner's choice of keeping this computer awake while Bots work.
const awake = keepAwakeDesk(db, hermes, { log: (line) => console.log(line) });
void awake.start().catch((error: unknown) => console.log(`keep awake: ${String(error)}`));
// An installed server backs the installation up on the owner's schedule once they turned backups on.
const stopBackups = ENV.NOVOGENT_HOME
  ? scheduleBackups(ENV.NOVOGENT_HOME, (line) => console.log(line))
  : () => undefined;
// A stop takes no new connection, lets the Bots' channel and Hermes go, then ends the live streams
// the apps hold open, which they reopen on the next server; waiting for them would never end.
async function shutDown(): Promise<void> {
  installations.drain();
  stopBackups();
  awake.stop();
  const closed = new Promise<void>((resolve) => server.close(() => resolve()));
  if ("closeIdleConnections" in server) server.closeIdleConnections();
  await (company?.stop() ?? Promise.resolve()).catch(() => undefined);
  await installations.close().catch(() => undefined);
  if ("closeAllConnections" in server) server.closeAllConnections();
  // A socket the relays upgraded is not the server's to close, so the wait is bounded.
  await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 5_000))]);
  process.exit(0);
}
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void shutDown());

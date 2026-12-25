import { getConnInfo } from "@hono/node-server/conninfo";
import { pluginRoutes } from "./plugin-routes";
import { accessFor } from "@novogent/api/access/access";
import { APP_FRAME_ROUTE, serveAppFrame, workspaceFrameKey } from "@novogent/api/apps/frame";
import { BACKUP_FILE_ROUTE, serveBackup } from "@novogent/api/backups/files";
import { scheduleBackups } from "@novogent/api/backups/job";
import { carryOnDesk } from "@novogent/api/carry-on/start";
import { budgetDesk } from "@novogent/api/company/budget";
import { organizationDesk } from "@novogent/api/company/organization";
import { limitEverySender } from "@novogent/api/company/sender-limits";
import { type CompanyLayer, startCompany } from "@novogent/api/company/start";
import { teamModels } from "@novogent/api/company/team-models";
import { viewDesk } from "@novogent/api/company/views";
import { deviceDesk } from "@novogent/api/devices/desk";
import { laterDesk } from "@novogent/api/later/send";
import { mailDesk } from "@novogent/api/mail/start";
import { keepAwakeDesk } from "@novogent/api/keep-awake";
import { watchStream } from "@novogent/api/live/stream";
import { BOT_IMAGE_ROUTE, serveBotImage } from "@novogent/api/bot-image";
import { FOLDER_ARCHIVE_ROUTE, serveFolderArchive } from "@novogent/api/files/archive";
import { followHandedOver } from "@novogent/api/files/follow-versions";
import { FOLDER_FILE_ROUTE, serveFolderFile } from "@novogent/api/files/raw";
import {
  handleMemoryModelCall,
  MEMORY_CHAT_ROUTE,
  MEMORY_EMBEDDINGS_ROUTE,
} from "@novogent/api/memory/model";
import { appRouter } from "@novogent/api/routers/index";
import { forwardHook, HOOK_ROUTE } from "@novogent/api/routines/hook-route";
import { ARCHIVE_PICKED_MAX } from "@novogent/api/schemas/files";
import { FOLDER_PATH_MAX } from "@novogent/api/schemas/folder-path";
import { TEMPLATE_ROUTE } from "@novogent/api/templates/link";
import { sharedTemplate } from "@novogent/api/templates/shares";
import { followOldGateway } from "@novogent/api/hermes-outlived";
import { followReleases } from "@novogent/api/updates/start";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { trustedOriginsFor } from "@novogent/auth";
import { APP_BRIDGE } from "@novogent/core/app-bridge";
import { markdownReport } from "@novogent/core/markdown";
import { hasAccount } from "@novogent/auth/access";
import { requireCompatibleStore, startMigrations } from "@novogent/db/migrate";
import { markCompanyStarted } from "@novogent/installer/company-data";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { OpenAPIReferencePlugin } from "@orpc/openapi/plugins";
import { onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { RPCHandler as SocketRPCHandler } from "@orpc/server/ws";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import type { WorkspaceManager } from "@novogent/api/context";
import { clientAddress, reachedAddress, trustedProxies } from "./client-address";
import { workspaceContext } from "./context";
import { liveSocketRoute } from "./live-socket";
import {
  bodyMaximum,
  logFailure,
  requestFailure,
  fromOwnPage,
  limitBody,
  loggedAddress,
  SIGNED_OUT_BODY,
} from "./request-gate";
import { screenRoute } from "./screen-relay";
import { socketUpgrade } from "./sockets";
import { voiceRoute } from "./voice-relay";
import type { CoercedEnvSchema } from "./env";
import { startPush } from "./push/start";
import { createServices } from "./services";
import { servePhoneCode } from "./phone-code";
import { serveWebApp } from "./web-app";

/** What a request naming every entry one zip may start from carries at most. */
const ARCHIVE_ASK_BODY = ARCHIVE_PICKED_MAX * FOLDER_PATH_MAX;

/** Logs a stream that breaks off after its call answered. */
const logStream = async ({ next }: { next(): Promise<unknown> }) =>
  watchStream(await next(), logFailure);

/**
 * The procedures as plain JSON calls. Development also serves their reference page, whose script
 * comes from outside and which is generated again for every request.
 */
const apiHandlerFor = (development: boolean) =>
  new OpenAPIHandler(appRouter, {
    plugins: development
      ? [new OpenAPIReferencePlugin({ schemaConverters: [new ZodToJsonSchemaConverter()] })]
      : [],
    interceptors: [onError(requestFailure)],
    clientInterceptors: [logStream],
  });

const rpcHandler = new RPCHandler(appRouter, {
  // Clients treat a live stream silent for 20 s as dead (LIVE_SILENCE_MS in packages/core).
  eventIteratorKeepAliveInterval: 5_000,
  interceptors: [onError(requestFailure)],
  clientInterceptors: [logStream],
});

const liveSocketHandler = new SocketRPCHandler(appRouter, {
  interceptors: [onError(requestFailure)],
  clientInterceptors: [logStream],
});

export async function workspaceApplication(
  ENV: CoercedEnvSchema,
  write: (line: string) => void,
  manager?: WorkspaceManager,
) {
  const services = createServices(ENV, write, () => !manager || manager.list().length > 0);
  const { db, hermes, installations, signIn, log } = services;
  const { serverContext, createContext } = workspaceContext(services);
  try {
    // An installed server brings its database to the schema it ships with before it answers anyone;
    // development applies the schema with `drizzle-kit push` and sets no folder.
    if (ENV.NOVOGENT_MIGRATIONS_DIR) {
      const saved = await startMigrations(db, ENV.NOVOGENT_MIGRATIONS_DIR);
      if (saved) log(`The database as it was before this version is kept at ${saved}`);
    } else await requireCompatibleStore(db.$client);

    // Kept beside the database, so a later start that finds no account knows one is missing.
    let started = !ENV.NOVOGENT_HOME;
    const markStarted = async () => {
      if (started || !ENV.NOVOGENT_HOME || !(await hasAccount(db))) return;
      markCompanyStarted(ENV.NOVOGENT_HOME);
      started = true;
    };
    await markStarted();

    const app = new Hono();
    const development = ENV.NODE_ENV === "development";
    const apiHandler = apiHandlerFor(development);

    app.use(logger((line) => log(loggedAddress(line))));
    // Cloudflare, the default remote access, answers with its own HTML page in place of a 502 or 504
    // from the server, so a client would lose the error's code; a 503 reaches the client as sent.
    app.use(async (c, next) => {
      await next();
      if (c.res.status !== 502 && c.res.status !== 504) return;
      const { body, headers } = c.res;
      c.res = undefined;
      c.res = new Response(body, { status: 503, headers });
    });
    // No other site may draw a Novogent page and steer a click on it. An app's frame is drawn inside
    // the app and names who may in its own policy (packages/api/src/apps/frame.ts).
    app.use(async (c, next) => {
      await next();
      const { headers } = c.res;
      if (!headers.has("x-content-type-options")) c.header("x-content-type-options", "nosniff");
      if (!headers.has("referrer-policy")) c.header("referrer-policy", "same-origin");
      // An iPhone writes every answer that says nothing to its disk, a chat's messages too (ADR-019).
      if (!headers.has("cache-control")) c.header("cache-control", "no-store");
      if (new URL(c.req.raw.url).pathname.startsWith("/app-frame/")) return;
      c.header("x-frame-options", "DENY");
      if (!headers.has("content-security-policy"))
        c.header("content-security-policy", "frame-ancestors 'none'");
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

    const proxies = trustedProxies(ENV.TRUSTED_PROXIES);
    app.use("/api/auth/*", limitBody(SIGNED_OUT_BODY));
    app.on(["POST", "GET"], "/api/auth/*", async (c) => {
      const answer = await signIn.handler(
        c.req.raw,
        clientAddress(c.req.raw.headers, getConnInfo(c).remote.address, proxies),
        reachedAddress(c.env),
      );
      // The account exists by now, so a mark that fails must not turn its answer into an error.
      await markStarted().catch((error: unknown) => log(`company mark: ${String(error)}`));
      return answer;
    });

    // What an installer, a container's health check or a proxy asks to learn the server is up.
    app.get("/api/health", (c) => c.json({ ok: true, version: NOVOGENT_VERSION }));

    // Novogent's Hermes plugin calls the company tools here; it sits before the session middleware
    // because a tool call carries the channel's token, not a person's session.
    let company: CompanyLayer | null = null;
    const plugins = {
      server: serverContext,
      markdown: markdownReport,
      viewNamed: (name: string) => viewDesk(db).versionAt(name, Date.now()),
    };
    pluginRoutes(app, () => ({ channel: company?.channel() ?? null, services: plugins }));

    // The memory service's model calls (ADR-026), with the key Settings, Memory shows the superadmin.
    for (const [route, kind] of [
      [MEMORY_CHAT_ROUTE, "chat"],
      [MEMORY_EMBEDDINGS_ROUTE, "embedding"],
    ] as const) {
      app.post(route, (c) =>
        handleMemoryModelCall(c.req.raw, {
          kind,
          remote: getConnInfo(c).remote.address,
          db,
          hermes,
        }),
      );
    }

    // A routine's webhook: a service outside the company calls it without a session, and Hermes starts
    // the routine only for a call signed with the webhook's secret (ADR-013).
    app.post(HOOK_ROUTE, (c) =>
      forwardHook(c.req.raw, {
        bot: c.req.param("bot"),
        hook: c.req.param("hook"),
        db,
        installations,
        hermes,
      }),
    );

    // A Bot template shared by link, read by another Novogent without a session: the token is the key,
    // it reads only what was shared, and a stopped share answers 404 like an unknown one.
    app.get(TEMPLATE_ROUTE, async (c) => {
      const shared = await sharedTemplate(db, c.req.param("token"));
      c.header("cache-control", "no-store");
      if (!shared) return c.json({ error: "No such template" }, 404);
      return c.json(shared);
    });

    // A reader, a player or a download of a working-folder file: plain GET with Range, which an
    // <img>, <audio> or <video> element can point at; the session cookie signs it.
    app.get(FOLDER_FILE_ROUTE, async (c) => {
      const session = await signIn.getSession(c.req.raw.headers);
      return serveFolderFile(c.req.raw, {
        access: session ? await accessFor(serverContext, session.user.id) : null,
        hermes,
      });
    });

    // A backup kept on this server, downloaded by the owner; the session cookie signs it.
    app.get(BACKUP_FILE_ROUTE, async (c) => {
      const session = await signIn.getSession(c.req.raw.headers);
      return serveBackup(c.req.param("name"), {
        superadmin: session?.user.superadmin === true,
        installation: ENV.NOVOGENT_HOME,
      });
    });

    const pages = new Set([...serverContext.trustedOrigins, new URL(ENV.BETTER_AUTH_URL).origin]);

    // Several entries of the working folder as one zip, streamed; its POST names them.
    app.post(FOLDER_ARCHIVE_ROUTE, async (c) => {
      if (!fromOwnPage(c.req.raw.headers, pages)) return c.text("Forbidden", 403);
      const session = await signIn.getSession(c.req.raw.headers);
      return limitBody(session ? ARCHIVE_ASK_BODY : SIGNED_OUT_BODY)(c, async () => {
        c.res = await serveFolderArchive(c.req.raw, {
          access: session ? await accessFor(serverContext, session.user.id) : null,
          hermes,
        });
      });
    });

    const homeOrigin = (env: unknown) => {
      const reached = reachedAddress(env);
      return reached ? [`http://${reached}`] : [];
    };

    // A company app's built pages (ADR-028), loaded by its sandboxed frame with no cookie: the signed
    // grant in the address is the key, and the page reaches the company only through its host.
    app.on(["GET", "HEAD"], APP_FRAME_ROUTE, (c) =>
      serveAppFrame(c.req.raw, {
        db,
        key: workspaceFrameKey(serverContext),
        bridge: APP_BRIDGE,
        // The phone app frames an app from the server's own address, at home the one it was reached at.
        ancestors: [...pages, ...homeOrigin(c.env)],
      }),
    );

    // The picture a Bot wears instead of its drawn look, for an <img>; the session cookie signs it.
    app.get(BOT_IMAGE_ROUTE, async (c) => {
      const session = await signIn.getSession(c.req.raw.headers);
      return serveBotImage(c.req.raw, {
        access: session ? await accessFor(serverContext, session.user.id) : null,
        installations,
        botId: c.req.param("bot"),
      });
    });

    app.use("/*", async (c, next) => {
      // The address as oRPC matches it, before Hono decodes it.
      const { pathname } = new URL(c.req.raw.url);
      const prefix = (["/rpc", "/api-reference"] as const).find(
        (each) => pathname === each || pathname.startsWith(`${each}/`),
      );
      if (!prefix) return next();
      // Every procedure is a POST; a HEAD would run one without the browser naming its page.
      if (c.req.method !== "POST" && !(development && c.req.method === "GET"))
        return c.text("Method Not Allowed", 405);
      if (!fromOwnPage(c.req.raw.headers, pages)) return c.text("Forbidden", 403);
      const direct =
        manager && localOwnerRequest(c.req.raw.headers, getConnInfo(c).remote.address, ENV);
      const context = await createContext(c, direct ? manager : undefined);
      const maximum = bodyMaximum(pathname.slice(prefix.length), context.session?.user);
      return limitBody(maximum)(c, async () => {
        const result =
          prefix === "/rpc"
            ? await rpcHandler.handle(c.req.raw, { prefix, context })
            : await apiHandler.handle(c.req.raw, { prefix, context });
        if (!result.matched) return next();
        c.res = c.newResponse(result.response.body, result.response);
      });
    });

    servePhoneCode(app, ENV.NOVOGENT_PHONE_DIR || undefined);
    if (ENV.NOVOGENT_WEB_DIR) serveWebApp(app, ENV.NOVOGENT_WEB_DIR);
    else app.get("/", (c) => c.text("OK"));

    const upgrade = socketUpgrade(
      [screenRoute, voiceRoute, liveSocketRoute(liveSocketHandler)],
      plugins,
      signIn,
      ENV.BETTER_AUTH_URL,
      proxies,
    );
    const awake = keepAwakeDesk(db, hermes, { log });
    const carryOn = carryOnDesk({ db, installations, hermes });
    const later = laterDesk(serverContext, log);
    const mail = mailDesk(serverContext, log);
    let push: ReturnType<typeof startPush> | undefined;
    let keepingAwake: Promise<void> | undefined;
    let stopBackups: (() => void) | undefined;
    let stopLimiting: (() => void) | undefined;
    let stopVersions: (() => void) | undefined;
    let stopReleases: (() => void) | undefined;
    let stopRenewing: (() => void) | undefined;

    return {
      env: ENV,
      db,
      fetch: app.fetch,
      upgrade,
      start(port: number) {
        company = startCompany({
          ...serverContext,
          port,
          takeChannel: ENV.NOVOGENT_TAKE_CHANNEL ?? false,
          log,
        });
        stopLimiting = limitEverySender({ db, installations, hermes }, log);
        stopVersions = followHandedOver(serverContext, log);
        push = startPush(services);
        carryOn.start().catch((error: unknown) => log(`carry on: ${String(error)}`));
        mail.start();
        // Messages held for a stopped Bot go once its stop ends, which this desk tells of.
        budgetDesk(serverContext).subscribe(() => later.hurry());
        // A Bot that moves to another team takes that team's model.
        const models = teamModels(serverContext, log);
        organizationDesk(serverContext).subscribe(() => void models.settle());
        // After the notifier, which tells people of a message that could not go.
        void push
          .then(() => later.start())
          .catch((error: unknown) => log(`later: ${String(error)}`));
        keepingAwake = awake.start().catch((error: unknown) => log(`keep awake: ${String(error)}`));
        if (ENV.NOVOGENT_HOME) {
          stopBackups = scheduleBackups(ENV.NOVOGENT_HOME, log, installations);
          stopReleases = followReleases(serverContext, log);
          stopRenewing = followOldGateway(hermes, log);
        }
      },
      async close() {
        installations.drain();
        deviceDesk(db).close();
        carryOn.stop();
        later.stop();
        void mail.stop();
        stopBackups?.();
        stopReleases?.();
        stopRenewing?.();
        stopLimiting?.();
        stopVersions?.();
        const notifier = await push;
        notifier?.stop();
        await Promise.all([keepingAwake, notifier?.idle()]);
        awake.stop();
        await company?.stop().catch(() => undefined);
        await installations.close().catch(() => undefined);
        db.$client.close();
      },
    };
  } catch (error) {
    db.$client.close();
    throw error;
  }
}

function localOwnerRequest(headers: Headers, address: string | undefined, env: CoercedEnvSchema) {
  const port = env.PORT ?? 5731;
  if (address !== "127.0.0.1" && address !== "::1" && address !== "::ffff:127.0.0.1") return false;
  const host = headers.get("host");
  // Vite forwards the browser's Origin but rewrites Host to the API's loopback address.
  const devWeb =
    env.NODE_ENV === "development" && /^http:\/\/localhost:\d+$/.test(env.CORS_ORIGIN)
      ? env.CORS_ORIGIN
      : undefined;
  if (host !== "localhost:" + port && host !== "127.0.0.1:" + port && devWeb !== "http://" + host)
    return false;
  if (
    headers.has("forwarded") ||
    headers.has("x-forwarded-for") ||
    headers.has("x-forwarded-host") ||
    headers.has("x-forwarded-proto") ||
    headers.has("x-real-ip") ||
    headers.has("cf-connecting-ip")
  )
    return false;
  const origin = headers.get("origin");
  return !origin || origin === "http://" + host || origin === devWeb;
}

export type WorkspaceApplication = Awaited<ReturnType<typeof workspaceApplication>>;

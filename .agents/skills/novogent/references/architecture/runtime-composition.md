# Runtime composition

The workspace composes five apps from source packages. Apps own processes and composition; packages own shared meaning. A workspace dependency does not mean a package belongs in every process or bundle.

## Workspace

[pnpm-workspace.yaml](../../../../../pnpm-workspace.yaml) includes `apps/*`, `packages/*` and `tooling/*` and holds the dependency catalog. [package.json](../../../../../package.json) owns the root scripts, the pnpm pin and the Node requirement. [turbo.json](../../../../../turbo.json) defines the tasks: `build` and `check-types` depend on dependency builds, `test` depends on `^build`, `dev` is persistent and uncached, and the `db:*` tasks are interactive. TypeScript settings come from [packages/config](../../../../../packages/config/tsconfig.base.json).

## Package graph

Read from the manifests; `pnpm ctx unit <package>` prints the current record.

| Package or app | Workspace dependencies | Notes |
| --- | --- | --- |
| `server` | api, auth, core, db, hermes, i18n, installer | Hosts the API and every workspace of the installation. `@novogent/hermes` is imported here, in `packages/api`, in `packages/installer` and in `apps/cli` only. |
| `web` | api, avatar, core, i18n, tokens, ui | Imports `@novogent/api` for types and client-safe schemas only. |
| `native` | api, avatar, core, i18n, tokens | `tokens` gives the screens `native.css`, the theme worked out for a phone. |
| `desktop` | api, avatar, core, i18n, installer, tokens | The main process runs the installer for the Novogent on its own computer. |
| `@novogent/cli` | hermes, installer | The `novogent` command. |
| `@novogent/api` | auth, avatar, db, hermes, i18n, installer, memory, tokens | Routers import Hermes types; `schemas/*` import only zod. |
| `@novogent/auth` | db | better-auth with the Drizzle adapter. |
| `@novogent/core` | api, avatar, tokens | Type-only imports of `@novogent/api`, except the zod contracts under `schemas/*`; React is a peer dependency. |
| `@novogent/installer` | auth, db, hermes, i18n | Run by `apps/cli`, the desktop app and the server. |
| `@novogent/avatar` | tokens | The Bot faces. |
| `@novogent/ui` | tokens | Novogent's controls on Base UI (buttons, fields, menus), styled from the tokens. |
| `@novogent/hermes`, `@novogent/db`, `@novogent/i18n`, `@novogent/memory`, `@novogent/tokens` | none | Leaves of the graph. |

`@novogent/api`, `@novogent/auth` and `@novogent/db` export every module through `"./*"`, so a client can reach a server module by path; the `client-bundle-purity` validator is the guard, not the export map.

## Processes

- **Server.** `pnpm dev:server` runs `tsx watch src/index.ts`. `build` compiles `packages/api` and bundles the server with [tsdown](../../../../../apps/server/tsdown.config.ts), inlining every `@novogent/*` package; `start` runs `node dist/index.mjs`. The port comes from `PORT` and defaults to 5731 in [the server entry](../../../../../apps/server/src/index.ts); Novogent's development ports are 5731 to 5740.
- **Web.** `vite dev` on port 5732 ([vite config](../../../../../apps/web/vite.config.ts)). `check-types` also runs a production build.
- **Native.** `pnpm native:ios` and `pnpm native:android` ([native.mts](../../../../../apps/native/scripts/native.mts)) write the native project when its fingerprint changed, build it and open it with Metro.
- **Desktop.** Electron on the built main process and the web app of each company ([desktop architecture](../desktop/architecture.md)).
- **Command.** `novogent` ([apps/cli](../../../../../apps/cli)) runs the installer, and `novogent serve` the server ([operations architecture](../operations/architecture.md)).
- **Hermes gateway.** Not a Novogent process. The first gateway request runs `hermes -p <profile> gateway attach --json --start`, which starts a gateway if none serves the profile; an unmanaged gateway exits by itself when idle ([hermes architecture](../hermes/architecture.md)).
- **Development only.** The fake model (`pnpm dev:fake-model`, 127.0.0.1:5734) and the development Hermes home `.dev/hermes`. The two-home contract reserves `.dev/multi-hermes/second` for a separate execution root under [ADR-009](../../decisions/009-development-against-the-development-hermes.md).

## Server startup

[index.ts](../../../../../apps/server/src/index.ts) starts [workspace-server.ts](../../../../../apps/server/src/workspace-server.ts), which registers the installation's workspaces and hands each request and socket upgrade to the workspace its Host names; an unknown Host answers 421. SIGINT and SIGTERM close the server before the process exits.

Each workspace is one [application.ts](../../../../../apps/server/src/application.ts) with services of its own: [services.ts](../../../../../apps/server/src/services.ts) creates the database client, sign-in and `CompanyHermes`, whose primary hub resolves the install on first use. The application mounts the request logger (paths without their query), the frame headers, CORS for the trusted origins, better-auth on `/api/auth/*`, the routes of the plugin, memory, webhooks, templates, files, backups, company apps and Bot pictures, then one middleware for the oRPC RPC handler at `/rpc` and the OpenAPI handler at `/api-reference`, whose reference page is served in development only. On an installed server the last route serves the web app's files ([web-app.ts](../../../../../apps/server/src/web-app.ts)).

## Generated files

| Output | Generator | Tracked |
| --- | --- | --- |
| `apps/web/src/routeTree.gen.ts` | TanStack Router plugin in the Vite build | No |
| `src/env.ts` in each app and `packages/db` | varlock codegen (`postinstall`, `pnpm env:generate`) from `.env.schema` | No |
| `packages/db/src/schema/auth.ts` | `pnpm auth:generate` from the better-auth configuration | Yes |
| `packages/db/src/migrations/` | `pnpm db:generate` | Yes |
| `apps/web/dev-dist/` | vite-plugin-pwa in development | No |

AGENTS.md "Generate through the owning tool" applies to each.

## Known limits

- Scaffold leftovers remain: `bunfig.toml` files, the server's `compile` script that builds with bun, and Vercel variables in `turbo.json` `globalEnv`. None is part of the Novogent toolchain.
- The native app has its first screen, which finds a workspace by its address; the other screens are the tasks of [the app plan](../../../../../docs/work/plans/2026-12-23-build-the-iphone-ipad-and-android-app-v18o39h1.md).

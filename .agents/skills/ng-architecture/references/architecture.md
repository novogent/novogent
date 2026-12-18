# Runtime composition

The workspace composes three apps from source packages. Apps own processes and composition; packages own shared meaning. A workspace dependency does not mean a package belongs in every process or bundle.

## Workspace

[pnpm-workspace.yaml](../../../../pnpm-workspace.yaml) includes `apps/*`, `packages/*` and `tooling/*` and holds the dependency catalog. [package.json](../../../../package.json) owns the root scripts, the pnpm pin and the Node requirement. [turbo.json](../../../../turbo.json) defines the tasks: `build` and `check-types` depend on dependency builds, `test` depends on `^build`, `dev` is persistent and uncached, and the `db:*` tasks are interactive. TypeScript settings come from [packages/config](../../../../packages/config/tsconfig.base.json).

## Package graph

Read from the manifests; `pnpm ctx unit <package>` prints the current record.

| Package or app                                                           | Workspace dependencies      | Notes                                                                                |
| ------------------------------------------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------ |
| `server`                                                                 | api, auth, db, hermes       | The only process that imports `@novogent/hermes` besides `packages/api`.             |
| `web`                                                                    | api, core, i18n, tokens, ui | Imports `@novogent/api` for types and client-safe schemas only.                      |
| `native`                                                                 | api                         | Does not use core, i18n or tokens yet.                                               |
| `@novogent/api`                                                          | auth, db, hermes            | Routers import Hermes types; `schemas/*` import only zod.                            |
| `@novogent/auth`                                                         | db                          | better-auth with the Drizzle adapter.                                                |
| `@novogent/core`                                                         | api                         | Type-only imports of `schemas/bots` and `routers/index`; React is a peer dependency. |
| `@novogent/ui`                                                           | tokens                      | Novogent's controls on Base UI (buttons, fields, menus), styled from the tokens.     |
| `@novogent/hermes`, `@novogent/db`, `@novogent/i18n`, `@novogent/tokens` | none                        | Leaves of the graph.                                                                 |

`@novogent/api`, `@novogent/auth` and `@novogent/db` export every module through `"./*"`, so a client can reach a server module by path; the `client-bundle-purity` validator is the guard, not the export map.

## Processes

- **Server.** `pnpm dev:server` runs `tsx watch src/index.ts`. `build` compiles `packages/api` and bundles the server with [tsdown](../../../../apps/server/tsdown.config.ts), inlining every `@novogent/*` package; `start` runs `node dist/index.mjs`. The port comes from `PORT` and defaults to 5731 in [the server entry](../../../../apps/server/src/index.ts); Novogent's development ports are 5731 to 5740.
- **Web.** `vite dev` on port 5732 ([vite config](../../../../apps/web/vite.config.ts)). `check-types` also runs a production build.
- **Native.** `expo start --clear`; `ios` and `android` scripts run native builds.
- **Hermes gateway.** Not a Novogent process. The first gateway request runs `hermes -p <profile> gateway attach --json --start`, which starts a gateway if none serves the profile; an unmanaged gateway exits by itself when idle ([ng-hermes architecture](../../ng-hermes/references/architecture.md)).
- **Development only.** The fake model (`pnpm dev:fake-model`, 127.0.0.1:5734) and the development Hermes home `.dev/hermes`.

## Server startup

[services.ts](../../../../apps/server/src/services.ts) creates the database client, better-auth and a lazy Hermes hub: `hermes()` resolves the install on first use and retries after a failure. [index.ts](../../../../apps/server/src/index.ts) mounts, in order: the request logger (paths without their query), CORS for `CORS_ORIGIN`, better-auth on `/api/auth/*`, then one middleware that builds the per-request context and tries the oRPC RPC handler at `/rpc` and the OpenAPI handler with its reference page at `/api-reference`. `GET /` answers `OK`. SIGINT and SIGTERM close every Hermes connection before the server exits.

## Generated files

| Output                                     | Generator                                                               | Tracked |
| ------------------------------------------ | ----------------------------------------------------------------------- | ------- |
| `apps/web/src/routeTree.gen.ts`            | TanStack Router plugin in the Vite build                                | No      |
| `src/env.ts` in each app and `packages/db` | varlock codegen (`postinstall`, `pnpm env:generate`) from `.env.schema` | No      |
| `packages/db/src/schema/auth.ts`           | `pnpm auth:generate` from the better-auth configuration                 | Yes     |
| `packages/db/src/migrations/`              | `pnpm db:generate` (none generated yet)                                 | Yes     |
| `apps/web/dev-dist/`                       | vite-plugin-pwa in development                                          | No      |

AGENTS.md "Generate through the owning tool" applies to each.

## Known limits

- Scaffold leftovers remain: `bunfig.toml` files, the server's `compile` script that builds with bun, and Vercel variables in `turbo.json` `globalEnv`. None is part of the Novogent toolchain.
- `auth:generate` runs `pnpm dlx auth@latest`, an unpinned download of the latest release.
- `packages/hermes` and `packages/api` have no `test` script; their checks are the contract script and the API smoke script against a running development stack.
- The native app is a scaffold (drawer and tabs, health check, sign-in forms); the Novogent screens are phase 0 work.
- The server does not serve the web app's files yet, although plan section 6 places them there.

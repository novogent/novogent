# Workspace

The pnpm workspace globs are `apps/*`, `packages/*` and `tooling/*` ([pnpm-workspace.yaml](../../pnpm-workspace.yaml)); Turborepo runs the per-package tasks ([turbo.json](../../turbo.json)). `pnpm ctx unit <package>` prints a package's current exports, scripts, dependencies and dependents. The [system map](../../.agents/skills/novogent/references/architecture/system-map.md) explains how they connect.

## Apps

| Path                               | Package         | Role                                                                                                                                                          |
| ---------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [apps/server](../../apps/server)   | `server`        | Hono on Node: better-auth, the oRPC API at `/rpc` with its reference at `/api-reference`, and the Hermes hub.                                                 |
| [apps/web](../../apps/web)         | `web`           | React, TanStack Router file routes, Vite, Tailwind, PWA. Sign-in and sign-up, the Bot roster, the Bot chat and the superadmin's invitations.                  |
| [apps/native](../../apps/native)   | `native`        | Expo and React Native with Uniwind for iOS, iPadOS and Android. Scaffold screens; the Novogent screens are phase 0 work.                                      |
| [apps/desktop](../../apps/desktop) | `desktop`       | Electron shell around the company's Novogent web app: address page, tray with what waits, badge, notes, quick chat, `novogent://` links.                      |
| [apps/cli](../../apps/cli)         | `@novogent/cli` | The `novogent` command: runs the installer (`packages/installer`) in a terminal and the server (`serve`); `pnpm novogent:pack` builds the `novogent` package. |

## Packages

| Path                                           | Package               | Role                                                                                                                                                                               |
| ---------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [packages/api](../../packages/api)             | `@novogent/api`       | oRPC routers and zod schemas: the one API every client uses.                                                                                                                       |
| [packages/auth](../../packages/auth)           | `@novogent/auth`      | better-auth configuration, the invite-only sign-up rules and the invitation records.                                                                                               |
| [packages/db](../../packages/db)               | `@novogent/db`        | Drizzle schema and migrations on SQLite through libSQL; `@novogent/db/testing` gives package tests a fresh database.                                                               |
| [packages/hermes](../../packages/hermes)       | `@novogent/hermes`    | The server's Hermes connection: loads the installed Hermes's gateway client at runtime; `BotConnection`, `HermesHub`. Server only.                                                 |
| [packages/core](../../packages/core)           | `@novogent/core`      | Client logic shared by web, native and desktop: the chat reducer and `useBotChat`. No platform imports.                                                                            |
| [packages/i18n](../../packages/i18n)           | `@novogent/i18n`      | i18next setup and the Turkish and English catalogs.                                                                                                                                |
| [packages/tokens](../../packages/tokens)       | `@novogent/tokens`    | Design tokens as `--ng-*` custom properties and TypeScript values, including the Bot hues and the two densities.                                                                   |
| [packages/memory](../../packages/memory)       | `@novogent/memory`    | Memory on Honcho (ADR-026): its own Honcho client, memory naming, recall in a token budget, memory writes. Server only.                                                            |
| [packages/installer](../../packages/installer) | `@novogent/installer` | The installer: machine, Hermes and Node checks, `onboard`, the user service, remote access, update, rollback and removal, behind a `Ui` the command and the desktop app implement. |
| [packages/avatar](../../packages/avatar)       | `@novogent/avatar`    | The Bot avatars: bodies, eyes and worn parts, where each sits on a body, and the look a Bot gets from its id.                                                                      |
| [packages/ui](../../packages/ui)               | `@novogent/ui`        | Web components on the tokens.                                                                                                                                                      |
| [packages/config](../../packages/config)       | `@novogent/config`    | Shared TypeScript configuration.                                                                                                                                                   |
| [hermes-plugin](../../hermes-plugin)           | none (Python)         | Novogent's Hermes plugin: routes under `/api/plugins/novogent/` on the Hermes API host and their tests; `pnpm hermes:plugin`.                                                      |
| [templates](../../templates)                   | none (JSON, Markdown) | The ready-made companies, Bots and views, read by `packages/api` and packaged with the server ([how to write one](../../templates/README.md)).                                     |

## Tooling

| Path                                       | Package              | Role                                                                                                   |
| ------------------------------------------ | -------------------- | ------------------------------------------------------------------------------------------------------ |
| [tooling/scripts](../../tooling/scripts)   | `@novogent/scripts`  | Claude Code hooks, `heavy-lock`, repository checks, the work engine, evals and the `pnpm run ci` gate. |
| [tooling/validate](../../tooling/validate) | `@novogent/validate` | The architecture validator behind `pnpm validate`.                                                     |
| [tooling/context](../../tooling/context)   | `@novogent/context`  | The knowledge index behind `pnpm ctx` and its MCP server.                                              |
| [tooling/e2e](../../tooling/e2e)           | `@novogent/e2e`      | Browser smoke specs and performance budgets behind `pnpm smoke` and `pnpm perf`.                       |
| [scripts/](../../scripts)                  | none                 | The development helpers in `scripts/dev/` and the data of demo companies in `scripts/dev/demo/`.       |
| [turbo/generators](../../turbo/generators) | none                 | `pnpm gen` templates for new workspace packages.                                                       |

## Planned

These do not exist yet: `packages/ui-native` (native components on the tokens).

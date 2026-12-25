# System map

Novogent separates the engine, the server and the clients. Hermes Agent owns capabilities: Bots, their chats, memory, routines, groups and tools. The Novogent server owns identity, the one API every client uses, Novogent's own records and the only connection to Hermes. Clients compose screens over that API and share their logic through `packages/core`.

## Map

```text
Company owner, team members                                       Bots
        |                                                           |
  web and PWA      iPhone, iPad, Android     desktop (Electron)     |
  apps/web         apps/native               apps/desktop           |
        \______________ oRPC over HTTP(S), /rpc ______/             |
                               |                                    |
            Novogent server: apps/server (Hono on Node)              |
   better-auth (packages/auth)    oRPC routers (packages/api)       |
   SQLite via Drizzle (packages/db)    Hermes hub (packages/hermes) |
                               |                                    |
               127.0.0.1 only: hermes gateway attach, WebSocket     |
                               v                                    |
            Hermes Agent on the same machine  <---------------------+
   gateway: profiles, sessions, prompts, cron, groups, Kanban
   API host (hermes serve), catalog plugins, novogent plugin (/api/plugins/novogent)
                               |
            the company's working folder (NOVOGENT_WORKSPACE)
```

This is a logical map. The diagram shows the initial local home. A server hosts one or more workspaces. Each can enroll several homes with independent gateways. Only the server authenticates and routes to them ([ADR-005](../../decisions/005-self-hosted-installation-per-company.md)); a person reaches it only through the apps ([ADR-013](../../decisions/013-remote-access-through-the-apps.md)). Every client shares `packages/core`, `packages/i18n` and `packages/tokens`; web primitives live in `packages/ui`, native primitives in the planned `packages/ui-native`.

## Domain architecture references

| Reference | Responsibility |
| --- | --- |
| [Runtime composition](runtime-composition.md) | Workspace, package graph, processes, server startup and generated files |
| [Hermes connection](../hermes/architecture.md) | Install discovery, gateway attach and tickets, Bot Chat, events, the development Hermes |
| [API](../api/architecture.md) | oRPC procedures, zod schemas, event streams, the server mount and typed clients |
| [Data](../data/architecture.md) | SQLite through libSQL and Drizzle, better-auth tables, migrations, the company records |
| [Security](../security/architecture.md) | Trust boundaries, sessions, secrets, tickets, Bot authority on the host, remote access |
| [Web interface](../web-ui/architecture.md) | Web composition, routes, tokens, the Bot face, translations, packages/ui and the PWA |
| [Native apps](../mobile/architecture.md) | The Expo app, Uniwind, native transport and session storage, planned push and extensions |
| [Desktop](../desktop/architecture.md) | The Electron shell around the web app |
| [Operations](../operations/architecture.md) | The installer, updates, signed releases and remote access setup; the Hermes versions Novogent works with; license |

## Current and planned owners

| Path | State | Owner |
| --- | --- | --- |
| `apps/server` | Current | [api](../api.md), [hermes](../hermes.md) |
| `apps/web` | Current | [web-ui](../web-ui.md) |
| `apps/native` | Current; scaffold screens only | [mobile](../mobile.md) |
| `apps/desktop` | Current; Linux, macOS verified | [desktop](../desktop.md) |
| `apps/relay` | Current; run by the publisher, not by installations | [mobile](../mobile.md), ADR-018 |
| `apps/cli` | Current; Linux, macOS verified | [operations](../operations.md) |
| `packages/installer` | Current; Linux, macOS verified | [operations](../operations.md) |
| `packages/api` | Current | [api](../api.md) |
| `packages/auth` | Current | [security](../security.md) |
| `packages/db` | Current | [data](../data.md) |
| `packages/hermes` | Current | [hermes](../hermes.md) |
| `packages/memory` | Current | [hermes](../hermes.md), ADR-026 |
| `packages/core` | Current | [api](../api.md) for its contract use, [web-ui](../web-ui.md) and [mobile](../mobile.md) for its consumers |
| `packages/i18n`, `packages/tokens`, `packages/ui` | Current | [web-ui](../web-ui.md) |
| `packages/avatar` | Current | [web-ui](../web-ui.md) |
| `packages/ui-native` | Planned | [mobile](../mobile.md) |
| `hermes-plugin/` | Current (Python) | [hermes](../hermes.md) |
| `templates/` (ready-made companies, Bots and views) | Current | [its README](../../../../../templates/README.md), [ADR-027](../../decisions/027-templates-as-files-adapted-by-the-main-bot.md) |
| `packages/config` | Current | [architecture](../architecture.md) |
| `novogent` on npm (`npx novogent onboard`) | Planned, phase 7; the installer itself is `packages/installer` | [operations](../operations.md) |

The [workspace reference](../../../../../docs/reference/workspace.md) lists each package with its manifest. Plan section 6.1 names the planned additions; a name in the plan is not proof that the owner exists.

## Ownership rules and current behavior

[AGENTS.md](../../../../../AGENTS.md) and the accepted [architecture decisions](../../../../README.md#architecture-decisions) govern changes. Each area's `architecture.md` explains current connections and links implementation sources; the area reference above it owns the construction, diagnosis and verification procedure.

Capabilities come from Hermes first ([ADR-006](../../decisions/006-hermes-first-for-capabilities.md)). A screen that shows a Hermes capability still belongs to Novogent ([ADR-001](../../decisions/001-novogent-is-the-only-interface.md)). The `hermes-server-only` validator refuses `@novogent/hermes` outside the server, `packages/api`, `packages/installer` and `apps/cli`, the `core-platform-free` validator keeps platform imports out of `packages/core`, and the `client-bundle-purity` validator keeps server-only imports out of clients.

## Reading implementation evidence

Each domain architecture reference names the limits that change its explanation. A record may be Accepted while its implementation is partial or missing: the decision catalog owns the status and each record's Implementation section owns the gap. The [verification reference](../../../../../docs/reference/verification.md) names the available checks and what they do not prove.

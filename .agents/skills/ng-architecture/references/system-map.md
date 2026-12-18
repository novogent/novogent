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

This is a logical map. One server is one company and one Hermes home ([ADR-005](../decisions/005-self-hosted-installation-per-company.md)); a person reaches it only through the apps ([ADR-013](../../ng-security/decisions/013-remote-access-through-the-apps.md)). Every client shares `packages/core`, `packages/i18n` and `packages/tokens`; web primitives live in `packages/ui`, native primitives in the planned `packages/ui-native`.

## Domain architecture references

| Reference                                                       | Responsibility                                                                                          |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [Runtime composition](architecture.md)                          | Workspace, package graph, processes, server startup and generated files                                 |
| [Hermes connection](../../ng-hermes/references/architecture.md) | Install discovery, gateway attach and tickets, Bot Chat, events, the development Hermes                 |
| [API](../../ng-api/references/architecture.md)                  | oRPC procedures, zod schemas, event streams, the server mount and typed clients                         |
| [Data](../../ng-data/references/architecture.md)                | SQLite through libSQL and Drizzle, better-auth tables, migrations, planned company records              |
| [Security](../../ng-security/references/architecture.md)        | Trust boundaries, sessions, secrets, tickets, Bot authority on the host, remote access                  |
| [Web interface](../../ng-web-ui/references/architecture.md)     | Web composition, routes, tokens, the Bot face, translations, packages/ui and the PWA                    |
| [Native apps](../../ng-mobile/references/architecture.md)       | The Expo app, Uniwind, native transport and session storage, planned push and extensions                |
| [Desktop](../../ng-desktop/references/architecture.md)          | The Electron shell around the web app                                                                   |
| [Operations](../../ng-operations/references/architecture.md)    | The installer, updates and remote access setup; planned Hermes compatibility table and release; license |

## Current and planned owners

| Path                                              | State                          | Owner skill                                                                                                                                             |
| ------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/server`                                     | Current                        | [ng-api](../../ng-api/SKILL.md), [ng-hermes](../../ng-hermes/SKILL.md)                                                                                  |
| `apps/web`                                        | Current                        | [ng-web-ui](../../ng-web-ui/SKILL.md)                                                                                                                   |
| `apps/native`                                     | Current; scaffold screens only | [ng-mobile](../../ng-mobile/SKILL.md)                                                                                                                   |
| `apps/desktop`                                    | Current; Linux runtime only    | [ng-desktop](../../ng-desktop/SKILL.md)                                                                                                                 |
| `apps/cli`                                        | Current; Linux verified        | [ng-operations](../../ng-operations/SKILL.md)                                                                                                           |
| `packages/installer`                              | Current; Linux verified        | [ng-operations](../../ng-operations/SKILL.md)                                                                                                           |
| `packages/api`                                    | Current                        | [ng-api](../../ng-api/SKILL.md)                                                                                                                         |
| `packages/auth`                                   | Current                        | [ng-security](../../ng-security/SKILL.md)                                                                                                               |
| `packages/db`                                     | Current                        | [ng-data](../../ng-data/SKILL.md)                                                                                                                       |
| `packages/hermes`                                 | Current                        | [ng-hermes](../../ng-hermes/SKILL.md)                                                                                                                   |
| `packages/memory`                                 | Current                        | [ng-hermes](../../ng-hermes/SKILL.md), ADR-026                                                                                                          |
| `packages/core`                                   | Current                        | [ng-api](../../ng-api/SKILL.md) for its contract use, [ng-web-ui](../../ng-web-ui/SKILL.md) and [ng-mobile](../../ng-mobile/SKILL.md) for its consumers |
| `packages/i18n`, `packages/tokens`, `packages/ui` | Current                        | [ng-web-ui](../../ng-web-ui/SKILL.md)                                                                                                                   |
| `packages/avatar`                                 | Current                        | [ng-web-ui](../../ng-web-ui/SKILL.md)                                                                                                                   |
| `packages/ui-native`                              | Planned                        | [ng-mobile](../../ng-mobile/SKILL.md)                                                                                                                   |
| `hermes-plugin/`                                  | Current (Python); skeleton     | [ng-hermes](../../ng-hermes/SKILL.md)                                                                                                                   |
| `packages/config`                                 | Current                        | [ng-architecture](../SKILL.md)                                                                                                                          |
| installer (`npx novogent onboard`)                | Planned, phase 4 and 7         | [ng-operations](../../ng-operations/SKILL.md)                                                                                                           |

The [workspace reference](../../../../docs/reference/workspace.md) lists each package with its manifest. Plan section 6.1 names the planned additions; a name in the plan is not proof that the owner exists.

## Ownership rules and current behavior

[AGENTS.md](../../../../AGENTS.md) and the accepted [architecture decisions](../../../README.md#architecture-decisions) govern changes. Each domain skill keeps a `references/architecture.md` that explains current connections and links implementation sources; the skill's `SKILL.md` owns the construction, diagnosis and verification procedure.

Capabilities come from Hermes first ([ADR-006](../../ng-hermes/decisions/006-hermes-first-for-capabilities.md)). A screen that shows a Hermes capability still belongs to Novogent ([ADR-001](../decisions/001-novogent-is-the-only-interface.md)). The `hermes-server-only` validator refuses `@novogent/hermes` outside the server and `packages/api`, the `core-platform-free` validator keeps platform imports out of `packages/core`, and the `client-bundle-purity` validator keeps server-only imports out of clients.

## Reading implementation evidence

Each domain architecture reference names the limits that change its explanation. A record may be Accepted while its implementation is partial or missing: the decision catalog owns the status and each record's Implementation section owns the gap. The [verification reference](../../../../docs/reference/verification.md) names the available checks and what they do not prove.

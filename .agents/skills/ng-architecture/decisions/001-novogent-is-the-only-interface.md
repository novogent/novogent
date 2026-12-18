# ADR-001: Novogent is the only interface

> Status: Accepted
> Date: 2026-11-27
> Basis: Every screen a person sees is Novogent's own, and Hermes is the engine behind it.
> Evidence: Source review

## Context

Hermes ships its own interfaces: a dashboard, a desktop app with Bot Mode and a terminal UI. Novogent's purpose is an easy, Bot-centred interface for running a company, the same on phone, web and desktop. Reusing a Hermes screen would split the product into two visual languages, expose technical vocabulary on main screens and bypass Novogent's sign-in, audit and notification rules. Hermes-first still applies to capabilities ([ADR-006](../../ng-hermes/decisions/006-hermes-first-for-capabilities.md)).

## Decision

Every screen a person sees is Novogent's own, built in `apps/web`, `apps/native` and the planned `apps/desktop` on Novogent's design system.

- Never use, embed, frame, deep-link or redirect to the Hermes dashboard or desktop app as a user interface.
- The Hermes dashboard runs only on 127.0.0.1 as an API host behind the Novogent server. The server calls its API and its plugin routes (`/api/plugins/novogent/*` for Novogent's Hermes plugin) and exposes results through its own oRPC API.
- A Hermes capability reaches people through a Novogent procedure and a Novogent screen, in Novogent's words.
- When Novogent cannot yet show a Hermes capability that changes a feature's meaning, the interface declares it unsupported; it does not send the person to a Hermes screen.

## Alternatives and consequences

| Option                                       | Benefit                                            | Cost or reason not selected                                                                |
| -------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Novogent screens over Hermes APIs (selected) | One product language, one sign-in, every platform. | Each Hermes capability needs a Novogent procedure and screens on every platform.           |
| Embed dashboard pages for advanced features  | Faster coverage of Hermes features.                | Second design language, Hermes vocabulary, no Novogent identity or audit on those actions. |
| Ship the Hermes desktop app beside Novogent  | No desktop work.                                   | Two products for one company; phones are not covered.                                      |

## Implementation and evidence

The [server](../../../../apps/server/src/index.ts) exposes only Novogent routes. [packages/hermes](../../../../packages/hermes/src/connection.ts) talks to the gateway over the attach socket, and [its API host](../../../../packages/hermes/src/api.ts) starts its own headless `hermes serve` on 127.0.0.1 (a port the OS picks, `--isolated`) with a session token minted per server run, so only the Novogent server can call the Hermes HTTP API and no Hermes page is ever served to a person. The [web routes](../../../../apps/web/src/routes/) render Novogent screens only. No code links a Hermes interface. Running the API host as a service on an installation, rather than as the server's child, is installer work ([ng-operations](../../ng-operations/SKILL.md)) and is not implemented.

## Verification

Search changed client code and copy for links to Hermes interfaces or dashboard ports. A feature backed by Hermes is reached through its Novogent route in a `pnpm smoke` spec. On an installation, the dashboard port must refuse a connection from another host.

## Revisit conditions

Revisit only if the maintainer decides Novogent should ship a Hermes interface, which would also change the product's design principles.

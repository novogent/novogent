# ADR-003: One TypeScript workspace with explicit runtime composition

> Status: Accepted
> Date: 2026-12-20
> Basis: Novogent is its own application in a TypeScript monorepo, chosen for quality over cost.
> Evidence: Source review

## Context

Novogent has four clients (web, iOS and iPadOS, Android, desktop), a server and shared contracts, all written by agents. Contracts must change with every caller in one step, and a package that one process needs must not leak into another process or into a browser or phone bundle. The selection criterion is quality, not cost.

## Decision

- One server process shares the API definitions and builds a separate set of services for each workspace ([ADR-005](005-self-hosted-installation-per-company.md)). A host running Hermes may need a local server component for typed operations under ADR-007. It never starts another company database, sign-in authority, or company scheduler.

Keep one pnpm workspace in TypeScript with Turborepo task orchestration. Manifests and the workspace catalog are the authority for package names, dependencies, runtimes and versions.

- Apps own processes and composition: `apps/server`, `apps/web`, `apps/native` and the planned `apps/desktop`. Packages own shared meaning: `api`, `auth`, `db`, `hermes`, `core`, `i18n`, `tokens`, `ui`, the planned `ui-native`, and `config`. Novogent's Hermes plugin is Python in `hermes-plugin/`, the one non-TypeScript owner.
- Import through declared package exports. Server-only packages (`hermes`, `db`, `auth`) never reach a client bundle; clients import `@novogent/api` types and client-safe schemas only.
- Generate the route tree, environment modules, the better-auth schema, migrations and the lockfile through their tools.
- Task dependencies, inputs and outputs reflect the actual operation. Task existence is not authorization to start, build or publish.
- Tooling (`oxlint`, `oxfmt`, varlock, `node --test`) is chosen per package in its manifest; repository tooling lives in `tooling/*`.

## Alternatives and consequences

| Option                              | Benefit                                                           | Cost or reason not selected                                    |
| ----------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------- |
| One TypeScript workspace (selected) | Contract changes reach every client in one change; one toolchain. | Needs dependency and bundle discipline.                        |
| Separate repositories per client    | Independent releases.                                             | Version coordination of the one API across four clients.       |
| Native Swift and Kotlin apps        | Full platform control.                                            | Three codebases for the same screens; shared logic duplicated. |

## Implementation and evidence

[services.ts](../../../../apps/server/src/services.ts) creates one company registry and its local hub. Each [companion](../../../../apps/server/src/companion-link.ts) opens its own hub beside Hermes and connects to the company server.

[package.json](../../../../package.json), [pnpm-workspace.yaml](../../../../pnpm-workspace.yaml) and [turbo.json](../../../../turbo.json) define the selection; [runtime composition](../references/architecture/runtime-composition.md) describes the current graph and processes. `apps/desktop`, `packages/ui-native` and `hermes-plugin/` do not exist yet. The `hermes-server-only`, `core-platform-free` and `client-bundle-purity` validators are the mechanical guards on the import boundaries.

## Verification

Check that a second home starts no second company service and that each host loads its own client.

Check changed exports against actual imports and every client's typecheck (`pnpm --filter <package> check-types`). A server-only import added to a client must fail `pnpm validate`. `pnpm run ci` is the full local gate.

## Revisit conditions

Revisit packaging when measured build or release coupling requires it, keeping one semantic owner per contract.

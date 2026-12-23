# ADR-009: Development against the development Hermes and the fake model

> Status: Accepted
> Date: 2026-12-20
> Basis: Development and Hermes updates are checked against a development Hermes; AGENTS.md "Never develop against a Hermes that runs a real company".
> Evidence: Source review

## Context

The maintainer's machine also runs Hermes homes for real work, and the Hermes installation is shared between homes. A development turn against a real home would run a real Bot with real tools, memory and credentials and could spend money on a paid model. Tests and screenshots also need predictable replies.

## Decision

- The primary test root is `.dev/hermes` with `.dev/locks` and the managed `.dev/workspace` link. The two-home contract also uses `.dev/multi-hermes/second/{hermes,locks,workspace}`. Each workspace links to its own development directory outside repositories. Keep these homes separate from the independent demo companies under `.dev/companies`.
- Both test roots use `ada`, `bora`, and the fake model at `127.0.0.1:5734`. Keep API hosts, listener ports, plugin channels, and gateway registries separate. Never update their shared Hermes binary during tests.
- Before any Hermes action, check the exact allowlisted root and lock paths, resolved workspace target, and fake provider. Refuse missing, aliased, escaped, or shared locations. The single-home contract still accepts only its original root. A second process on one machine cannot prove a remote transport.
- A production Hermes home is never pointed at, started, stopped or restarted from this repository.
- Bot Chats open with the working path of their own development root.
- The isolated smoke stack runs its specs in workspaces of its own (`.dev/companies/smoke-<n>`), each a development home from the same setup script with its own fake model.

## Alternatives and consequences

| Option                                  | Benefit                                                         | Cost or reason not selected                                                 |
| --------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Separate home and fake model (selected) | No real Bot, data or spend is touched; replies are predictable. | Model behavior and real tool use are not exercised.                         |
| A real home with a cheap model          | Closer to production.                                           | Real company data and tools; paid calls.                                    |
| Mock the gateway in tests               | Fast.                                                           | Does not exercise the installed protocol; ADR-007 requires the real client. |

## Implementation and evidence

[setup-hermes.mjs](../../../../scripts/dev/setup-hermes.mjs) creates the home, model configuration and profiles; [fake-model.mjs](../../../../scripts/dev/fake-model.mjs) serves fixed replies; `.dev/` is gitignored. The [single-home contract](../../../../packages/hermes/scripts/contract.ts) checks its configured home. The [two-home contract](../../../../packages/hermes/scripts/two-homes.ts) uses both guarded roots and compares the gateway identity with the API response.

The [two-home smoke test](../../../../tooling/e2e/specs/multi/company.spec.ts) pairs a [companion](../../../../apps/server/scripts/smoke-companion.ts) with a disposable company over loopback. Run `pnpm smoke --config multi.config.ts --evidence` with the second root free. This verifies separate homes on one machine. Transport between physical computers still needs a separate run.

## Verification

A mismatched root, a symlink outside the approved home, a shared lock directory, or a non-test model must fail before attach. Check two distinguishable responses and interrupt one connection while the other completes.

`pnpm hermes:contract` prints the development Bots and a `Fake reply:` text. A run with `HERMES_HOME` unset or pointing anywhere but `.dev/hermes` is refused by the guard in `packages/hermes/scripts/contract.ts`.

## Revisit conditions

Revisit when contract checks need real model behavior, which would require the maintainer's authorization for paid calls and a separate, disposable home.

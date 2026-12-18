# ADR-009: Development against the development Hermes and the fake model

> Status: Accepted
> Date: 2026-11-28
> Basis: Development and Hermes updates are checked against a development Hermes; AGENTS.md "Never develop against a Hermes that runs a real company".
> Evidence: Source review

## Context

The maintainer's machine also runs Hermes homes for real work, and the Hermes installation is shared between homes. A development turn against a real home would run a real Bot with real tools, memory and credentials and could spend money on a paid model. Tests and screenshots also need predictable replies.

## Decision

- Development, tests, contract checks and UI evidence use the development Hermes home `.dev/hermes` created by `pnpm dev:setup-hermes`, with the Bots `ada` and `bora`, and the fake OpenAI-compatible model from `pnpm dev:fake-model` on 127.0.0.1:5734.
- Every command that reaches Hermes sets `HERMES_HOME` to the development home explicitly; a missing or different value stops the work before any turn, cron job, profile change or gateway start.
- A production Hermes home is never pointed at, started, stopped or restarted from this repository.
- Bot Chats created during development start in `.dev/workspace` (`NOVOGENT_WORKSPACE`).
- The isolated smoke stack uses the same home and model through its own processes.

## Alternatives and consequences

| Option                                  | Benefit                                                         | Cost or reason not selected                                                 |
| --------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Separate home and fake model (selected) | No real Bot, data or spend is touched; replies are predictable. | Model behavior and real tool use are not exercised.                         |
| A real home with a cheap model          | Closer to production.                                           | Real company data and tools; paid calls.                                    |
| Mock the gateway in tests               | Fast.                                                           | Does not exercise the installed protocol; ADR-007 requires the real client. |

## Implementation and evidence

[setup-hermes.mjs](../../../../scripts/dev/setup-hermes.mjs) creates the home, model configuration and profiles; [fake-model.mjs](../../../../scripts/dev/fake-model.mjs) serves fixed replies; `.dev/` is gitignored. The [contract script](../../../../packages/hermes/scripts/contract.ts) and the [API smoke script](../../../../packages/api/scripts/smoke.ts) say they run against the development Hermes, but neither selects or checks it: the contract script reads `HERMES_HOME` from the environment, so `pnpm hermes:contract` without the variable uses Hermes's default home, and the smoke script uses whatever home the running server was configured with. A guard that refuses a non-development home in these scripts is missing.

## Verification

`pnpm hermes:contract` prints the development Bots and a `Fake reply:` text. A run with `HERMES_HOME` unset or pointing anywhere but `.dev/hermes` is refused by the guard in `packages/hermes/scripts/contract.ts`.

## Revisit conditions

Revisit when contract checks need real model behavior, which would require the maintainer's authorization for paid calls and a separate, disposable home.

# ADR-006: Hermes first for capabilities

> Status: Accepted
> Date: 2026-11-27
> Basis: Hermes comes first at the capability layer: Hermes is the engine, and every Hermes feature is used.
> Evidence: Source review

## Context

Hermes already provides the agent engine and much of what a company of Bots needs: profiles, persistent chats, memory, skills, routines, group chats, Kanban, tools, vault and plugins. Novogent's difference is being Hermes's own company interface and using all of it. Every capability Novogent writes itself is code to maintain on four clients and a source of drift from Hermes.

## Decision

Before building a capability, check the rungs in this order and use the first that works:

1. a Hermes API or feature;
2. a Hermes catalog plugin, read before use and pinned;
3. Novogent's own Hermes plugin (`hermes-plugin/`, Python);
4. the Novogent server;
5. `packages/core`;
6. platform code.

- Novogent never reimplements what Hermes does. When Hermes later ships something Novogent wrote, Novogent's copy is deleted with its callers.
- The commit message names the rung that was checked and its evidence.
- The rule is for capabilities. Every screen stays Novogent's ([ADR-001](../../ng-architecture/decisions/001-novogent-is-the-only-interface.md)).
- Plugins and dependencies follow the selection rule in plan section 2: read the code and what it accesses, check maintenance and license, pin the version or commit, commit with the reason.

## Alternatives and consequences

| Option                                      | Benefit                                                   | Cost or reason not selected                                                                   |
| ------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Ladder with Hermes first (selected)         | Least Novogent code; new Hermes features arrive for free. | Novogent depends on one engine and must track its releases.                                   |
| An engine-neutral layer over several agents | Could switch engines.                                     | Lowest common denominator; loses Hermes-specific features, which is the product's difference. |
| Build capabilities in Novogent              | Full control.                                             | Duplicates Hermes and drifts from it.                                                         |

The single-engine dependency is a named risk in plan section 14; its mitigations are Hermes's own client ([ADR-007](007-server-only-connection-through-the-installed-gateway-client.md)), the contract check and the weekly radar.

## Implementation and evidence

The first capability built on the ladder is the Bot list and Bot Chat: [connection.ts](../../../../packages/hermes/src/connection.ts) uses `profiles.list` and Hermes Bot Mode's Bot Chat rather than Novogent records, and its commit names the rung ("Hermes API + Hermes' own client"). No catalog plugin is used yet, and Novogent's Hermes plugin does not exist. The [ladder reference](../references/ladder.md) owns the procedure.

## Verification

A review of a new capability finds the rung and its evidence in the commit message and confirms that no lower rung already provides it in the installed Hermes. A capability that duplicates a served Hermes method is a finding.

## Revisit conditions

Revisit if Hermes stops being maintained, changes its license, or the maintainer decides to support another engine.

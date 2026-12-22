# Novogent architecture

## Scope

Use when a Novogent change needs an unsettled ownership or runtime-boundary decision (which app, package, Hermes rung or planned owner holds a behavior), a contract shared by several owners or clients, or an architecture decision record to write or amend. Resolve competing designs against current consumers and accepted decisions. Routine work inside a settled owner uses its area reference, the Hermes-first rung check alone is [hermes](hermes.md), and stored plans and tasks are [work](work.md).

Inputs are the requested capability, its actor (the company owner, a person on the team or a Bot) and surfaces, the required variation, the existing contract and the decision that remains open. Produce an owner and dependency design, a contract-replacement plan, or a new or amended decision record. The [product catalog](../../../../docs/product/README.md) and the request define scope and product context; this reference places a settled scope in the system.

## Procedure

1. State the decision, its constraints, actor and surfaces under AGENTS.md "Identify the requested outcome". Run `pnpm ctx adr <words>` for the governing record and its status, read the accepted decisions below and in the [decision catalog](../../../README.md#decision-catalog), and separate requirements from current source behavior. A Proposed record is an open choice, not a premise.
2. Locate the owner with the [system map](architecture/system-map.md), then trace its manifest, exports, real callers and tests: `pnpm ctx unit <package>` for exports, dependencies and dependents, `pnpm ctx consumers <Symbol>` for importers. A planned owner (`packages/ui-native`) does not exist yet; a design that needs one names it as missing work.
3. Before giving a capability to Novogent code, walk the Hermes-first ladder in [hermes](hermes.md) and record the rung. Then assign each behavior to its semantic owner with the placement table in [runtime and contract review](architecture/runtime-contracts.md), comparing options by correctness, dependency direction, reach on every platform and recovery cost.
4. Enumerate the required variation: web, iOS, iPadOS, Android and desktop; Turkish and English; light and dark; the installed Hermes version; a company's size and its operating policy. Mark each combination supported, explicitly unsupported or unresolved (AGENTS.md "Build for every installation"). Required variation does not need a second consumer.
5. Keep the runtime boundaries: only the server talks to Hermes, clients use only the oRPC API, `packages/core` imports no platform code, the Hermes dashboard is never a screen ([ADR-001](../decisions/001-novogent-is-the-only-interface.md)), the company server keeps company records and sends only scoped inputs to enrolled hosts ([ADR-005](../decisions/005-self-hosted-installation-per-company.md)), and safety comes from records and undo rather than approval steps ([ADR-004](../decisions/004-minimum-verification-with-audit-and-undo.md)).
6. For a shared contract, enumerate producers and consumers from `pnpm ctx consumers <Symbol>`, then add what the index cannot see (Hermes payloads, SQLite rows, generated files, stream subscribers on every client, Bot-facing text) with the consumer table in [runtime and contract review](architecture/runtime-contracts.md). Before launch AGENTS.md "No legacy before launch" moves every caller in the same change.
7. Recommend the smallest complete design. State its consequences and the success and failure evidence it needs. If a record changes, name the affected clauses, status, consumers and conflicting guidance without treating a proposal as accepted.
8. For an authorized record change, follow the [decision contract](../../../README.md#architecture-decisions): edit the record in place, or create one from the [record template](architecture/decision-template.md) in `decisions/`. Update its catalog and find-by-change rows, the owning reference's Decisions entry and every dependent clause in `AGENTS.md`, references, documents and comments together. A replaced decision is rewritten, never marked superseded; an unadopted proposal is deleted. Run `pnpm skills:check`, and `pnpm agents:check` when `AGENTS.md` changed. A recommendation-only request ends with the proposed decision.

## References

- [System map](architecture/system-map.md): which domain owns a path, current versus planned.
- [Runtime composition](architecture/runtime-composition.md): workspace, package graph, processes, startup, generated files.
- [Runtime and contract review](architecture/runtime-contracts.md): when placement or a shared contract changes.
- [Record template](architecture/decision-template.md): for a new record.
- Use [hermes](hermes.md) for the ladder and the Hermes connection, [api](api.md) for procedure contracts, [data](data.md) for schema and company records, [security](security.md) for trust boundaries and [operations](operations.md) for installation and release.

## Failure handling

- If a proposed abstraction joins different meanings, keep their owners separate and share only the identical operation.
- If source contradicts an accepted decision, name the violating caller and its consequence. Do not adopt the defect as a precedent.
- If an answer changes product behavior, authority or recovery, isolate that choice and present options with a recommendation. Continue the decisions that do not depend on it.
- If the design needs a planned owner, do not place its behavior in the nearest existing package to make the result look done; name the missing owner and its plan phase.
- If `ctx` reports no record, read the source and report the gap; an empty result is not proof of non-existence.

## Completion

The result names each behavior's owner, real consumer path, Hermes rung, supported variation and dependency direction, with `pnpm ctx unit` and `pnpm ctx consumers` output as the source-level enumeration. Each open decision has a concrete consequence and a decision-maker. A record change passes `pnpm skills:check` with its catalog row and Decisions link, and source evidence stays distinguishable from proposed behavior.

## Decisions

- [ADR-001: Novogent is the only interface](../decisions/001-novogent-is-the-only-interface.md), Accepted.
- [ADR-002: Everything in Novogent's own name](../decisions/002-everything-in-novogents-own-name.md), Accepted.
- [ADR-003: One TypeScript workspace with explicit runtime composition](../decisions/003-workspace-and-runtime-composition.md), Accepted.
- [ADR-004: Minimum verification with audit records and undo](../decisions/004-minimum-verification-with-audit-and-undo.md), Accepted.
- [ADR-005: One server with a database and Hermes homes per workspace](../decisions/005-self-hosted-installation-per-company.md), Accepted.
- [ADR-024: The company layer on Hermes](../decisions/024-company-layer-on-hermes.md), Accepted.
- [ADR-026: Memory on Honcho](../decisions/026-memory-on-honcho.md), Accepted.
- [ADR-027: Templates are files the main Bot adapts and one engine brings in](../decisions/027-templates-as-files-adapted-by-the-main-bot.md), Accepted.
- [ADR-030: Working rules for everyone, a team or a person](../decisions/030-working-rules-for-everyone-a-team-or-a-person.md), Accepted.

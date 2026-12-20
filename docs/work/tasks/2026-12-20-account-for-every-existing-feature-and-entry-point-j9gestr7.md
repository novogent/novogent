---
schemaVersion: 1
status: ready
priority: normal
owner: null
dependsOn:
  - 9nebvpe4
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:34.730Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:28:39.281Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:28.546Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:55.058Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
---

# Account for every existing feature and entry point

## Objective

Give every shipped capability a named owner and an observable check so a successful remote chat cannot mask a broken company feature.

## Scope

Trace `packages/api/src/routers/index.ts` through actual procedures, builders, OpenAPI, `bot-calls.ts`, `bot-action-lines.ts`, and consumers. Reconcile `pnpm ctx unit @novogent/api` with the live router definition. Cover protected, public, signed-in, person, and owner paths. Include actions the Bot catalog excludes.

Inspect `apps/server/src/index.ts`, socket upgrades, workers, plugin routes and hooks, storage, generated routes, PWA, desktop, installers, and containers. Find every use of a profile as identity, a process-wide home, a global cache, and a local file or port. Classify each operation as company-wide, installation-specific, Bot-specific, or an aggregate. Assign its consumer, failure case, and evidence to a member task. Keep that mapping in work Notes and existing owner tests. Derive lists from registrations rather than keeping a second API catalog.

## Acceptance criteria

- [ ] Every mounted operation has an owner, a scope, an entry point, and a test or a named missing case assigned to a task.
- [ ] A reviewer can trace an indirect plugin event, a webhook, a scheduled action, and a signed file download without relying on the router inventory.
- [ ] A missing or newly added operation surfaces in the final comparison.

## Verification

Compare router keys and procedures against the action catalog and the three API procedure references. Use `pnpm ctx consumers HermesHub`, `pnpm ctx consumers botIdSchema`, and `pnpm ctx impact apps/server/src/services.ts`. Verify the comparison with one deliberately omitted entry in a temporary fixture. Record differences and exact sources.

## Evidence

## Notes

Start with the plan's coverage table. Recheck additions since its snapshot, including skill publishing and company app actions. If a capability has no owner, repair the plan scope through the work engine before continuing.

---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn: []
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:34.723Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:26.802Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:08.581Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T22:20:55.339Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T22:54:11.961Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T22:54:13.543Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Define Bot access and account for every entry point

## Objective

Give every server entry point one answer to whether a person or Bot can perform an action on a particular Bot or conversation in the selected company.

## Scope

Trace [the API registry](../../../packages/api/src/routers/index.ts), procedure builders, Bot tools and direct HTTP, socket and background consumers in `apps/server` and `packages/api`. Classify public, account, owner, Bot and mixed-result operations. Cover nested targets, counts, streams, reads and writes. Define the decision at the server boundary and use it on a real roster read and message dispatch. Own the company-scoped grant schema and initial sole-owner grants here. Validate every referenced identity. Generate the migration with `pnpm db:generate` and check it with `pnpm db:check`.

Reconcile ADR-008, ADR-010, ADR-023, ADR-024 and ADR-026 with the [plan](../plans/2026-12-21-control-who-can-work-with-each-bot-whp0uduc.md), product catalog and agent rules. Record which decisions require amendment and settle their status before changing conflicting behavior. Keep the existing account roles.

## Acceptance criteria

- [x] An exhaustive check names the policy for each registered procedure and fails on a newly added unclassified procedure.
- [x] The entry point inventory pairs each direct transport or background caller with its decision owner and a denial test.
- [x] The roster returns only visible Bots and a direct send to an unassigned Bot stops before Hermes receives a request.
- [x] The policy states which grants imply visibility and tests personal messaging, shared participation, work assignment, Bot management and owner-only access changes independently.
- [x] An unresolved actor, foreign company, ambiguous Bot binding or missing permission fails closed without disclosing a hidden target.

## Verification

Exercise the actual roster and send handlers with an allowed owner and a restricted member. Observe a successful dispatch and zero calls on denial. Check the registry against the policy, inspect the non-RPC mounts, and run scoped API tests, `pnpm skills:check` and `pnpm agents:check` for changed decisions and rules.

## Evidence

ADR-029 holds the policy, the inventory of paths outside the router with the owner of each decision, and the paths later tasks close. ADR-008, ADR-010, ADR-023, ADR-024 and ADR-026, the product catalog, the glossary, the API and security references and `AGENTS.md` follow it.

Fixture execution: the 696 API tests pass, with `access.test.ts` (exhaustive policies, each right alone, a send to an unassigned Bot that never reaches Hermes, an account or a right taken away under an open session, a Bot acting for a person and for nobody), and afterwards `grants.test.ts`, `live/for-caller.test.ts`, `push/notifier.test.ts` and `apps/server/src/media-relay.test.ts`.

Static checks: `check-types` of the API, server, web and Hermes packages, `pnpm lint`, `pnpm validate`, `pnpm db:check`, `pnpm skills:check`, `pnpm agents:check`.

Not proven here: a browser or a running server. Conversations are not separate per person until `z4nu4lkl`, and the plugin's own tools, native Bot messages, scheduled runs and shared memory ask for no person's right until `ye32da91`, `oyac0jsj` and `tpafy6jm`.

## Notes

Use the verified company and stable Bot ID. Resolve the current home and profile only on the server. Keep partial coverage visible until the integrated proof exercises all consumers. Never infer rights from a job title.

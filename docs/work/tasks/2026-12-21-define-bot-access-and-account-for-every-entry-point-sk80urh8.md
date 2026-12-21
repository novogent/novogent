---
schemaVersion: 1
status: ready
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
---

# Define Bot access and account for every entry point

## Objective

Give every server entry point one answer to whether a person or Bot can perform an action on a particular Bot or conversation in the selected company.

## Scope

Trace [the API registry](../../../packages/api/src/routers/index.ts), procedure builders, Bot tools and direct HTTP, socket and background consumers in `apps/server` and `packages/api`. Classify public, account, owner, Bot and mixed-result operations. Cover nested targets, counts, streams, reads and writes. Define the decision at the server boundary and use it on a real roster read and message dispatch. Own the company-scoped grant schema and initial sole-owner grants here. Validate every referenced identity. Generate the migration with `pnpm db:generate` and check it with `pnpm db:check`.

Reconcile ADR-008, ADR-010, ADR-023, ADR-024 and ADR-026 with the [plan](../plans/2026-12-21-control-who-can-work-with-each-bot-whp0uduc.md), product catalog and agent rules. Record which decisions require amendment and settle their status before changing conflicting behavior. Keep the existing account roles.

## Acceptance criteria

- [ ] An exhaustive check names the policy for each registered procedure and fails on a newly added unclassified procedure.
- [ ] The entry point inventory pairs each direct transport or background caller with its decision owner and a denial test.
- [ ] The roster returns only visible Bots and a direct send to an unassigned Bot stops before Hermes receives a request.
- [ ] The policy states which grants imply visibility and tests personal messaging, shared participation, work assignment, Bot management and owner-only access changes independently.
- [ ] An unresolved actor, foreign company, ambiguous Bot binding or missing permission fails closed without disclosing a hidden target.

## Verification

Exercise the actual roster and send handlers with an allowed owner and a restricted member. Observe a successful dispatch and zero calls on denial. Check the registry against the policy, inspect the non-RPC mounts, and run scoped API tests, `pnpm skills:check` and `pnpm agents:check` for changed decisions and rules.

## Evidence

At `c52b74dd`, `packages/api/src/index.ts` separates procedure audiences. ADR-023 gives signed-in accounts general Bot access.

## Notes

Use the verified company and stable Bot ID. Resolve the current home and profile only on the server. Keep partial coverage visible until the integrated proof exercises all consumers. Never infer rights from a job title.

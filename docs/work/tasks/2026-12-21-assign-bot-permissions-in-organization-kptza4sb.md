---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - sk80urh8
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:35.709Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:28.394Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:09.022Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
---

# Assign Bot permissions in Organization

## Objective

Let a signed-in owner use Organization to grant, inspect and remove distinct permissions between people and Bots without reorganizing the company.

## Scope

Connect the grant records in [organization.ts](../../../packages/db/src/schema/organization.ts) to the company service, router and [Organization screen](../../../apps/web/src/components/company/organization.tsx). Store explicit company-scoped grants by stable IDs and distinct directed Bot links for messaging. Reuse the server decision for reads and changes. Show direct assignments from either endpoint, with a clear direction and an accessible list alongside the chart.

Connect owner edits to the database, audit and undo. Show the sole owner's initial grants. Preserve the company's one main Bot and existing reporting, handover, budgets and memory teams. Leave invitation redemption and message transport to their consumers.

## Acceptance criteria

- [ ] The owner assigns one specialist to two people and a second Bot to one of them, then sees the same grants after reload from either endpoint.
- [ ] Editing several outgoing Bot links leaves the reverse links and the primary reporting tree unchanged.
- [ ] A member, a Bot acting for an owner, or a request naming a foreign endpoint cannot change grants.
- [ ] Concurrent edits cannot silently replace a newer assignment or create duplicate, dangling or self links.
- [ ] Removing a grant updates the server decision and records who changed what. A permitted undo restores only the selected grant after revalidation.

## Verification

Exercise `organization.spec.ts` from the real chart through save, reload and removal. Pair it with service tests for stale writes, duplicate names on two homes and rejected mutations. Use `pnpm db:generate` for schema changes and `pnpm db:check` to verify the generated migration. Check the translated web and desktop flow under the plan's client requirements.

## Evidence

At `c52b74dd`, the organization schema and UI model a single `reportsTo` relation. The team and budget consumers follow that relation.

## Notes

Make the distinction between reporting, person permissions and Bot links visible without relying on color. Keep owner access administration available when no Bot is selected. An invalid edit must preserve the previous graph.

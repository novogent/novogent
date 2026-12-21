---
schemaVersion: 1
status: done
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
  - at: 2026-12-21T22:54:46.496Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T23:06:10.889Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T23:06:11.943Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Assign Bot permissions in Organization

## Objective

Let a signed-in owner use Organization to grant, inspect and remove distinct permissions between people and Bots without reorganizing the company.

## Scope

Connect the grant records in [organization.ts](../../../packages/db/src/schema/organization.ts) to the company service, router and [Organization screen](../../../apps/web/src/components/company/organization.tsx). Store explicit company-scoped grants by stable IDs and distinct directed Bot links for messaging. Reuse the server decision for reads and changes. Show direct assignments from either endpoint, with a clear direction and an accessible list alongside the chart.

Connect owner edits to the database, audit and undo. Show the sole owner's initial grants. Preserve the company's one main Bot and existing reporting, handover, budgets and memory teams. Leave invitation redemption and message transport to their consumers.

## Acceptance criteria

- [x] The owner assigns one specialist to two people and a second Bot to one of them, then sees the same grants after reload from either endpoint.
- [x] Editing several outgoing Bot links leaves the reverse links and the primary reporting tree unchanged.
- [x] A member, a Bot acting for an owner, or a request naming a foreign endpoint cannot change grants.
- [x] Concurrent edits cannot silently replace a newer assignment or create duplicate, dangling or self links.
- [x] Removing a grant updates the server decision and records who changed what. A permitted undo restores only the selected grant after revalidation.

## Verification

Exercise `organization.spec.ts` from the real chart through save, reload and removal. Pair it with service tests for stale writes, duplicate names on two homes and rejected mutations. Use `pnpm db:generate` for schema changes and `pnpm db:check` to verify the generated migration. Check the translated web and desktop flow under the plan's client requirements.

## Evidence

Observed on 2026-12-22 on the working tree committed with this record:

- `pnpm smoke organization`: 7 passed on the isolated stack with the development Hermes and the fake model. The new scenario gives one person two Bots from the person's end, reads the same rights after a reload from the Bot's end, switches one direction of a link and finds the way back and the reporting line unchanged, signs in as the member and finds exactly those two Bots, gets `FORBIDDEN` for the member's edit and `CONFLICT` for a stale one, takes one Bot away and brings only that grant back from the change log. The states were checked at 390 px in Turkish with the accessibility scan in light and dark; no evidence screenshots were taken.
- API tests (`access`, `for-caller`, `bot-calls`, `company`, `invitations`): 68 passed. They cover a link to itself, to an unknown Bot and by a Bot acting for an owner, a member's edit, a conflict, and undo after revalidation. Grants and links name company Bot IDs, so equal profile names on two homes are different rows; no two-home run was made for this task.
- `check-types` of api, server and web, `pnpm lint`, `pnpm validate`, `pnpm db:check` and `pnpm skills:check` passed. The migration adds the `bot_link` table; it was not applied to the development database.

Links are stored and edited here; `oyac0jsj` enforces them on messages between Bots. iOS and Android have no such screen, an open gap until native work reopens.

## Notes

Make the distinction between reporting, person permissions and Bot links visible without relying on color. Keep owner access administration available when no Bot is selected. An invalid edit must preserve the previous graph.

---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - jft87fvu
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:48.783Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:52.351Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:13.022Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
---

# Prove Bot access across people, machines, and workspaces

## Objective

Demonstrate the full access boundary with real Novogent clients and development Hermes gateways before a company invites people who need different access.

## Scope

Use the existing [smoke harness](../../../tooling/e2e/specs/smoke), [multi-company flow](../../../tooling/e2e/specs/multi/company.spec.ts), desktop shell and isolated Hermes contracts. Cover a sole owner, a CEO with the main Bot, two invited users of one specialist, another company and overlapping profile names. Exercise the second development home only through the two-home contract. Include a participant change, directed delegation, a delayed result and revocation.

Use synthetic content, fake model responses and local delivery capture. Keep real companies, real pushes, paid services and production changes outside this task. Update the product and operator guidance to describe the behavior actually established and its isolation limits.

## Acceptance criteria

- [ ] A fresh solo installation opens its main chat and preserves it when invited members join with narrower rights.
- [ ] The two members can use the specialist privately and collaborate in a selected thread. Neither receives the other's personal marker through history, memory, attachments or notifications.
- [ ] A permitted request reaches the selected home exactly once. A denied reverse request and an attempt to reach the restricted main Bot produce no dispatch.
- [ ] Revoking one member during a turn prevents delivery through the active connection, queued notification and reopened desktop link without affecting the other member.
- [ ] Switching between companies with overlapping names reveals only the active company's assignments and conversations.

## Verification

Run the affected smoke scenario through real invitation and Organization routes. Use `pnpm smoke --config multi.config.ts` and `pnpm smoke --config desktop.config.ts` for their respective boundaries. Run the two-home contract against the isolated fixtures. Correlate redacted recipient observations, persisted grants, audit entries and gateway deliveries. Name the build, fixtures, clients and untested layers in evidence. A mocked handler result alone cannot close this task.

## Evidence

At `c52b74dd`, the repository has invitation, organization, chat, multi-company and desktop smoke specs plus a two-home Hermes contract. Their presence does not establish this combined scenario.

## Notes

Keep any failed [plan criterion](../plans/2026-12-21-control-who-can-work-with-each-bot-whp0uduc.md) open with its failing entry point. The two-home fixture does not establish physical-machine or production behavior. Record iOS and Android as open while native work is paused.

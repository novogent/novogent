---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - kzl6j5wn
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:47.815Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:50.426Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:12.619Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
---

# Revoke Bot access through reconnect and recovery

## Objective

Make the owner's removal of access effective for open sessions, work already in flight and later recovery without interrupting other authorized people.

## Scope

Connect grant and membership changes to the server's live sessions, pending actions, running turns, streams, cached client state and offline queues. Include removal of a Bot link, logout, role change, Bot deletion or reenrollment, machine transfer and [backup restore](../../../packages/api/src/backups/restore.ts). Invalidate the affected scope when the change commits and reauthorize at every subsequent effect.

Keep an auditable record of the actor, scope and outcome without conversation content. Support deliberate undo against current authority. Preserve the existing installation recovery contract and verified identities. Exclude erasure of copies already received by an offline device.

## Acceptance criteria

- [ ] After revocation commits, an open chat cannot send or receive a further protected event and the connected client clears restricted content.
- [ ] A delayed answer, queued write or offline replay cannot bypass the change. Another authorized person's turn on the same Bot continues.
- [ ] Reconnect and restart rebuild the current roster, primary choice and subscriptions without reusing stale grants.
- [ ] Moving a verified Bot preserves its intended assignments. Reusing an old profile name for a new Bot conveys no rights.
- [ ] Undo or restore cannot silently reactivate removed access. Uncertain grants stay closed until the owner reconciles them.

## Verification

Remove access in Organization during a held turn with two clients online and a third disconnected. Release the turn, reconnect and inspect server deliveries, persisted work and the clients. In isolated fixtures test a prior backup, a move and a fresh Bot with a reused name. Check audit and undo under current permissions.

## Evidence

At `c52b74dd`, company audit, transfer, enrollment and restore run through different owners. The desktop and web clients also maintain local state.

## Notes

Separate suppression of future output from cancellation of an external effect that has already occurred. Preserve evidence of uncertain outcomes and reconcile before retrying. Keep recoverable administration available to a verified owner.

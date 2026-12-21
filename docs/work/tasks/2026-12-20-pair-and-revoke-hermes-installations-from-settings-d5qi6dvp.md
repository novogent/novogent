---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - 9vwa5slu
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:35.321Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:29:53.483Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:28.897Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:55.979Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T03:20:01.782Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T03:49:16.760Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T03:49:16.981Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Pair and revoke Hermes installations from Settings

## Objective

Let the signed-in owner add, identify, test, rename, disconnect, reconnect, and revoke a home without opening another company.

## Scope

Own enrollment in Settings, Server, `packages/api/src/routers/settings.ts`, `apps/server`, and the installation registry. Carry the flow through installer and desktop setup. Recognize the original home automatically. Support another local root and a remote installation over an authenticated encrypted channel. Verify the destination before exchanging company data. Use short-lived single-use pairing, per-installation credentials, rotation, and immediate revocation. Keep credentials out of URLs, logs, client storage, Bot actions, and exports.

Show identity, address label, version, capabilities, last contact, state, and actionable failure. Require the owner's signed-in session for trust changes. Preserve existing company login, passkeys, invitations, access settings, and device isolation. Keep `access`, `invitations`, `healthCheck`, and `privateData` scoped to the company regardless of how many installations it runs. Drain active work when possible. Distinguish temporary disconnect from removal. Preserve history and handle the main Bot and pending assignments explicitly. Never delete external Hermes data when unpairing.

## Acceptance criteria

- [x] Pairing the same home at two addresses cannot duplicate it or admit a foreign company.
- [x] An expired, replayed, or unauthorized request cannot bind a home or release data.
- [x] Disconnect preserves bindings while revocation closes active channels and invalidates outstanding grants.
- [x] Reconnecting a changed address preserves verified identity and refuses a different installation at the old address.

## Verification

Exercise Settings on web and desktop with an owner and a member. Verify a Bot cannot enroll a machine, including in an owner's turn. Test rotation, loss of a host during pairing, and revocation during a stream. Inspect redacted audit events and verify public health and ordinary sign-in do not disclose the registry.

## Evidence

- c1514b0, c0133d9, 0396eef and bfbdab9. Drizzle reached the schema. Both development databases passed integrity and foreign-key checks after the additive change.
- The owner and invited member exercised Server settings on the isolated web and Electron stacks. The owner issued a code and closed the sheet. The member did not see the registry. API tests refused Bot calls in owner turns and checked the public surface.
- Enrollment tests covered replay, expiry, sign-out, duplicate identity, a changed address, key replacement, a lost probe, revocation during a probe, invalidation of unused grants, redacted audit events and permanent separation from the primary home.
- A local WSS test used two real development Hermes roots, the fake provider, a temporary company and a process-local TLS certificate. The second home stayed pending outside the roster, answered a probe, disconnected, reconnected and lost access on revocation.
- Server, desktop, CLI, web and test harness type checks passed. The package included the companion entry and its command. Service definitions were checked for the three supervisors.

## Notes

Pairing establishes trust only. Keep the home unavailable for company execution until its plugin, policy, budget controls, and file access pass readiness. Reversal of revocation requires fresh proof of identity.

This is trust only. The companion answers probes and enrollment confirmations until the dependent readiness work lands. The tests did not install a user service or contact a second physical computer. Cross-machine and operating-system acceptance remain in the operations and final tasks.

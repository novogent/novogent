---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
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
---

# Pair and revoke Hermes installations from Settings

## Objective

Let the signed-in owner add, identify, test, rename, disconnect, reconnect, and revoke a home without opening another company.

## Scope

Own enrollment in Settings, Server, `packages/api/src/routers/settings.ts`, `apps/server`, and the installation registry. Carry the flow through installer and desktop setup. Recognize the original home automatically. Support another local root and a remote installation over an authenticated encrypted channel. Verify the destination before exchanging company data. Use short-lived single-use pairing, per-installation credentials, rotation, and immediate revocation. Keep credentials out of URLs, logs, client storage, Bot actions, and exports.

Show identity, address label, version, capabilities, last contact, state, and actionable failure. Require the owner's signed-in session for trust changes. Preserve existing company login, passkeys, invitations, access settings, and device isolation. Keep `access`, `invitations`, `healthCheck`, and `privateData` scoped to the company regardless of how many installations it runs. Drain active work when possible. Distinguish temporary disconnect from removal. Preserve history and handle the main Bot and pending assignments explicitly. Never delete external Hermes data when unpairing.

## Acceptance criteria

- [ ] Pairing the same home at two addresses cannot duplicate it or admit a foreign company.
- [ ] An expired, replayed, or unauthorized request cannot bind a home or release data.
- [ ] Disconnect preserves bindings while revocation closes active channels and invalidates outstanding grants.
- [ ] Reconnecting a changed address preserves verified identity and refuses a different installation at the old address.

## Verification

Exercise Settings on web and desktop with an owner and a member. Verify a Bot cannot enroll a machine, including in an owner's turn. Test rotation, loss of a host during pairing, and revocation during a stream. Inspect redacted audit events and verify public health and ordinary sign-in do not disclose the registry.

## Evidence

## Notes

Pairing establishes trust only. Keep the home unavailable for company execution until its plugin, policy, budget controls, and file access pass readiness. Reversal of revocation requires fresh proof of identity.

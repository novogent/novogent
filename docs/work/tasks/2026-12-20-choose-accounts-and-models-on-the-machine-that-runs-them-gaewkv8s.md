---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - ye2ewv1u
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:36.213Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:31:02.798Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:57.031Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T07:39:33.496Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: Route model selection and provider operations to the verified home and check isolation.
  - at: 2026-12-21T08:26:37.599Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T08:26:37.863Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Choose accounts and models on the machine that runs them

## Objective

Let an owner configure model services on the right installation and let a person choose an available model for a Bot without moving credentials between hosts.

## Scope

Own `accounts`, `models`, `localModels`, and model-related `hermesSettings` procedures and their Hermes modules. Carry Settings, setup, model picker, defaults, pins, helper models, thinking level, service order, key rotation, fallback choices, plan limits, picture generation, and disconnect through the selected home. Keep a company's preferences distinct from credentials and availability on that home.

Scope browser sign-in, challenge, cancellation, custom endpoint checks, engine installation, download progress, pause, resume, and usage to the original target. Keep the official sign-in rules and external commands already allowed by the product. Never substitute the company server's loopback for the Bot's host.

## Acceptance criteria

- [x] A connection on one home cannot silently satisfy another home's credential requirement.
- [x] A Bot uses the selected host's model even when another host offers the same model ID.
- [x] A delayed sign-in or download completion updates only the original host after a selection change.
- [x] A missing engine or incompatible service has a local explanation and leaves healthy homes available.

## Verification

Use two distinct catalogs with overlapping identifiers. Drive setup and the model picker, then observe the fake model request and the unchanged other profile. Use provider fixtures for sign-in and downloads. Test a stale return after revocation and an unpriced model.

## Evidence

- `d513b22` and `ffa8cda` route model selection, pins, thinking, credentials, helpers, defaults and local jobs to a verified computer. Tests use overlapping catalogs with identical model, sign-in and job IDs. They cover a rejected cross-home return, replay, a delayed poll, a stale return after disconnect and reconnect, restricted sign-ins, an unsupported runtime, a completed download and explicit switching.
- Two development homes connected over loopback TLS. The accounts catalogs on both and the companion's engine status were readable. A change to `novogent-fake-free` on the second Ada increased that model's call count in Hermes analytics after a turn. The first Ada retained its model and the second was put back. Both `pnpm hermes:contract` and `pnpm hermes:contract:multi` passed.
- `6aa4cfc` checks setting ownership, values and secret redaction on the target. An offline undo made no write, then the same Bot's earlier value returned after reconnection. There were 44 passing targeted API checks on this change. The earlier account pass had 68 passing API and four server checks, with API, core, server, locale and web type checks.
- `94c8a9e` exercises the machine selector with a simulated unavailable engine on web and Electron. The web pass covered first setup, accounts, the model picker and downloads. One capture failed at teardown. After `41f3c78` the four relevant web checks including the expired sign-in and two desktop checks passed.

## Notes

Validate account and model catalog operations separately from real provider sign-in. Record any untested service. Never copy a token or consume a plan to prove routing.

Provider sign-ins, key changes and engine downloads used fixtures. No subscription, real provider credentials, external model endpoint or downloaded engine was used. Both Hermes roots ran on one Mac. The native clients remain outside the open platform phase. The Hermes contract ran in the shared checkout with an existing unrelated import in its script.

---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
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
---

# Choose accounts and models on the machine that runs them

## Objective

Let an owner configure model services on the right installation and let a person choose an available model for a Bot without moving credentials between hosts.

## Scope

Own `accounts`, `models`, `localModels`, and model-related `hermesSettings` procedures and their Hermes modules. Carry Settings, setup, model picker, defaults, pins, helper models, thinking level, service order, key rotation, fallback choices, plan limits, picture generation, and disconnect through the selected home. Keep a company's preferences distinct from credentials and availability on that home.

Scope browser sign-in, challenge, cancellation, custom endpoint checks, engine installation, download progress, pause, resume, and usage to the original target. Keep the official sign-in rules and external commands already allowed by the product. Never substitute the company server's loopback for the Bot's host.

## Acceptance criteria

- [ ] A connection on one home cannot silently satisfy another home's credential requirement.
- [ ] A Bot uses the selected host's model even when another host offers the same model ID.
- [ ] A delayed sign-in or download completion updates only the original host after a selection change.
- [ ] A missing engine or incompatible service has a local explanation and leaves healthy homes available.

## Verification

Use two distinct catalogs with overlapping identifiers. Drive setup and the model picker, then observe the fake model request and the unchanged other profile. Use provider fixtures for sign-in and downloads. Test a stale return after revocation and an unpriced model.

## Evidence

## Notes

Validate account and model catalog operations separately from real provider sign-in. Record any untested service. Never copy a token or consume a plan to prove routing.

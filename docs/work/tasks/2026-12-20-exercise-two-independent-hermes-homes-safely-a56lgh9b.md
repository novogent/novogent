---
schemaVersion: 1
status: ready
priority: normal
owner: null
dependsOn:
  - 9nebvpe4
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:34.887Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:28:39.578Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:55.254Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
---

# Exercise two independent Hermes homes safely

## Objective

Prove which operations Hermes can perform across independent homes, and give later tests a reproducible way to detect a wrong destination.

## Scope

Extend `scripts/dev/`, `packages/hermes/scripts/contract.ts`, and the isolated harness under `tooling/e2e/`. Follow the amended ADR-009. Use explicit allowlisted development roots, independent workspaces, lock registries, ports, API hosts, plugin channels, and a fake model. Keep the existing one-home contract. Give both homes a `default` and an identically named Bot with distinguishable files and scripted replies.

Check the installed release stamp, served methods, and source for each side. Probe per-home discovery, the installed Node client, HTTP and CLI operations, files, plugin callbacks, peer messaging and long runs, and gateway-owned group membership. Distinguish remote transport from desktop-only features and same-host processes. Follow ADR-006 through catalog plugins before assigning missing capabilities to Novogent.

## Acceptance criteria

- [ ] A missing, shared, symlinked-out, or real home fails before any Hermes action.
- [ ] A caller can distinguish both homes with the same profile name and identify the destination from the result.
- [ ] Each required transport has a version, a tested capability or named gap, and an owner for any missing path.
- [ ] The harness can drop and restore one connection without interrupting the other.

## Verification

Run `pnpm hermes:contract` against the development setup and exercise the new two-home case. Check the refusal logic with disposable fixtures. Compare a working version with a deliberately missing capability. Prove a true remote leg separately before claiming cross-machine support.

## Evidence

## Notes

Hermes 1.0.7 documents direct peers in `user-guide/bot-mode.md` and the client roster in `user-guide/multi-connection-desktop.md`. Neither proves which methods a Novogent server can call. Do not change the installed Hermes or start a real gateway.

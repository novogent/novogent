---
schemaVersion: 1
status: done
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
  - at: 2026-12-20T23:48:24.007Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T00:12:24.230Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T00:12:24.499Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Exercise two independent Hermes homes safely

## Objective

Prove which operations Hermes can perform across independent homes, and give later tests a reproducible way to detect a wrong destination.

## Scope

Extend `scripts/dev/`, `packages/hermes/scripts/contract.ts`, and the isolated harness under `tooling/e2e/`. Follow the amended ADR-009. Use explicit allowlisted development roots, independent workspaces, lock registries, ports, API hosts, plugin channels, and a fake model. Keep the existing one-home contract. Give both homes a `default` and an identically named Bot with distinguishable files and scripted replies.

Check the installed release stamp, served methods, and source for each side. Probe per-home discovery, the installed Node client, HTTP and CLI operations, files, plugin callbacks, peer messaging and long runs, and gateway-owned group membership. Distinguish remote transport from desktop-only features and same-host processes. Follow ADR-006 through catalog plugins before assigning missing capabilities to Novogent.

## Acceptance criteria

- [x] A missing, shared, symlinked-out, or real home fails before any Hermes action.
- [x] A caller can distinguish both homes with the same profile name and identify the destination from the result.
- [x] Each required transport has a version, a tested capability or named gap, and an owner for any missing path.
- [x] The harness can drop and restore one connection without interrupting the other.

## Verification

Run `pnpm hermes:contract` against the development setup and exercise the new two-home case. Check the refusal logic with disposable fixtures. Compare a working version with a deliberately missing capability. Prove a true remote leg separately before claiming cross-machine support.

## Evidence

- Both `pnpm hermes:contract` and `pnpm hermes:contract:multi` passed with the local fake model. Two Hermes 1.0.7 homes reported distinct installation identities through the gateway and HTTP. The CLI, profile lists, plugin health and group capabilities responded independently. The same file path and same Bot name produced different contents and replies. The first turn completed while the second connection was closed. Reopening the second recovered its own Bot Chat.
- Two disposable fixture tests covered path and model refusals. Seven installation and plugin tests covered version and missing capability handling. Two Python action tests covered local callback behavior. The Hermes, API and e2e package type checks and dependency check passed.

## Notes

Hermes 1.0.7 documents direct peers in `user-guide/bot-mode.md` and the client roster in `user-guide/multi-connection-desktop.md`. Neither proves which methods a Novogent server can call. Do not change the installed Hermes or start a real gateway.

The installed peer methods and Bot Mode docs describe paired messaging. The desktop roster and the catalog search did not establish remote management. Both exercised processes ran on one machine. Remote pairing belongs to d5qi6dvp, transport to 9vwa5slu, authenticated callbacks to 9ikn3398 and peer long runs and gateway membership to 1i1ic9ri. No cross-machine result is claimed.

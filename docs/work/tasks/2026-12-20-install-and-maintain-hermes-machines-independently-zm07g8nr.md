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
  - at: 2026-12-20T23:26:38.702Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:33:51.346Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:30.379Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:59.511Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T10:43:23.368Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T12:09:12.115Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T12:09:12.357Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Install and maintain Hermes machines independently

## Objective

Let an owner diagnose, repair, and maintain one machine without silently interrupting Bots elsewhere.

## Scope

Own `packages/installer`, `apps/cli`, desktop installation, `deploy/`, `settings`, `hermesSettings`, `remoteAccess`, and maintenance in `packages/hermes/src/`. Cover detection, existing and separate homes, plugin installation and relinking, startup, service names, environment generation, lock directories, working paths, ports, user preferences, profile pictures, the update feed, log redaction, health, configuration issues, security audit, keep-awake, repair, update, rollback, and uninstall. Preserve container-managed updates and volume ownership. Support the documented service variants on Linux, macOS, and Windows.

Identify installations sharing the same executable, supervisor, or gateway before any code update or restart. Show the affected Bots. Check minimum version and capabilities independently, drain active turns, preserve cancellation and result tracking, and revalidate the client and plugin after restart. Separate the company's public address, local-only Hermes controls, and authenticated machine transport.

## Acceptance criteria

- [x] A second installation on the same host cannot take over another root's service, plugin, port, or lock.
- [x] A failed compatibility check isolates the affected home with an actionable diagnostic.
- [x] An update to shared software includes all affected homes in its impact check before changing anything.
- [x] An interrupted repair or rollback preserves the selected home, data, and healthy services elsewhere.

## Verification

Inspect generated service and container configurations. Exercise installer, diagnostics, keep-awake, and Settings with disposable fixtures for separate and shared binaries. Verify drain, cancel, failed health, rollback, and restart after relinking. Use isolated installation evidence per supported operating system. Keep untested platforms visible.

## Evidence

- 7d651e6d, c09285ed and c0406a94 isolate service identities, home ownership, locks, activation receipts, CLI maintenance, status, diagnostic logs, wake preferences, repair and update state. A local or paired home sharing physical resources is named before a change. Unknown ownership blocks an independent change. The impact check reports known Bot names without returning executable paths.
- The installer run passed 23 tests and the update, repair and diagnostic run passed 13. The checks include physical aliases, offline resources, cancellation against a replaced hub, two concurrent jobs, partial service operations and recovery. Server and API tests covered denied enrollment and plugin readiness. The wake tests exercised shutdown, relinking and separate preference files.
- All six selected web cases passed across the run and its accessibility rerun. They covered owner and member access, machine pairing, logs, health and audit, keep-awake, a failed repair in a disposable installation and a simulated update with drain and cancel. Docker and Coolify use their own volume and image update path.

## Notes

Never run a real Hermes update from this checkout. Development and real installations can share code. Do not change live access settings or claim that a fixture proves an installed service.

Shared or unidentified software requires coordinated maintenance. No running company installation or shared Hermes executable was upgraded. The installer service fixtures and macOS browser tests do not establish native service-manager behavior on Windows or Linux, real OS wake behavior or deployment. Mobile clients remain outside the current platform phase.

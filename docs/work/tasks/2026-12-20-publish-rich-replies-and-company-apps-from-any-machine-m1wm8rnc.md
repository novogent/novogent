---
schemaVersion: 1
status: ready
priority: normal
owner: null
dependsOn:
  - h29yvbn8
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:38.200Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:33:06.997Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:29.995Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:58.870Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
---

# Publish rich replies and company apps from any machine

## Objective

Let a Bot on any enrolled machine publish a rich answer, reusable view, or company app that works on another device with the reader's permissions.

## Scope

Cover the `views`, `pages`, and `apps` routers, their records, `packages/api/src/apps/`, chat renderers, `packages/core/src/apps/`, web components, and the plugin's publishing guide. Resolve source folders, pictures, artifacts, and proof requests through the owning Bot. Preserve Markdown, diagrams, charts, widgets, live cards, page validation, review, version history, and removal.

Publish an immutable version from the shared file contract. Keep company app collections and revisions central. Preserve the isolated frame, expiring grants, allowed origins, action restrictions, error reporting, audit and undo. Bind bridge messages to the actual frame, version, viewer, and Bot. Route hidden prompts to the correct author without conferring new rights.

## Acceptance criteria

- [ ] A remote Bot's reply renders its own assets and updates live company values in web and desktop.
- [ ] A view or app survives its publisher going offline and reports any unavailable dynamic action.
- [ ] A forged frame message, expired asset grant, or wrong Bot reference cannot read files or invoke an action.
- [ ] Conflicting publications and record writes preserve the last accepted version and its history.

## Verification

Publish from a second home, render on the first, invoke an allowed action, and inspect its target. Test a disallowed action through the frame, a missing image, a stale revision, and a disconnected author. Exercise the real page proof and app smoke paths.

## Evidence

## Notes

Follow ADR-025 and ADR-028. Keep app permissions separate from the machine that supplied the files. Do not serve raw remote paths or executable server code.

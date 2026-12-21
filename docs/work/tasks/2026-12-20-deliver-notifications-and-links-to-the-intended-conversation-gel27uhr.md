---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
dependsOn:
  - p2mnrhms
  - m1wm8rnc
  - msdd7omn
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:38.563Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:33:07.667Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:59.312Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T12:48:59.499Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Deliver notifications and links to the intended conversation

## Objective

Make each alert, link, and unread count lead to the intended company and conversation on web, PWA, and desktop.

## Scope

Own `packages/api/src/push/`, `apps/server/src/push/`, `routers/notifications.ts`, shared notification logic, PWA service worker and link handling, and `apps/desktop/src/main/` attention and navigation. Include company switching, session partitions, tray, badge, wake, install links, and browser sign-in returns. Keep device registration, presence, quiet rules, per-Bot defaults, and per-routine preferences bound to the right scope.

Deduplicate repeated events within the intended device and company. Keep the payload encrypted where required. Resolve links by stable identity, invalidate stale client caches on contract changes, and refuse links into the wrong company. Follow existing native transport and storage constraints for shared types.

## Acceptance criteria

- [ ] Opening a notification from a namesake on another machine brings up that exact conversation.
- [ ] Presence in one Bot's chat cannot silence another Bot's alert or leak a preview to another company.
- [ ] Reconnect and wake restore counts without a duplicate notification.
- [ ] After sign-out or revocation a stale notification cannot regain access or redirect to another Bot.

## Verification

Use local push transport fixtures and real deep-link handlers. Open two desktop companies with distinct sessions and two homes in one company. Check sleep and wake, an offline target, and a removed device. Exercise PWA navigation and desktop shell specs. Identify real delivery and native device evidence separately.

## Evidence

## Notes

Keep desktop company selection independent of the selected Hermes machine. Do not send live push notifications or claim native screen coverage from a web test.

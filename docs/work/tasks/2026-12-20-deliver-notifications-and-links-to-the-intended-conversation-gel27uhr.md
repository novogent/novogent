---
schemaVersion: 1
status: done
priority: normal
owner: null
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
  - at: 2026-12-21T13:39:01.122Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T13:39:01.360Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Deliver notifications and links to the intended conversation

## Objective

Make each alert, link, and unread count lead to the intended company and conversation on web, PWA, and desktop.

## Scope

Own `packages/api/src/push/`, `apps/server/src/push/`, `routers/notifications.ts`, shared notification logic, PWA service worker and link handling, and `apps/desktop/src/main/` attention and navigation. Include company switching, session partitions, tray, badge, wake, install links, and browser sign-in returns. Keep device registration, presence, quiet rules, per-Bot defaults, and per-routine preferences bound to the right scope.

Deduplicate repeated events within the intended device and company. Keep the payload encrypted where required. Resolve links by stable identity, invalidate stale client caches on contract changes, and refuse links into the wrong company. Follow existing native transport and storage constraints for shared types.

## Acceptance criteria

- [x] Opening a notification from a namesake on another machine brings up that exact conversation.
- [x] Presence in one Bot's chat cannot silence another Bot's alert or leak a preview to another company.
- [x] Reconnect and wake restore counts without a duplicate notification.
- [x] After sign-out or revocation a stale notification cannot regain access or redirect to another Bot.

## Verification

Use local push transport fixtures and real deep-link handlers. Open two desktop companies with distinct sessions and two homes in one company. Check sleep and wake, an offline target, and a removed device. Exercise PWA navigation and desktop shell specs. Identify real delivery and native device evidence separately.

## Evidence

- 101 API tests and four server socket tests passed, including repeated events, namesake senders, separate device choices and stale session rejection. Four service worker tests covered worker restart, duplicate taps, invalidation and topic boundaries. Desktop rule and shell checks passed 27 tests.
- The web smoke harness used a local push service and the actual encrypted sender. It checked the recipient, decrypted content, opening the conversation, browser choices and an action without the app in front.
- All nine selected web cases passed across the initial and focused reruns. Electron on macOS passed first run, tray, preferences, offline return, namesakes, decision buttons and two-company isolation, plus the Turkish address and offline screen. Updated the two-company check for the shared black frame in fd501307. Web now runs the worker suite through its package test command. Type checks passed for API, server, web, translations, desktop and smoke specs.

## Notes

Keep desktop company selection independent of the selected Hermes machine. Do not send live push notifications or claim native screen coverage from a web test.

6ab65ca4 scopes the delivery and the opening. The desktop spec uses a separate origin with a second session fixture. OS tray and note recording require the Linux harness. On macOS we selected Turkish in the test app's saved settings. No live push provider, iOS or Android was exercised. Notification event deduplication is bounded in server memory and does not survive a process restart. Reconnect refreshes unread counts without generating alerts for turns completed entirely offline.

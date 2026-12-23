---
schemaVersion: 1
status: in_progress
priority: high
owner: claude-db49507c-cedd-402c-8828-2b1d105e029b
dependsOn:
  - os4hw4uj
  - 8j2wrbwi
  - ee39xrcp
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:46.812Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:48.447Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:12.267Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-22T11:51:09.593Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Filter search, live updates, and notifications by recipient

## Objective

Ensure people learn about only the Bots and conversations they can access, even through previews, counters, live events and background notifications.

## Scope

Apply the policy before selection, pagination, aggregation and publication in search, activity, recent items, mentions, unread counts, suggestions and [live roster updates](../../../packages/api/src/live/company-roster.ts). Cover server subscriptions and replay, [push notifications](../../../packages/api/src/push/notifier.ts), client caches, notification centers, desktop tray and deep links.

Separate company-wide source events from authorized recipient payloads. Scope subscriptions and device registrations to the signed-in person and workspace. Recheck access at delivery and again when a notification or link opens.

## Acceptance criteria

- [ ] An allowed message reaches the intended recipient's search, unread count and live feed exactly once.
- [ ] An ineligible recipient receives no title, snippet, avatar, count, cursor hint or event for a hidden Bot or conversation.
- [ ] A notification queued before access changed is withheld from the former recipient at dispatch.
- [ ] Replaying a stream or opening a desktop notification after changing accounts cannot reveal the previous account's content.
- [ ] A mixed list keeps correct visible results and pagination when some matching items are private.

## Verification

Observe two authenticated subscriptions and the exact payloads sent by the server for one private and one shared message. Test pagination, reconnect and delayed push using a local capture transport. Exercise the notification link and tray through the web and desktop callers. Record simulated delivery separately from operating-system behavior.

## Evidence

At `c52b74dd`, the API has a company roster stream and a push notifier. The desktop app has distinct tray and deep-link entry points.

## Notes

If authorization cannot be refreshed, withhold the payload and rebuild the visible list after the next verified connection. Do not send unfiltered data to be hidden by the receiving client.

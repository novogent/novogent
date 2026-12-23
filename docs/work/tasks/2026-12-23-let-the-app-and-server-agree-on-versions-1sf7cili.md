---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - elm681le
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:19:55.209Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:19:56.595Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:37.363Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
---

# Let the app and server agree on versions

## Objective

Stores update an app on their own schedule while each company updates its own server. The app must say plainly when the two do not fit.

## Scope

Extend the public `access.status` answer with the server version and the oldest app version it serves. The app holds the oldest server version it can use. Both rules live in `packages/core`. Show one page when the server is too old and another when the app is too old, each saying who has to act. Cover an answer from a server older than this contract. Ship the server half as early as possible, because servers that lack it can only be recognised by its absence.

Exclude the rule that the API stays compatible across releases. It starts with the first store release and belongs to the publishing plan.

## Acceptance criteria

- [ ] A server that answers without the new fields is treated as too old, not as unreachable.
- [ ] An app below the server's minimum shows the update page and sends no other request.
- [ ] A server below the app's minimum shows who can update it and lets the person switch workspace.
- [ ] The web and desktop apps keep working against the extended answer.

## Verification

Core tests for each version relation, including a missing field and a malformed version. An API test for the public answer without a session. A native spec for both pages against a stack that reports a chosen version.

## Evidence

<!-- Actual results go here. -->

## Notes

`NOVOGENT_VERSION` in `packages/api/src/version.ts` is the server's version today.

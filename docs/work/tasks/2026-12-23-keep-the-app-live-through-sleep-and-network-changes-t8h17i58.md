---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - 7snbggj4
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:19:58.489Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:00.170Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:37.978Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
---

# Keep the app live through sleep and network changes

## Objective

The phone shows the current state after it was locked, lost its signal or moved from Wi-Fi to mobile data, without repeating anything the person sent.

## Scope

Own the native transport: requests, the live socket at `LIVE_SOCKET_PATH`, uploads and downloads. `liveSocketLink` in `packages/core` opens a plain `WebSocket(url)` and relies on the browser's cookie, so give it a way to send the native session. Close the socket when the app leaves the foreground, reopen it on return and on a network change, and refresh what was missed.

Move client logic that native screens need from `apps/web` to `packages/core` as each feature task reaches it. Settle that pattern here with one feature and record it as an exemplar. The web moves to the shared version in the same change.

## Acceptance criteria

- [ ] The live socket opens with the native session and is refused without one.
- [ ] After the app returns from the background, the screen agrees with the server without a manual refresh.
- [ ] A message sent just before the connection dropped appears once.
- [ ] Moving between the local and outside address keeps the person signed in and the stream running.
- [ ] The web app uses the same shared code and its live specs still pass.

## Verification

Core tests for reconnect and repeated sends. Server tests for a socket with a valid, closed and missing session. A native spec that backgrounds the app during a reply, restores it, and cuts and restores the network. Run the affected web smoke specs.

## Evidence

<!-- Actual results go here. -->

## Notes

256 web files call the API directly and `packages/core` exports 22 hooks. Move logic per feature, never all at once.

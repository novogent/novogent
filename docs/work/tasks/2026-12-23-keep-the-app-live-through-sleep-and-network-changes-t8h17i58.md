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
  - at: 2026-12-24T15:27:00.656Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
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
- [x] After the app returns from the background, the screen agrees with the server without a manual refresh.
- [ ] A message sent just before the connection dropped appears once.
- [ ] Moving between the local and outside address keeps the person signed in and the stream running.
- [ ] The web app uses the same shared code and its live specs still pass.

## Verification

Core tests for reconnect and repeated sends. Server tests for a socket with a valid, closed and missing session. A native spec that backgrounds the app during a reply, restores it, and cuts and restores the network. Run the affected web smoke specs.

## Evidence

2026-12-24, local runtime on a simulated iPhone, iPad and Android phone against the isolated stack with the fake model. The full `pnpm smoke:native` run from a clean build passed 59 of 63; the four failures were faults of two specs, which passed on all their devices after the correction. The recordings of these runs are not kept.

Proven: `network`: a reply that goes on while the app is away is there on its return. On Android the network is also cut: the chat shows what happened meanwhile, and a message sent into the cut appears once.

Not run yet: The cut on iOS, whose simulator shares the Mac's network, a change between the home and the outside address during a reply, and the web's live specs.

## Notes

256 web files call the API directly and `packages/core` exports 22 hooks. Move logic per feature, never all at once.

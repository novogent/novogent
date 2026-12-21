---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - oyzh85fz
  - zo26f9lh
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:36.083Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:31:02.523Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:29.267Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:56.892Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T06:36:45.205Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T07:39:33.020Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T07:39:33.261Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Open one roster across healthy and offline machines

## Objective

Give a person one searchable team with visible machine labels where names collide. Keep the rest of the company usable if one Hermes stops answering.

## Scope

Own `packages/api/src/live/roster.ts`, `routers/roster.ts`, `bots.list`, `live.watch`, Bot images, `packages/core/src/roster.ts`, and web roster, palette, and shell. Discover profiles through each hub. Combine by stable Bot ID. Handle startup, refresh, section creation, filing, rename, removal and undo, recent activity, unread state, presence, availability, and last update. Keep the distinction between a home default and the company main Bot.

Aggregate results incrementally with bounded parallelism. Keep last verified entries visibly stale during outages. Avoid speculative deletion, a global attach queue, or timeouts that block other homes. Separate cache keys and subscription lifetimes by company and resource. Allow navigation to a known offline Bot with an accurate unavailable state.

## Acceptance criteria

- [x] A person sees both namesakes, with distinct images and the correct ongoing activity, and opens either by a deep link.
- [x] A slow machine cannot delay the first healthy list or monopolize chat attachment.
- [x] A partial refresh preserves unavailable members without creating duplicates on recovery.
- [x] An older snapshot or a late event from a removed home cannot overwrite new state.
- [x] A section holding Bots on different machines survives a rename, refresh, and undo without moving either namesake by accident.

## Verification

Trace `bots.list`, the live socket, and roster refresh through the shared reducer and actual web and desktop lists. Disconnect a host during startup, restore it, then remove a different Bot. Check a third home can join without restart. Verify single-home navigation has no redundant selector.

## Evidence

- `94c307d`, `624b37b`, `4bec04c`, `c2ada8e`, and `08d2b39` cover discovery, profile portraits, the company feed, filing, and namesake navigation. API tests covered a stalled primary with two healthy siblings, joining without restart, disconnect, reconnect, removal on a different home, rejection of a retired presence event, two picture payloads and ETags, and mixed section rename, refresh, undo, and conflicts. The final focused run passed 13 tests including teammate routing. Core roster and feed checks passed 20 tests.
- `pnpm hermes:contract` and `pnpm hermes:contract:multi` passed against Hermes 1.0.7 with the fake model. Two development roots on one Mac kept separate gateways, conversations, and settings. The loopback peer contract refused a lost target while the sibling stayed listed. A local TLS run admitted three verified companion profiles only after plugin and policy checks, then refused the old policy after reconnect.
- Browser smoke passed nine roster checks and five section and palette checks. A separate 390 px check and the desktop window rendered scripted same-name rows with distinct portrait bytes, activities and offline status over real Bot routes. Both opened each chat by its own deep link. All four targeted Electron checks passed, including wake during a reply and editing a Bot. Browser connection save, disable, reload, and removal passed separately.
- `91e3866` and `3d24927` cover readiness. Plugin doctor and 175 tests passed. `670f639`, `f9df8f0`, and `0fc2a63` cover window wake, delayed tool discovery, and the recipient's workspace. The blocked discovery regression failed before the fix and passed afterward. API, server, core, translations, web, desktop, Hermes, and end-to-end types passed in the shared checkout.

## Notes

Keep machine status distinct from a Bot being idle, busy, stopped, or waiting for a person. A successful discovery alone must not enable an unready Bot.

The two real homes ran on one Mac. The rendered namesake check scripted only the live roster and images. A physical second computer, real provider accounts, and native clients were outside these checks. The integrated journey must replace the scripted feed with a real second host.

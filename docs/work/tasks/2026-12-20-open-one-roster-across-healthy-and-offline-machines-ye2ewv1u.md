---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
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
---

# Open one roster across healthy and offline machines

## Objective

Give a person one searchable team with visible machine labels where names collide. Keep the rest of the company usable if one Hermes stops answering.

## Scope

Own `packages/api/src/live/roster.ts`, `routers/roster.ts`, `bots.list`, `live.watch`, Bot images, `packages/core/src/roster.ts`, and web roster, palette, and shell. Discover profiles through each hub. Combine by stable Bot ID. Handle startup, refresh, section creation, filing, rename, removal and undo, recent activity, unread state, presence, availability, and last update. Keep the distinction between a home default and the company main Bot.

Aggregate results incrementally with bounded parallelism. Keep last verified entries visibly stale during outages. Avoid speculative deletion, a global attach queue, or timeouts that block other homes. Separate cache keys and subscription lifetimes by company and resource. Allow navigation to a known offline Bot with an accurate unavailable state.

## Acceptance criteria

- [ ] A person sees both namesakes, with distinct images and the correct ongoing activity, and opens either by a deep link.
- [ ] A slow machine cannot delay the first healthy list or monopolize chat attachment.
- [ ] A partial refresh preserves unavailable members without creating duplicates on recovery.
- [ ] An older snapshot or a late event from a removed home cannot overwrite new state.
- [ ] A section holding Bots on different machines survives a rename, refresh, and undo without moving either namesake by accident.

## Verification

Trace `bots.list`, the live socket, and roster refresh through the shared reducer and actual web and desktop lists. Disconnect a host during startup, restore it, then remove a different Bot. Check a third home can join without restart. Verify single-home navigation has no redundant selector.

## Evidence

## Notes

Keep machine status distinct from a Bot being idle, busy, stopped, or waiting for a person. A successful discovery alone must not enable an unready Bot.

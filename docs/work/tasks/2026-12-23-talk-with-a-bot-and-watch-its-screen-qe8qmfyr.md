---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - wtbdgqic
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:07.195Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:08.936Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:39.519Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:04.388Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T01:07:34.265Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T12:27:38.063Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Talk with a Bot and watch its screen

## Objective

Voice notes, dictation, reading aloud, live calls and the Bot's computer screen work on the phone.

## Scope

Cover recording and playing voice notes, dictation into the composer, reading replies aloud, live calls in the modes the web offers, and the Bot's screen with its controls. The web's voice code uses browser audio worklets, so choose a native audio path that supplies the same frames to the shared call logic in `packages/core/src/voice`.

Handle permission refusal, an incoming phone call, headphones, Bluetooth, silent mode and a call that continues while the screen is locked. A Bot rings only inside the open app, under ADR-018.

## Acceptance criteria

- [ ] A recorded note plays back in the chat on the phone and the web.
- [ ] A live call carries speech both ways and lets the person talk over the Bot.
- [x] Refusing the microphone explains how to allow it and leaves typing usable.
- [ ] An interruption by another call pauses the conversation and lets the person resume.
- [ ] The Bot's screen opens, updates and takes the person's control where their rights allow.

## Verification

Native specs with the fake voice service and a recorded input on both systems. Cover refused permission, an interruption and a dropped connection. Record latency in a release build.

## Evidence

2026-12-25, local runtime on a simulated iPhone and a simulated Android phone against the isolated stack with the fake model. `pnpm smoke:native --all --ios --android` at 246263e2 passed 54 of 54, each of the 27 specs on both systems. The builds were made from that commit and reused earlier build output. The iPad last ran in full on 2026-12-24, before the latest fixes. The recordings of these runs are not kept.

Proven: `voice`: the voice sheet, a recording cancelled, a call folded and ended, and the computer's page. `asks`: a refused microphone is explained on Android and typing goes on.

Not run yet: Speech in either direction, an interruption and a recording sent again. The simulators cannot record in a run.

## Notes

Echo, Bluetooth and the real microphone need a physical phone and stay named gaps. No paid voice service without authorization.

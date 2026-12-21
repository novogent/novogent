---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
dependsOn:
  - h29yvbn8
  - gaewkv8s
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:37.251Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:31:44.161Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:57.806Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T10:08:45.531Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Route calls and computer sessions to the right Bot

## Objective

Let a person hear, talk to, and take over the intended Bot's computer on any supported machine.

## Scope

Own `voice`, `computer`, `bots.sendVoice`, `apps/server/src/voice-relay.ts`, `screen-relay.ts`, `packages/hermes/src/display.ts`, voice modules, shared clients, and their screens. Bind voice selection, setup, warm-up, transcription, notes, read-aloud, calls, and live audio to the chosen Bot. Negotiate the actual host's provider and capabilities.

Route screen setup, stills, stream, viewer lease, input, give-back, browser settings, and command environment selection to that Bot. Keep tickets single use and local. Bind socket origin, person, session, and viewer to the verified target. Stop sending audio, frames, or input on logout, revocation, and target change.

## Acceptance criteria

- [ ] Two simultaneous sessions never mix audio, pictures, or keyboard input across homes.
- [ ] A second viewer cannot acquire an existing lease by guessing or reusing its local ID.
- [ ] Ending a stream releases its resources without stopping the other host.
- [ ] An unsupported host explains its limitation without redirecting the call or execution environment.

## Verification

Exercise real socket routes, development audio, and screen takeover on a supported test host. Interrupt a call, change the selected Bot, and verify late frames are discarded. Test an expired viewer and a signed-out client. Separate live provider and device evidence from deterministic media fixtures.

## Evidence

## Notes

Only Novogent's authorized relays reach clients. Keep the product free of a user terminal. Retain the current host and container restrictions for the Bot's computer.

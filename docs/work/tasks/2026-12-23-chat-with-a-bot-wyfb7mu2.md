---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - nz1dg5zu
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:01.905Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:03.385Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:38.592Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:01.642Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T01:07:32.091Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T12:27:36.391Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Chat with a Bot

## Objective

A person holds a whole conversation with a Bot on the phone, as on the web.

## Scope

Use `useBotChat` and the shared timeline. Cover history and older pages, live replies, working steps, send, resend, queue, edit, send now, withdraw, stop and steer, quotes, reactions, pins, copy, search in the chat, drafts shared with other devices, slash commands, mentions, model choice, context use and chat export. Draw Markdown natively from `parseMarkdown` with code, tables and links.

Keep the composer above the keyboard, the reading place steady while a reply grows, and long histories smooth. Rich replies, files, voice and topics have their own tasks and show a clear placeholder until then.

## Acceptance criteria

- [x] A sent message streams its reply and matches the history after the app restarts.
- [x] Queued, edited, withdrawn and stopped messages end in the same state on the phone and the web.
- [ ] The keyboard never covers the composer or the last message on any tested device.
- [ ] Reading older messages does not jump when a new reply arrives.
- [x] A conversation of 1,000 messages scrolls without blank rows.
- [ ] VoiceOver and TalkBack read who wrote each message and announce a finished reply.

## Verification

Native specs on both systems for a reply, queue, edit, stop, search, draft and restart, with the web open on the same chat as a second client. Measure scrolling on the long history in a release build. A lost connection during a send is the negative case.

## Evidence

2026-12-25, local runtime on a simulated iPhone and a simulated Android phone against the isolated stack with the fake model. `pnpm smoke:native --all --ios --android` at 246263e2 passed 54 of 54, each of the 27 specs on both systems. The builds were made from that commit and reused earlier build output. The iPad last ran in full on 2026-12-24, before the latest fixes. The recordings of these runs are not kept.

Proven: `chat`: a reply, the same history after a restart, a passage found, and the box with Send above the keyboard. A chat of more than 1,000 messages was scrolled by hand-timed swipes on Android and iPhone: the bubbles keep their height, no row is blank at rest, and the reader keeps their place when the history is read again. `together`: a message that waits is changed, another taken back into the box, the reply stopped, and the server's history read as a second device agrees.

Not run yet: A reply that arrives during reading, and both screen readers.

## Notes

Bot access rules decide what the person may do. Reuse the server's answer and never repeat the rule in the client.

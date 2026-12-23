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
---

# Chat with a Bot

## Objective

A person holds a whole conversation with a Bot on the phone, as on the web.

## Scope

Use `useBotChat` and the shared timeline. Cover history and older pages, live replies, working steps, send, resend, queue, edit, send now, withdraw, stop and steer, quotes, reactions, pins, copy, search in the chat, drafts shared with other devices, slash commands, mentions, model choice, context use and chat export. Draw Markdown natively from `parseMarkdown` with code, tables and links.

Keep the composer above the keyboard, the reading place steady while a reply grows, and long histories smooth. Rich replies, files, voice and topics have their own tasks and show a clear placeholder until then.

## Acceptance criteria

- [ ] A sent message streams its reply and matches the history after the app restarts.
- [ ] Queued, edited, withdrawn and stopped messages end in the same state on the phone and the web.
- [ ] The keyboard never covers the composer or the last message on any tested device.
- [ ] Reading older messages does not jump when a new reply arrives.
- [ ] A conversation of 1,000 messages scrolls without blank rows.
- [ ] VoiceOver and TalkBack read who wrote each message and announce a finished reply.

## Verification

Native specs on both systems for a reply, queue, edit, stop, search, draft and restart, with the web open on the same chat as a second client. Measure scrolling on the long history in a release build. A lost connection during a send is the negative case.

## Evidence

<!-- Actual results go here. -->

## Notes

Bot access rules decide what the person may do. Reuse the server's answer and never repeat the rule in the client.

---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - wyfb7mu2
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:03.484Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:05.317Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:38.894Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:02.324Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T01:07:33.895Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T12:27:37.742Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Show rich replies and answer cards

## Objective

Everything a Bot puts in a reply can be read and answered on the phone.

## Scope

Draw request, plan, change, offer, scan, secret, teammate, routine and failure cards natively, with their answers and undo. Draw formulas, diagrams, live pages, previews and views in a WebView under ADR-025: no shared cookies or storage, no file access, no navigation, and messages only through the shared frame bridge. Text in a page never becomes app authority.

A secret typed on the phone goes straight to the server. It never enters the conversation, the keyboard's suggestions or a log.

## Acceptance criteria

- [ ] Each card kind the web can answer can be answered on the phone, once.
- [x] An answer given on another device closes the card here.
- [ ] A page in a reply cannot read the app's session, storage or files, or navigate the WebView.
- [ ] A secret reaches its destination and appears in no message, log or stored file.
- [ ] Formulas, diagrams and pages follow light and dark and the person's text size.

## Verification

Native specs on both systems for each card kind and each renderer. A hostile page that tries to navigate, read storage, call an unknown bridge message and imitate an answer. Check the web's frame tests against any change to the shared frame.

## Evidence

2026-12-25, local runtime on a simulated iPhone and a simulated Android phone against the isolated stack with the fake model. `pnpm smoke:native --all --ios --android` at 246263e2 passed 54 of 54, each of the 27 specs on both systems. The builds were made from that commit and reused earlier build output. The iPad last ran in full on 2026-12-24, before the latest fixes. The recordings of these runs are not kept.

Proven: `cards`: a question answered in the chat and a decision answered on For you, then read on the Decisions page. `together`: a decision answered on a second device closes on the phone. `asks`: a command allowed, a form of three questions, and a secret whose value reached the Bot's keys and showed nowhere in the chat. By hand on an iPhone: a card's field stays in view when the keyboard opens.

Not run yet: Offers, scans and views as cards, the hostile page, the server's logs after a secret, and the largest text in formulas and diagrams.

## Notes

The bridge in `packages/core/src/chat/frame.ts` already posts to `ReactNativeWebView`.

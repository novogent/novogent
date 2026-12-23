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
---

# Show rich replies and answer cards

## Objective

Everything a Bot puts in a reply can be read and answered on the phone.

## Scope

Draw request, plan, change, offer, scan, secret, teammate, routine and failure cards natively, with their answers and undo. Draw formulas, diagrams, live pages, previews and views in a WebView under ADR-025: no shared cookies or storage, no file access, no navigation, and messages only through the shared frame bridge. Text in a page never becomes app authority.

A secret typed on the phone goes straight to the server. It never enters the conversation, the keyboard's suggestions or a log.

## Acceptance criteria

- [ ] Each card kind the web can answer can be answered on the phone, once.
- [ ] An answer given on another device closes the card here.
- [ ] A page in a reply cannot read the app's session, storage or files, or navigate the WebView.
- [ ] A secret reaches its destination and appears in no message, log or stored file.
- [ ] Formulas, diagrams and pages follow light and dark and the person's text size.

## Verification

Native specs on both systems for each card kind and each renderer. A hostile page that tries to navigate, read storage, call an unknown bridge message and imitate an answer. Check the web's frame tests against any change to the shared frame.

## Evidence

<!-- Actual results go here. -->

## Notes

The bridge in `packages/core/src/chat/frame.ts` already posts to `ReactNativeWebView`.

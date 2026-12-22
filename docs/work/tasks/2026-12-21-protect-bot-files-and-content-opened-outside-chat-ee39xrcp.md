---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn:
  - z4nu4lkl
  - apigwdd7
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:45.501Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:46.194Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:11.889Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-22T03:18:47.808Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-22T11:51:06.425Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-22T11:51:07.612Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Protect Bot files and content opened outside chat

## Objective

Keep private Bot content protected when a person follows a link, opens a preview or uses a client outside the original chat.

## Scope

Trace audience ownership from creation to every read in [raw file delivery](../../../packages/api/src/files/raw.ts), file and workspace routes, Bot images, attachments, previews, exports, checkpoints and generated pages. Cover [app frames](../../../packages/api/src/apps/frame.ts), their bridge, voice, screen and computer relays wherever they expose Bot content. Use the same company, Bot and conversation checks for direct HTTP and socket access as for RPC.

Carry audience and provenance when a resource is copied or referenced. Keep openly published company assets usable within their chosen audience. Restrict host-wide resources that cannot be attributed safely.

## Acceptance criteria

- [x] The sender can open an attachment from the actual message and an intended participant can access a shared file.
- [x] An otherwise eligible user of the same Bot cannot access a private file through a copied URL, preview, export or alternate representation.
- [x] Denied listing, metadata and partial content requests disclose neither filenames nor object existence.
- [x] Opening a frame or starting a relay verifies the current recipient and origin before any data is delivered.
- [x] An old link cannot resolve to another person's content after a workspace switch, resource replacement or Bot move.

## Verification

Exercise the mounted server routes with distinct authenticated sessions and the same resource ID. Check response metadata and bytes, including direct downloads and a denied relay. Open an allowed and a copied attachment in the chat smoke flow. Test the frame bridge against an unrelated workspace.

## Evidence

**Behavior.** The server signs each file address with the Bot, its place on a computer and the conversation, and asks on every read whether the reader is in that conversation now. A copied address, a plain path and an address from before a Bot moved all read as no such file. An app's frame address holds only while the sign-in it was made for lasts. Only an owner browses the working folder. Whoever may give a Bot work uploads into the folder for task files and nowhere else. An owner can turn off a Bot's computer, signed-in accounts and working folder for conversations, and Hermes confirms it before a turn starts.

**Browser, development Hermes 1.0.8 and the fake model.** `shared-conversations.spec.ts` opens an attached file as a participant and asks for its copied address as somebody of the same Bot who was not picked, who gets no such file. `work-results.spec.ts` attaches a file to a task as a person who is no owner. `chat-composer.spec.ts` (25 of 25) sends pictures and documents and opens the previews.

**Tests.** The whole API suite had 764 of 765 passing; the one failure was a check that wants every such procedure to ask for the caller, on the new upload steps, and it passes after they do. `downloads`, `previews`, `attachments`, `raw`, `apps`, `frame` and `task-files` cover the same file for its person, another person of the Bot and an owner, after a change, after the right is gone and after a move, by status and bytes. `media-relay.test.ts` refuses a voice relay before Hermes hears of it and closes one when the right ends. `test_reach.py` covers the owner's switch.

**Limits.** A command a Bot runs on its computer reads whatever the server's user can, while the owner leaves the computer on. A file somebody already downloaded stays theirs. Files of the shared working folder have no owner of their own, so only an owner lists them. The frame of an app was not opened in the browser for this task. iOS and Android are not built.

## Notes

Keep ambiguous assets out of listings and downloads until ownership can be established. Block subsequent delivery on revocation. A server cannot recall bytes a recipient already downloaded.

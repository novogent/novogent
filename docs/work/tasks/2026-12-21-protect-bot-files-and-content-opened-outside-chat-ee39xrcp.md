---
schemaVersion: 1
status: in_progress
priority: high
owner: claude-db49507c-cedd-402c-8828-2b1d105e029b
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
---

# Protect Bot files and content opened outside chat

## Objective

Keep private Bot content protected when a person follows a link, opens a preview or uses a client outside the original chat.

## Scope

Trace audience ownership from creation to every read in [raw file delivery](../../../packages/api/src/files/raw.ts), file and workspace routes, Bot images, attachments, previews, exports, checkpoints and generated pages. Cover [app frames](../../../packages/api/src/apps/frame.ts), their bridge, voice, screen and computer relays wherever they expose Bot content. Use the same company, Bot and conversation checks for direct HTTP and socket access as for RPC.

Carry audience and provenance when a resource is copied or referenced. Keep openly published company assets usable within their chosen audience. Restrict host-wide resources that cannot be attributed safely.

## Acceptance criteria

- [ ] The sender can open an attachment from the actual message and an intended participant can access a shared file.
- [ ] An otherwise eligible user of the same Bot cannot access a private file through a copied URL, preview, export or alternate representation.
- [ ] Denied listing, metadata and partial content requests disclose neither filenames nor object existence.
- [ ] Opening a frame or starting a relay verifies the current recipient and origin before any data is delivered.
- [ ] An old link cannot resolve to another person's content after a workspace switch, resource replacement or Bot move.

## Verification

Exercise the mounted server routes with distinct authenticated sessions and the same resource ID. Check response metadata and bytes, including direct downloads and a denied relay. Open an allowed and a copied attachment in the chat smoke flow. Test the frame bridge against an unrelated workspace.

## Evidence

At `c52b74dd`, `apps/server/src/application.ts` mounts HTTP handlers alongside the API. Files and app frames have dedicated delivery code.

## Notes

Keep ambiguous assets out of listings and downloads until ownership can be established. Block subsequent delivery on revocation. A server cannot recall bytes a recipient already downloaded.

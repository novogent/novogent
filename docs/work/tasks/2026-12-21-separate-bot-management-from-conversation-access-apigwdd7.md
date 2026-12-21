---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - ye32da91
  - nb80jtqe
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:38.518Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:33.477Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:09.900Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
---

# Separate Bot management from conversation access

## Objective

Allow a trusted member to manage a specific Bot without giving that person control of other Bots, private conversations or access assignments.

## Scope

Apply the action policy to [Bot administration](../../../packages/api/src/routers/bot-admin.ts), settings, abilities, instructions, connections and profile lifecycle operations. Separate ordinary Bot edits from controls that can expose other people's data or expand authority, including tools, secrets, memory, machine settings, imports and templates.

Enforce the distinction in server handlers, Bot actions, audit and undo, then reflect it on the Bot page, settings, menus and desktop links. Keep existing company owner and last-owner protections. Conversation participants retain control of their own permitted turns.

## Acceptance criteria

- [ ] A manager can save an allowed setting for the assigned Bot and reopen the saved value.
- [ ] A member with messaging alone cannot change that setting from a direct request, a Bot action or a hidden screen.
- [ ] Management alone cannot open a personal transcript, read secrets or stop another person's private turn.
- [ ] A manager cannot grant access, alter their own authority through configuration or broaden it through import, clone or undo.
- [ ] Changing an owner role takes effect on the next protected operation without granting personal history to the new owner.

## Verification

Exercise the settings save from the real Bot page with distinct member and manager sessions. Call the protected procedures directly and inspect the persisted configuration and redacted audit record. Test one stale undo and a rejected owner change. Apply the plan's client checks to management controls.

## Evidence

At `c52b74dd`, Bot administration has a dedicated router and `packages/api/src/company/owner.ts` protects the last owner.

## Notes

Treat configuration that can redirect future private data as privileged. Return a clear refusal and preserve existing settings when the caller loses authority between opening and saving.

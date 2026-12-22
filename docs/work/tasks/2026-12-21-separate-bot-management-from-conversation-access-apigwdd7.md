---
schemaVersion: 1
status: done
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
  - at: 2026-12-21T23:47:44.412Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-22T00:15:21.325Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-22T00:15:22.241Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Separate Bot management from conversation access

## Objective

Allow a trusted member to manage a specific Bot without giving that person control of other Bots, private conversations or access assignments.

## Scope

Apply the action policy to [Bot administration](../../../packages/api/src/routers/bot-admin.ts), settings, abilities, instructions, connections and profile lifecycle operations. Separate ordinary Bot edits from controls that can expose other people's data or expand authority, including tools, secrets, memory, machine settings, imports and templates.

Enforce the distinction in server handlers, Bot actions, audit and undo, then reflect it on the Bot page, settings, menus and desktop links. Keep existing company owner and last-owner protections. Conversation participants retain control of their own permitted turns.

## Acceptance criteria

- [x] A manager can save an allowed setting for the assigned Bot and reopen the saved value.
- [x] A member with messaging alone cannot change that setting from a direct request, a Bot action or a hidden screen.
- [x] Management alone cannot open a personal transcript, read secrets or stop another person's private turn.
- [x] A manager cannot grant access, alter their own authority through configuration or broaden it through import, clone or undo.
- [x] Changing an owner role takes effect on the next protected operation without granting personal history to the new owner.

## Verification

Exercise the settings save from the real Bot page with distinct member and manager sessions. Call the protected procedures directly and inspect the persisted configuration and redacted audit record. Test one stale undo and a rejected owner change. Apply the plan's client checks to management controls.

## Evidence

- Local runtime, isolated smoke stack on the development Hermes: `pnpm smoke management` passed. A manager session and a member session used the Bot's own pages: the manager saved a role and found it after a reload, saw no chat and no memory, and the member with messaging alone found the chat and no setting. An owner took the right while the page was open; the save was refused with the reason, the draft stayed and Hermes kept the earlier value.
- API tests: `src/access/management.test.ts` calls the protected procedures directly as member, manager and owner. It covers a refused member save, a manager refused on history, stopping a turn, topics, passwords, the Bot's memory, connections, grants, copy, export, import and undo, a stale instructions undo (`NOT_UNDOABLE`), an owner role taken and given between two calls, and slash commands. With the access, actions, chat controls, Bot and knowledge tests: 44 of 44 passed.
- A slash command that changes the Bot is refused to a member both as a command and as a sent message, because Hermes runs a command it receives as text.
- The action log keeps the words of a call from a reader who may not open the conversation (`actions.test.ts`).
- Static: check-types of api, web, e2e and server, lint, `pnpm validate`, `pnpm db:check` (migration `20261221234910_bot_action_session`), `pnpm skills:check`, `pnpm agents:check`. Plugin: `pnpm hermes:plugin` passed.
- Open: a member can still ask the Bot itself to change its files with Hermes's own tools (terminal, skill writing). That belongs to the memory and conversation tasks. iOS and Android show no Bot rights.

## Notes

Treat configuration that can redirect future private data as privileged. Return a clear refusal and preserve existing settings when the caller loses authority between opening and saving.

---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - ye32da91
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:40.909Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:37.347Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:10.452Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
---

# Keep personal content out of shared Bot memory

## Objective

Prevent one person's private details from resurfacing in another person's turn through the same Bot's profile, tools or long-term memory.

## Scope

Trace what Hermes injects, searches, records and reuses across sessions. Include built-in profile memory, user notes, session search, learned skills, workspace files, background summaries and tools that read local state. Follow [memory service](../../../packages/memory/src/service.ts), the keeper, API runtime and `hermes-plugin/memory` with Honcho enabled and disabled.

Partition private context by verified company, person, Bot and conversation audience. Keep explicitly shared knowledge within its intended audience. Mark a profile ineligible for private multi-person use when an enabled capability cannot respect that boundary. Surface the reason and the safe configuration to its owner.

## Acceptance criteria

- [ ] A detail recorded in a personal turn is absent from another user's model input, recall results and automatic suggestions on the same Bot.
- [ ] Keeper review, consolidation and background work cannot move private content into team or company memory.
- [ ] Permitted shared knowledge remains available to its audience after restart without exposing personal history.
- [ ] An unscoped profile or tool capability that can retrieve other users' content prevents unsafe sharing before a second user can send.
- [ ] Disabling optional memory or losing a memory service cannot switch retrieval to an unfiltered profile source.

## Verification

Use distinct synthetic markers and inspect the context actually assembled for each recipient, including a direct search and a later turn. Exercise the development Hermes with the fake model and the isolated Honcho fixture where applicable. Run targeted memory tests and `pnpm hermes:plugin`. Record which profile features were isolated or refused.

## Evidence

Installed Hermes 1.0.7 has profile-level memory and session search. At `c52b74dd`, `packages/memory/src/keeper.ts` and the memory channel also process information across conversations.

## Notes

Application access cannot isolate arbitrary host commands or a machine administrator. State the trust boundary in product guidance. When machine-level separation is required, use a separately isolated runtime. Do not copy uncertain historical material into new memory scopes.

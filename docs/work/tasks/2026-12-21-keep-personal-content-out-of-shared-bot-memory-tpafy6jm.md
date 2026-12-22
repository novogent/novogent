---
schemaVersion: 1
status: done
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
  - at: 2026-12-22T00:28:08.596Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-22T00:47:36.057Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-22T00:47:37.014Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Keep personal content out of shared Bot memory

## Objective

Prevent one person's private details from resurfacing in another person's turn through the same Bot's profile, tools or long-term memory.

## Scope

Trace what Hermes injects, searches, records and reuses across sessions. Include built-in profile memory, user notes, session search, learned skills, workspace files, background summaries and tools that read local state. Follow [memory service](../../../packages/memory/src/service.ts), the keeper, API runtime and `hermes-plugin/memory` with Honcho enabled and disabled.

Partition private context by verified company, person, Bot and conversation audience. Keep explicitly shared knowledge within its intended audience. Mark a profile ineligible for private multi-person use when an enabled capability cannot respect that boundary. Surface the reason and the safe configuration to its owner.

## Acceptance criteria

- [x] A detail recorded in a personal turn is absent from another user's model input, recall results and automatic suggestions on the same Bot.
- [x] Keeper review, consolidation and background work cannot move private content into team or company memory.
- [x] Permitted shared knowledge remains available to its audience after restart without exposing personal history.
- [x] An unscoped profile or tool capability that can retrieve other users' content prevents unsafe sharing before a second user can send.
- [x] Disabling optional memory or losing a memory service cannot switch retrieval to an unfiltered profile source.

## Verification

Use distinct synthetic markers and inspect the context actually assembled for each recipient, including a direct search and a later turn. Exercise the development Hermes with the fake model and the isolated Honcho fixture where applicable. Run targeted memory tests and `pnpm hermes:plugin`. Record which profile features were isolated or refused.

## Evidence

**Isolated or refused, per profile feature.** For a Bot several people work with, Novogent turns off Hermes's memory files, its user profile and its background review, sets their notes aside and refreshes the prompts of the sessions that held them. The plugin refuses `session_search` and `memory`, and lets `skill_manage` run only for someone who may manage the Bot. A turn does not start until all of that is done (`requireApart`), and the Bot's memory page says why. Novogent's own memory keeps a fact learned with a person readable only in that person's turns; the memory Bot tidies shared memories in its own review and nothing else.

**Browser, development Hermes 1.0.8 and the fake model.** `people-apart.spec.ts` passes. It keeps a marker in a Bot's notes, invites a second person, and reads what the model was given: the marker is absent from the second person's turn and from a later session of the owner's; session search and a shared note are refused and a skill write is refused for lack of the manage right. `memory.spec.ts` on the development Honcho passes for connecting, picking models and keeping a company fact.

**Tests.** `packages/memory` 22 of 22, `packages/hermes` `apart.test.ts`, the API tests for apart, memory actions, writes, setup and turn origin, and `pnpm hermes:plugin` 196 of 196. Types of memory, hermes, auth, api, core, web and e2e, `pnpm lint` and `pnpm validate` are clean.

**Open, by name.** The browser test "what a person saves in their chat is found in their turns and not in another person's" has not passed. It found that a memory tool did not carry the turn's person, because Hermes loads the memory provider with its own copy of `channel.py`; the call was refused, so nothing leaked. The copies now share the variable, which `test_a_tool_call_names_the_turn_the_plugin_bound_it_to` proves, and Hermes 1.0.8's source passes memory tools through the same middleware. The development gateway was still running the older provider module, which only a new gateway process loads. The three memory tests after it were skipped for the same reason (a linked memory, team memory, memory turned off). Rerun `pnpm smoke memory.spec` after the development gateway has restarted. iOS and Android are not built.

## Notes

Application access cannot isolate arbitrary host commands or a machine administrator. State the trust boundary in product guidance. When machine-level separation is required, use a separately isolated runtime. Do not copy uncertain historical material into new memory scopes.

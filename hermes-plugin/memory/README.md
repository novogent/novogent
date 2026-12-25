# novogent-memory

A Hermes memory provider that gives each Bot memory of itself, the people and Bots it talks to, its groups and the company ([ADR-026](../../.agents/skills/novogent/decisions/026-memory-on-honcho.md)). The Novogent server keeps the memory in Honcho and records every write; this provider holds no Honcho client and no key and forwards everything to the server.

## Install and select

The server links this directory into a Bot's profile as `plugins/novogent-memory` and sets `memory.provider: novogent-memory`. Hermes loads it under a synthetic namespace, so it loads `../channel.py` by file path instead of importing it. The provider is available while `novogent/server.json` exists in the Hermes root.

## What it sends

Every call is a POST to the server's loopback address from `novogent/server.json` with the body `{"profile", "args", "session"}`, where `profile` is the profile the provider was initialized for and `session` the current Hermes session id.

| When                           | Route                   | `args`                                                                          |
| ------------------------------ | ----------------------- | ------------------------------------------------------------------------------- |
| `initialize` (3 s)             | `/plugin/memory/cards`  | `session_title`, `platform`; the answer's `context` is the system prompt block  |
| before each turn (4 s)         | `/plugin/memory/recall` | `query`, `session_title`, `author`; the answer's `context` is the turn's recall |
| after each turn, in background | `/plugin/memory/turn`   | `event_id`, `session_title`, `platform`, `author`, `user`, `assistant`          |
| a built-in memory write        | `/plugin/memory/mirror` | `event_id`, `action`, `target`, `content`, `previous`                           |
| a memory tool                  | `/plugin/tools/<tool>`  | the tool's arguments; the body also carries `session_title`                     |

The local channel authenticates the profile. The company server checks its binding and qualifies sessions by Bot ID. A queued write keeps the same `event_id` through delivery. The company records a digest before writing to Honcho and refuses to repeat an unconfirmed write.

`author` is `{"id", "name", "is_bot"}` from Hermes's turn author, or null for a turn without one. A turn is not sent from cron, fork or flush runs, nor by the memory Bot.

## Tools

Every Bot has `memory_search`, `memory_save`, `memory_share`, `memory_update`, `memory_forget` and `memory_ask`. `memory_share` writes nothing others read: it puts a card in the person's own chat, and only their yes there shares the sentence. A memory is named `own`, `team` (the Bot's nearest team) or `team:<lead>` (any team it is in), `group` or `company`, and to read also `all` or `below` (the teams under the Bot). Which teams a Bot is in follows the organization chart and can change mid-session, so the names are not an enum: the server checks each and refuses an unknown one with the names the Bot may use. The memory Bot, named by `novogent/memory.json` (`{"memory_bot": "<company Bot ID>"}`), also has `memory_sessions`, `memory_read_session` and `memory_consolidate`, and may name any memory: `bot:<company Bot ID>`, `team:<lead>`, `group:<room id>` or `person:<user id>`.

## When the server does not answer

Recall and cards come back empty, and a tool answers `{"ok": false, "error": ...}` telling the Bot to carry on without memory. When the server answers and its Honcho does not, the recall names the memories that are missing from it. A turn or a mirrored write is sent again with the same `event_id` for about nine minutes while the server is away or answers `{"kept": false}`, which it does only when Honcho kept nothing; after that, or when the session closes, it is dropped with a warning in the log. Nothing raises into the turn.

Tests: `hermes-plugin/tests/test_memory.py`, run by `pnpm hermes:plugin`.

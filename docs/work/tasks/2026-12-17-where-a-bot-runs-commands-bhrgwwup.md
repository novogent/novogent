---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn: []
plan: 3hkwmryl
reason: null
history:
  - at: 2026-12-17T07:47:12.627Z
    actor: claude-code-26bc0508
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-17T07:47:21.590Z
    actor: claude-code-26bc0508
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T07:47:21.810Z
    actor: claude-code-26bc0508
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T10:55:22.971Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T11:09:11.617Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T11:09:11.843Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
  - at: 2026-12-17T14:07:44.241Z
    actor: claude-code-e07f53e4
    action: transition
    from: done
    to: ready
    reason: Restate the platform gap without attributing it to a person
  - at: 2026-12-17T14:07:44.859Z
    actor: claude-code-e07f53e4
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-17T14:07:45.375Z
    actor: claude-code-e07f53e4
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T14:07:45.798Z
    actor: claude-code-e07f53e4
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Where a Bot runs commands

## Objective

The company owner chooses where a Bot runs its commands: on this computer or in a sandbox Hermes supports (Docker and the others it lists), so a company can keep a Bot's work away from the machine itself.

## Scope

Included: a section on the Bot's Computer page listing the places Hermes offers, which one the Bot uses, whether each is ready or needs setup, and Hermes's own settings for the chosen one; the change applies to that Bot only.

Excluded: installing Docker or a cloud sandbox for the person, and per-command choices.

## Acceptance criteria

- [x] The Bot's Computer page shows where the Bot runs commands and the other places Hermes offers.
- [x] Each place says whether it is ready or what it still needs, in Hermes's terms translated to plain words.
- [x] The owner can switch the Bot to a ready place, and the Bot's next command runs there.
- [x] Switching one Bot leaves the other Bots as they were.
- [x] A refused switch shows Hermes's reason and keeps the earlier place.
- [x] Every new string exists in Turkish and English, and the section passes the accessibility scan in light and dark.

## Verification

The Hermes-first check confirms `/api/tools/terminal/backends` and the write route, profile-scoped, on the development Hermes. API tests cover the list, a switch, a refused switch and the per-Bot scope. A smoke spec switches a development Bot between places with Hermes's answers mocked where a place is not installed, at 390 px in Turkish with the accessibility scan in light and dark. A command observed inside a real sandbox is a named gap unless Docker is available.

## Evidence

Commit 2ff3808 (`feat(api,web): choose where a Bot runs its commands`). Hermes-first rung 1: Hermes's dashboard serves `GET /api/tools/terminal/backends` and `PUT /api/tools/terminal/backend` per profile at 1.0.5; the gateway re-reads `terminal.backend` only for a client attaching to a chat, so `BotConnection.reattach` detaches and resumes each open chat (`session.detach`).

- Real move on the development Hermes, Docker 29.8.2 on macOS: bora's commands ran `on-the-host` while local; after `setCommandPlace`'s two calls (write, reattach) the next command answered `in-a-container` within 2 s, while ada stayed `local`; back on local the next command answered `on-the-host`. The probe set bora's `terminal.docker_image` to a local `python:3.13-slim` so no image was pulled, and bora's `config.yaml` was restored byte for byte afterwards.
- `pnpm hermes:contract` passed: the list marks the place in use, writing it changes nothing for the other Bot, an unknown backend is refused in Hermes's words, and a reattached Bot Chat runs a command on the host.
- `pnpm --filter @novogent/api test` 343 pass (`computer.test.ts`: the owner moves ada to a ready place, bora keeps its own, ada's chats are reattached; a place not ready is `PLACE_NOT_READY`; an unknown one is `PLACE_REFUSED` with Hermes's reason and the earlier place kept; a member reads and is refused a move before Hermes).
- Check-types of `@novogent/hermes`, `@novogent/api` and `web` exit 0; `pnpm lint` exit 0.
- `pnpm smoke computer.spec.ts -g "where ada runs commands"` passed: the real place in use (local), Hermes's answers mocked for Docker ready, SSH and Modal needing setup and a plugin's place unavailable in its own words, a move to Docker with its toast, a refusal showing Hermes's reason with Docker kept, and a place in use that stopped being ready; the section captured with the accessibility scan.
- Gap: Novogent offers no form for an SSH address or a Modal or Daytona key; those places say what they need (out of this task's scope: setting up a cloud sandbox for the person).
- Gap: a chat busy with a turn takes the new place when that turn completes; this path is covered by the code and not observed at runtime.
- Gap: iOS and Android.

## Notes

Technical names (Docker, backend) appear only on this detail page (AGENTS.md "Human words on main screens").

---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn: []
reason: null
history:
  - at: 2026-12-17T07:47:11.568Z
    actor: claude-code-26bc0508
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-17T07:47:22.961Z
    actor: claude-code-26bc0508
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T07:47:23.178Z
    actor: claude-code-26bc0508
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T07:47:23.400Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T12:04:41.782Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T12:04:42.021Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
  - at: 2026-12-17T14:06:56.395Z
    actor: claude-code-e07f53e4
    action: transition
    from: done
    to: ready
    reason: Restate the platform gap without attributing it to a person
  - at: 2026-12-17T14:07:09.602Z
    actor: claude-code-e07f53e4
    action: transition
    from: ready
    to: draft
    reason: Restate the platform gap without attributing it to a person
  - at: 2026-12-17T14:07:10.155Z
    actor: claude-code-e07f53e4
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T14:07:21.951Z
    actor: claude-code-e07f53e4
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T14:07:22.747Z
    actor: claude-code-e07f53e4
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T14:07:46.611Z
    actor: claude-code-e07f53e4
    action: transition
    from: in_progress
    to: done
    reason: null
  - at: 2026-12-17T14:08:02.992Z
    actor: claude-code-e07f53e4
    action: transition
    from: done
    to: ready
    reason: Restate the plan acceptance without attributing it to a person
  - at: 2026-12-17T14:08:03.501Z
    actor: claude-code-e07f53e4
    action: transition
    from: ready
    to: draft
    reason: Restate the plan acceptance without attributing it to a person
  - at: 2026-12-17T14:08:03.988Z
    actor: claude-code-e07f53e4
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T14:08:04.492Z
    actor: claude-code-e07f53e4
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T14:08:04.867Z
    actor: claude-code-e07f53e4
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T14:08:05.290Z
    actor: claude-code-e07f53e4
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Close the gaps to the Hermes desktop app

## Objective

The company owner and the people on the team can do in Novogent's own interface everything the Hermes Agent desktop app (v1.0.6) offers that serves running a company with Bots: update Hermes without a terminal, reach Bots on every messaging platform Hermes supports, undo a Bot's file changes, branch a conversation, search and export chats, see the server's health, choose where a Bot runs commands, keep the computer awake while Bots work, and manage queued and background requests. Each capability comes from Hermes and is shown in Novogent's own screens, so an installation never needs the Hermes desktop app or a terminal for them.

## Scope

Included, one task each:

- Update Hermes from Settings, Server, waiting for working Bots when asked.
- Every messaging platform Hermes offers for a Bot, beside the guided Telegram and WhatsApp setups.
- File checkpoints of a Bot's turn: what changed, the difference, and restoring files.
- Branching a Bot Chat or topic from a message into a new topic.
- Search through the content of every chat a person can open.
- Exporting a Bot Chat or topic as Markdown, HTML or JSON.
- Server health in Settings, Server: logs, configuration issues and a security audit.
- Where a Bot runs commands (this computer or a sandbox Hermes offers).
- Keeping the computer awake while Bots work.
- Editing and sending queued messages, and background requests.

Excluded, by product rule or because they serve one developer rather than a company: a terminal pane, git review and worktrees, the preview browser, importing other assistants' sessions, split panes and the floating HUD, themes and fonts outside the design tokens, pets, the memory graph, the wake word, Mixture of Agents, Nous billing, Hermes Cloud and connecting to several machines. Native (iOS and Android) screens stay a named gap.

## Delivery strategy

The tasks are independent and run one at a time in the order of their priority and listing, each finished, checked and committed before the next starts. Every task begins with the Hermes-first check (AGENTS.md "Hermes first, for capabilities"): the capability is a Hermes gateway method or dashboard API, confirmed served at the installed version on the shared gateway against the development Hermes before any Novogent code; a method the shared gateway refuses is reported and the task goes through Hermes's own alternative or is declared unsupported in the interface. Each task carries its procedure (zod-validated, the right builder), its web screens from the shared components and tokens, Turkish and English strings, one smoke spec for its new flow and the owning packages' checks, then its own commit naming the rung. Desktop gets every capability through the web app it shows; desktop-only pieces are named in their task.

No task runs an update, turn, restart or profile change on a production Hermes home; a Hermes update is never run from this repository, because the development Hermes shares the installed Hermes code with the production home, so update flows are proven with fixtures and mocked routes. Nothing is pushed without explicit authorization and a green `pnpm run ci`.

## Acceptance criteria

- [x] Every member task is done, or cancelled with a recorded, accepted reason.
- [x] `pnpm run ci` passes on the commit that closes the last task.
- [x] The final report names, per task, the layers tested (static, unit, contract, smoke, local runtime) and the layers not tested, iOS and Android included.

## Verification

Integration proof is `pnpm run ci` on the final commit plus each member task's own evidence. The plan is not done while any task's required proof is missing.

## Evidence

- Every member task is done with its own evidence in its record: 2n4ap2ve (`1ac5e88`), 1m06wp29 (`691fb00`), 02xz8oi1 (`6bbd3a1`), 08qj76lk (`1bfaada`), o4f6ekqr (`ca77ab1`), qpspkqna (`2f44688`, `aa19c9a`), 03lgtbw0 (`d57794f`), bhrgwwup (`2ff3808`), nbstse7b (`676fa55`), iknnys8r (`e41d6e6`, `ec35322`).
- `pnpm run ci` passed every step on `fbeea08` (lint, format, agents, skills, work, emoji, deps, migrations, ctx, validate, dupes, deadcode, turbo types, tests and build), recorded in `.cache/ci/`. The two earlier runs failed on a clone between the two queue procedures (fixed in `ec35322`) and a type error in the desktop export test (fixed in `fbeea08`).
- Layers per task, as each record states: every task has its owning packages' typechecks and tests, a smoke spec on the isolated stack at 390 px in Turkish with the accessibility scan in light and dark, and, where it calls Hermes, a `pnpm hermes:contract` step against the development Hermes 1.0.5 with the fake model. Not tested: a real Hermes update (never run from this repository), a real messaging service, the systemd journal read and keep-awake on Linux and Windows, a busy chat taking a new command place at runtime, the failed background card in a browser, and every iOS and Android screen.

## Notes

Source of the comparison: the Hermes v1.0.6 desktop source and documentation (tag `v1.0.6`, commit `bfc3c81`), compared on 2026-12-17 with Novogent's routers, screens and strings. The installed Hermes is v1.0.5; every Hermes method these tasks use was found in its source, and served status on the shared gateway is checked per task.

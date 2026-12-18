---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn: []
plan: 3hkwmryl
reason: null
history:
  - at: 2026-12-17T07:47:11.699Z
    actor: claude-code-26bc0508
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-17T07:47:18.461Z
    actor: claude-code-26bc0508
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T07:47:18.687Z
    actor: claude-code-26bc0508
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T07:47:23.620Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T08:04:35.929Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T08:04:36.163Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Update Hermes from Settings

## Objective

The company owner updates the installation's Hermes from Settings, Server, without a terminal: Novogent shows whether a newer Hermes exists, runs Hermes's own update when asked, waits for working Bots to finish when the owner wants that, and comes back connected to the updated Hermes. Today the page tells the owner to run a command on the server, which breaks AGENTS.md "No terminal for users".

## Scope

Included: the update check, starting the update now or once the Bots are idle, cancelling while it waits, streaming Hermes's progress lines, showing the version before and after, reconnecting Novogent's server to the updated gateway, and the failure path with Hermes's own message and the repair link. The update runs through Hermes's dashboard API (`/api/hermes/update`, `/check`, `/active-work`, `/cancel`) on the server, owner only, so Bots reach it through the same procedure.

Excluded: updating Novogent itself, update channels, automatic or scheduled updates, and the Hermes compatibility table.

## Acceptance criteria

- [x] Settings, Server shows the installed Hermes version and, from Hermes's own check, whether a newer one exists.
- [x] The owner can start the update; when Bots are working, the page offers to wait until they finish or to stop their work and update now, and a waiting update can be cancelled.
- [x] The page streams the update's progress and ends with the new version shown and the Bots reachable again, without a manual restart.
- [x] A failed update shows Hermes's own message and the way to the repair, and Novogent keeps answering.
- [x] The instruction to run a command on the server is gone from Settings.
- [x] Only the company owner can see and start an update; another person is refused by the API.
- [x] Every new string exists in Turkish and English, and the page passes the accessibility scan in light and dark.

## Verification

API tests for the new procedures against a fake Hermes API: the check, an update that waits for active work, a cancel, a failure, and a refusal for a person who is not the owner. A smoke spec drives Settings, Server through its real route with the update routes mocked, from the offer to the finished state and to the failure state, at 390 px in Turkish with the accessibility scan in light and dark. Owner checks: `pnpm --filter @novogent/api check-types`, `pnpm --filter web check-types`, the touched packages' tests. A real Hermes update is never run from this repository (the development Hermes shares the installed Hermes code with the production home), so a real update is a named gap.

## Evidence

Delivered in 1ac5e88 (`feat(api,web): update Hermes from Settings`).

- Hermes-first, source review of the installed Hermes v1.0.5: `hermes_cli/web_routers/actions.py` serves `/api/hermes/update` (start, `force`/`escalate`), `/check`, `/cancel`, `/active-work`, `/receipt` and `/api/actions/hermes-update/status` (wait state, cancel state, receipt summary); `update_wait.py` and `update_receipt.py` define the waiting and outcome vocabulary; `dashboard_procs.py` shows the update stops a port-0 `hermes serve` without respawning it, which the server's API host survives by starting again on its next call.
- Fixture execution: `packages/api/src/hermes-update.test.ts` passes 6 of 6 against a stand-in for Hermes's update routes that parses with the real zod schemas: waiting for two Bots' work, then fitted once to the version the receipt names; a refused start and a failed run end with Hermes's words and are never fitted; a cancelled run; a run that goes quiet ends as lost; stop-work and cancel send the action id and a 409 answers false; a member is refused all four procedures before any Hermes call; the check reports `here`/`elsewhere`/`notInstalled`, and a server without an installation starts no update.
- Static checks: `pnpm --filter @novogent/hermes check-types`, `pnpm --filter @novogent/api check-types`, `pnpm --filter web check-types` and `pnpm lint` pass.
- Browser on the smoke stack (development Hermes, fake model, update routes mocked at the network): `settings.spec.ts` "the server and about screens read Hermes's status" and "the owner updates Hermes from Settings" pass at 390 px in Turkish with the accessibility scan in light and dark (states `server`, `server-hermes-update-waiting`, `server-hermes-update-failed`): the offer, the press starting the update, the page following again without starting another, stop-work, the restart wait ending on the new version, and the failure with Hermes's words and the repair button.

Named gaps: a real Hermes update is never run from this repository, so the API host restart in the middle of a real run, the receipt read after it, and the repair steps and server restart that follow a real update are unobserved. The cancelled ending was reached in the fixture test, not in the browser. iOS and Android are not built (native work is closed); the desktop app shows the same web page and was not run separately.

## Notes

Existing pieces: `settings.hermesUpdate` reads Hermes's update status; `restartLater` and the repair stream in `packages/api/src/hermes-repair.ts` show how a long server job streams to the page.

---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - 9nebvpe4
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:34.730Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:28:39.281Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:28.546Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:55.058Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-20T23:48:23.707Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-20T23:55:39.220Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-20T23:55:39.464Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
  - at: 2026-12-20T23:55:56.835Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: done
    to: ready
    reason: Format the coverage table through the work editor after the staged format check rejected it.
  - at: 2026-12-20T23:55:57.100Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-20T23:55:58.208Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-20T23:55:58.446Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Account for every existing feature and entry point

## Objective

Give every shipped capability a named owner and an observable check so a successful remote chat cannot mask a broken company feature.

## Scope

Trace `packages/api/src/routers/index.ts` through actual procedures, builders, OpenAPI, `bot-calls.ts`, `bot-action-lines.ts`, and consumers. Reconcile `pnpm ctx unit @novogent/api` with the live router definition. Cover protected, public, signed-in, person, and owner paths. Include actions the Bot catalog excludes.

Inspect `apps/server/src/index.ts`, socket upgrades, workers, plugin routes and hooks, storage, generated routes, PWA, desktop, installers, and containers. Find every use of a profile as identity, a process-wide home, a global cache, and a local file or port. Classify each operation as company-wide, installation-specific, Bot-specific, or an aggregate. Assign its consumer, failure case, and evidence to a member task. Keep that mapping in work Notes and existing owner tests. Derive lists from registrations rather than keeping a second API catalog.

## Acceptance criteria

- [x] Every mounted operation has an owner, a scope, an entry point, and a test or a named missing case assigned to a task.
- [x] A reviewer can trace an indirect plugin event, a webhook, a scheduled action, and a signed file download without relying on the router inventory.
- [x] A missing or newly added operation surfaces in the final comparison.

## Verification

Compare router keys and procedures against the action catalog and the three API procedure references. Use `pnpm ctx consumers HermesHub`, `pnpm ctx consumers botIdSchema`, and `pnpm ctx impact apps/server/src/services.ts`. Verify the comparison with one deliberately omitted entry in a temporary fixture. Record differences and exact sources.

## Evidence

- `apps/server/src/index.ts` mounts the same appRouter for RPC, OpenAPI and socket calls. The implementation snapshot has 49 keys and 417 operations. `pnpm ctx unit @novogent/api` found 234 protected, 111 owner, 38 signed-in, 31 person and 3 public procedures. The runtime catalog from `actionsOf(appRouter)` includes all 417, with 46 explicit refusals. Compared names with ACTION_LINES and the three procedure tables. Removed the obsolete voice.speak row and covered the 125 missing entries plus apps.backend added during review.
- Checked the plan table by exact path before router prefix. Each operation has one owner. The publication row now covers 23 paths including apps.backend under m1wm8rnc. All other counts matched. An omitted bots.send in a temporary list failed comparison. The new assertion in `packages/api/src/bot-calls.test.ts` compares the mounted catalog, including blocked calls, against documented names and requires a description. All 21 tests in that file passed. `pnpm skills:check` passed.
- `pnpm ctx consumers HermesHub` found 8 runtime consumers and 113 type consumers. `pnpm ctx consumers botIdSchema` found 49 runtime consumers including desktop. `pnpm ctx impact apps/server/src/services.ts` reached 15 declarations in eight files. These counts do not cover indirect calls. Reviewed direct mounts, workers and relay handlers separately. This audit assigns execution checks to the feature tasks. It establishes no multi-host behavior.
- The independent API typecheck encountered concurrent edits in the app backend schema and its consumers. The latest failures were in apps.test.ts, apps/desk.ts and bot-action-lines.ts. The procedure test passed again with the new action. Recheck types against the completed backend change.

## Notes

Start with the plan's coverage table. Recheck additions since its snapshot, including skill publishing and company app actions. If a capability has no owner, repair the plan scope through the work engine before continuing.

Apply the plan's path precedence to the following scopes. The procedures reference names the actor and input. For every path the member task must check a normal call through its app or Bot caller and the stated failure through that same caller.

| Scope        | Consumer and failure to exercise                                                                                                                                                                                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Company      | Access, invitations, identity, setup state, appearance, policy, organization, audit, goals, decisions, reports, cards, activity, app records, notification preferences, service settings and template catalog share one server. Reject a foreign session, duplicate deadline, or second setup. A company write with machine effects also needs per-target receipts.            |
| Installation | Accounts, local models, installation settings, maintenance, new profiles, group rooms, boards, listeners, plugin and tool installs, per-home storage, jobs and credential stores resolve a bound home. An unreachable home cannot redirect a write to the main Bot. A room, job or card id alone cannot select its home.                                                       |
| Bot          | Chat and topics, answers, requests, pins, lookout, private memory, files and checkpoints, instructions, skill and model choices, channels, credentials, voice and computer sessions follow the bound Bot. Reject a reused local name or stale request. A person's device submits scans and secrets only for the original target.                                               |
| Aggregate    | Roster, live events, usage, organization state, budget stops, search, routine and board lists, transfer, diagnostics, backup and recovery report missing homes. A missing source must never imply zero spend, a deletion, a complete archive or a successful pause. Shared workspace, app, template, memory and peer flows resolve the source and each destination separately. |

Direct entry points outside the procedure list, relative to `packages/api/src/` unless stated otherwise.

- 9ikn3398 and p2mnrhms. `hermes-plugin/actions.py` to `apps/server/src/index.ts` ACTION_ROUTE, `company/channel.ts` and `company/actions.ts`. Extend actions.test.ts for revoked senders and equal local names. Cover TOOL_ROUTE, approval, memory, reply, plugin HTTP and audio routes with the same trust check.
- 449vym59. HOOK_ROUTE forwards signed bytes through `routines/hook-route.ts`. Its three tests include lost response without automatic replay. Verify the owning listener, signature and job with another listener present.
- p2mnrhms. `company/start.ts` schedules `company/decisions.ts` deadlines. Extend decisions.test.ts through a disconnect after submission but before deliveredAt. Resolve the original card and deliver once.
- zo26f9lh, m1wm8rnc, ob824j3r, 1rarhkyg and ye2ewv1u. FOLDER_FILE_ROUTE uses the person's session and Range in `files/raw.ts`. APP_FRAME_ROUTE verifies a signed version in `apps/frame.ts`. Extend raw.test.ts and apps.test.ts for crossed bindings. Check template links, backup downloads and Bot images independently. Bind apps.backend publication, execution and undo to a verified host.
- 9vwa5slu and msdd7omn. Split the hub in `apps/server/src/services.ts`, socket relays, memory/runtime, routers/computer, hermes-update, hermes-repair and company/teammates state by actual owner. Check cancellation and stale events on live RPC, screen and voice sockets.
- gel27uhr, zm07g8nr and 1rarhkyg. Check push/start, awake and backup workers once per company. Follow push-worker.js, routeTree.gen.ts and desktop main through a second company. Verify installer server-env, CLI serve, Docker Compose and backup restore select the intended roots. No real notification or restore during this audit.

At final comparison run the catalog test, repeat ctx unit, compare all plan selectors and counts to the current router, then repeat the index.ts mount and worker comparison, including the plugin dashboard and generated client routes.

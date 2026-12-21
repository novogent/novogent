---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn:
  - kptza4sb
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:37.440Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:31.517Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:09.622Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T23:16:56.858Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T23:47:15.111Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T23:47:16.037Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Limit Bot actions to the rights of the caller

## Objective

Keep a Bot within the calling person's current rights throughout a turn, including work passed to another Bot or resumed after a delay.

## Scope

Carry verified company, person, acting Bot, conversation and target through [Bot calls](../../../packages/api/src/bot-calls.ts), company turn and channel handling, [plugin authority](../../../hermes-plugin/authority.py) and action execution. Bind authority to the originating submission. Compare it with the live grant and the executing Bot's permitted action when the effect occurs. Apply the same decision to discovery, direct invocation and retries.

Keep autonomous routines within their own recorded scope. Preserve existing budgets, approval boundaries, person-only inputs and secret handling. Separate transport authorization from access to the named resource.

## Acceptance criteria

- [x] A permitted Bot action through the plugin reaches the intended target with the initiating person's identity.
- [x] An action absent from the caller's permissions remains unavailable through both tool discovery and direct execution by name.
- [x] Concurrent turns from two people on one profile never exchange authority, including after a handoff.
- [x] A missing, stale or mismatched origin causes no write, external delivery or dispatch as an owner.
- [x] A scheduled run uses its recorded authority and stops if that authority has been withdrawn before execution.

## Verification

Test the real `find_novogent_action` and `run_novogent_action` entry points with independent turns, a queued retry and an owner-only operation. Assert the resulting change on success and count downstream calls on denial. Run the affected API tests and `pnpm hermes:plugin` with the development fixtures.

## Evidence

- **Identity and target.** `packages/api/src/company/origin.test.ts` calls the plugin's entry (`executePlugin`) for `find_novogent_action`, `run_novogent_action`, `assign_work`, `check_authority` and `note_work`. Two people's turns on one Bot, sent together, each change their own setting. `pnpm smoke bot-actions` (3 of 3) does the same on the development Hermes: the owner's request changes the company's colour and is recorded as asked by them.
- **Discovery and direct execution.** The same file searches as a member: an owner's action comes back without its input and with the reason, an action leaves the search as soon as the right is taken away, and running it by name is refused. The smoke spec refuses a member's request for the owner's setting.
- **Concurrent turns and hand-over.** A call from the owner's ended turn that arrives in a member's turn acts for nobody. A card records who gave it (`board.test.ts`), and its worker has that person's rights only while the card is that Bot's.
- **Missing, stale or mismatched origin.** A turn that is unknown, ended or not named writes no goal and hands over no card; the test counts zero requests to Hermes.
- **Scheduled runs.** In the smoke spec a member's routine saves a goal, the owner takes the member's right to assign, and the next run saves nothing. The member's chat then cannot make a routine with Hermes's own `cronjob_manage`.
- **Checks.** `pnpm hermes:plugin` passed with 189 plugin tests. The API's access, company, router, template and Bot call tests passed (266), and so did `check-types` of `@novogent/api`, `@novogent/e2e` and `server`, `pnpm lint`, `pnpm validate`, `pnpm db:check`, `pnpm skills:check` and `pnpm agents:check`.
- **Not exercised.** A card's worker on a running Hermes, a queued turn after a server restart, and a companion computer's turn; their paths have unit tests or share the code above. On a single home a routine's withdrawn right stops its run only while Novogent's server runs. Hermes's `message_agent` and the plugin's `ask_teammate` are `oyac0jsj`.

## Notes

Do not trust a person ID in model arguments or infer the sender from the last active user of a profile. Invalidate ambiguous queued work and allow a fresh authorized submission.

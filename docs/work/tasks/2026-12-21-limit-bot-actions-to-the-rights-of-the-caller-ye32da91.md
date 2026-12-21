---
schemaVersion: 1
status: ready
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
---

# Limit Bot actions to the rights of the caller

## Objective

Keep a Bot within the calling person's current rights throughout a turn, including work passed to another Bot or resumed after a delay.

## Scope

Carry verified company, person, acting Bot, conversation and target through [Bot calls](../../../packages/api/src/bot-calls.ts), company turn and channel handling, [plugin authority](../../../hermes-plugin/authority.py) and action execution. Bind authority to the originating submission. Compare it with the live grant and the executing Bot's permitted action when the effect occurs. Apply the same decision to discovery, direct invocation and retries.

Keep autonomous routines within their own recorded scope. Preserve existing budgets, approval boundaries, person-only inputs and secret handling. Separate transport authorization from access to the named resource.

## Acceptance criteria

- [ ] A permitted Bot action through the plugin reaches the intended target with the initiating person's identity.
- [ ] An action absent from the caller's permissions remains unavailable through both tool discovery and direct execution by name.
- [ ] Concurrent turns from two people on one profile never exchange authority, including after a handoff.
- [ ] A missing, stale or mismatched origin causes no write, external delivery or dispatch as an owner.
- [ ] A scheduled run uses its recorded authority and stops if that authority has been withdrawn before execution.

## Verification

Test the real `find_novogent_action` and `run_novogent_action` entry points with independent turns, a queued retry and an owner-only operation. Assert the resulting change on success and count downstream calls on denial. Run the affected API tests and `pnpm hermes:plugin` with the development fixtures.

## Evidence

At `c52b74dd`, Bot calls derive a person from turn state. The plugin and company channel already carry authority and budget information.

## Notes

Do not trust a person ID in model arguments or infer the sender from the last active user of a profile. Invalidate ambiguous queued work and allow a fresh authorized submission.

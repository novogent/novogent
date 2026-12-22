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
  - at: 2026-12-21T22:10:39.812Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:35.385Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:10.192Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-22T00:27:57.421Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-22T00:28:06.748Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-22T00:28:07.693Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Allow directed messages between selected Bots

## Objective

Let a Bot contact several approved Bots on the same or another enrolled machine while preserving direction, caller authority and the intended reply audience.

## Scope

Connect directed links in Organization to [teammate routing](../../../packages/api/src/company/teammates.ts), the Hermes adapter, [plugin messaging](../../../hermes-plugin/teammates.py) and the receiving side. Resolve every local name, peer and fan-out recipient to an enrolled company Bot. Require the exact outgoing link and the initiating person's applicable right to the destination for a personal request. Recheck both before delivery.

Inspect the installed Hermes paths for `message_agent`, `ask_teammate` and relay delivery. Reuse verified transport. Close any unguarded native route for restricted turns if the installed version cannot enforce the decision. Keep private history out of the recipient's canonical chat.

## Acceptance criteria

- [x] Two permitted destinations receive the intended request, including one on another home with a duplicate profile name.
- [x] A reply returns only to the verified requester and grants no right to start a reverse conversation.
- [x] A reverse, transitive, foreign or unauthorized fan-out target receives zero messages, even through the native tool path.
- [x] A relay cannot expand the initiating person's rights or forward the source transcript as implicit context.
- [x] Retries and cycles cannot duplicate a delivery or keep a chain running beyond its budget. A removed link stops further dispatch.

## Verification

Exercise the real plugin and gateway through the isolated two-home contract. Inspect the receiving sessions and delivery counts for a permitted link, a denied reverse request and a replay. Run `pnpm hermes:plugin` and the applicable `pnpm hermes:contract` and `pnpm hermes:contract:multi` checks for adapter changes.

## Evidence

Baseline: `f478d0ad`. Installed Hermes 1.0.8, development homes and the fake model only.

- `pnpm hermes:contract:multi` passed, with a new part in `packages/api/scripts/binding-contract.ts`: between the namesakes `ada` on two real gateways, a linked question arrives once in the other home's Bot Chat although it is asked twice in one turn, and its reply returns to the Bot that asked. The reverse direction, a turn without a person and a removed link are refused, and the receiving sessions hold no line of them. One earlier run failed on an unrelated fake reply in the two-home part, before this one; the next runs passed.
- `pnpm smoke bot-links` passed: Hermes's own `message_agent` in the browser reaches a linked Bot, and is refused in reverse, for a person who may talk with the first Bot alone, and after the link is removed. The other Bot's history holds none of the refused messages.
- `pnpm hermes:plugin` passed (195 tests), with the gate closed while the server is away, for peer names, for a mixed list of recipients and for a routine's delivery into another Bot's chat.
- `origin.test.ts` and `teammates.test.ts` passed: a transitive link gives nothing, one refused name stops the whole call, and a link that goes between the check and the send stops the send. A Bot that was asked acts for nobody, so it reaches no further Bot; three questions per session and teammate in half an hour stay the limit.
- `pnpm validate` and `pnpm skills:check` passed.

Open: `pnpm hermes:contract` stops at its check of `prompt.replace_queued`, which Hermes 1.0.8 answers differently, before it reaches its teammate part. The browser spec covers that path on the same home. A routine's `deliver: room:<id>` belongs to shared conversations.

## Notes

Correlate replies to one live request. Reject ambiguous identities before contacting a home. A reporting line carries no messaging permission.

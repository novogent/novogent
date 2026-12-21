---
schemaVersion: 1
status: ready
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
---

# Allow directed messages between selected Bots

## Objective

Let a Bot contact several approved Bots on the same or another enrolled machine while preserving direction, caller authority and the intended reply audience.

## Scope

Connect directed links in Organization to [teammate routing](../../../packages/api/src/company/teammates.ts), the Hermes adapter, [plugin messaging](../../../hermes-plugin/teammates.py) and the receiving side. Resolve every local name, peer and fan-out recipient to an enrolled company Bot. Require the exact outgoing link and the initiating person's applicable right to the destination for a personal request. Recheck both before delivery.

Inspect the installed Hermes paths for `message_agent`, `ask_teammate` and relay delivery. Reuse verified transport. Close any unguarded native route for restricted turns if the installed version cannot enforce the decision. Keep private history out of the recipient's canonical chat.

## Acceptance criteria

- [ ] Two permitted destinations receive the intended request, including one on another home with a duplicate profile name.
- [ ] A reply returns only to the verified requester and grants no right to start a reverse conversation.
- [ ] A reverse, transitive, foreign or unauthorized fan-out target receives zero messages, even through the native tool path.
- [ ] A relay cannot expand the initiating person's rights or forward the source transcript as implicit context.
- [ ] Retries and cycles cannot duplicate a delivery or keep a chain running beyond its budget. A removed link stops further dispatch.

## Verification

Exercise the real plugin and gateway through the isolated two-home contract. Inspect the receiving sessions and delivery counts for a permitted link, a denied reverse request and a replay. Run `pnpm hermes:plugin` and the applicable `pnpm hermes:contract` and `pnpm hermes:contract:multi` checks for adapter changes.

## Evidence

Source review at `c52b74dd` found distinct topic and cross-home routes. Installed Hermes 1.0.7 also supports direct profile messaging through `message_agent`.

## Notes

Correlate replies to one live request. Reject ambiguous identities before contacting a home. A reporting line carries no messaging permission.

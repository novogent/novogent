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
  - at: 2026-12-21T22:10:36.533Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:29.962Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:09.333Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
---

# Give each member a roster and a primary Bot

## Objective

Let an owner assign Bots when inviting someone or later in Organization. Each member lands on their chosen available Bot and sees only their own roster.

## Scope

Connect the invitation screen to [invitation storage](../../../packages/auth/src/invitations.ts), account creation, grant storage and the roster service. Recheck the invitation's authority, company and targets at redemption. Store the primary choice per person and company. Use [the main Bot selector](../../../apps/web/src/lib/use-main-bot.ts) and shared roster clients to distinguish a personal default from the company main Bot.

Cover first sign-in, home, navigation, pickers, saved links, desktop and workspace switching. Preserve single-use invitations and the first owner's setup. Keep shared conversation invitations separate.

## Acceptance criteria

- [ ] The account that redeems a valid invitation receives exactly the selected assignments once, including when two claims race.
- [ ] Expired or revoked invitations and failed account creation leave no grants. The public invitation check exposes no Bot details.
- [ ] A new member with no assignments sees an actionable empty state and can use a Bot after the owner assigns it in Organization.
- [ ] Choosing an eligible primary persists across devices without changing anyone else's choice or the company main Bot.
- [ ] Removing the primary assignment clears that selection. No hidden Bot opens through a saved link, automatic fallback or another company's cached roster.

## Verification

Run invitation and roster tests for failed inserts, stale targets and overlapping IDs. Exercise `invitations.spec.ts` with separate owner and member sessions through sign-in, primary choice, reload and later assignment. Check the first-owner route and a restricted desktop link. Verify the generated schema if storage changes.

## Evidence

At `c52b74dd`, `packages/auth/src/access.ts` admits invitees and records the created account. The web client has a company main Bot selector.

## Notes

Owners can select an initial primary only among Bots the invitee can message. Give the member a choice when several qualify. If eligibility changes during redemption, prevent a broader grant and let the owner correct the assignment.

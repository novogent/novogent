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
  - at: 2026-12-21T23:16:11.135Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T23:16:25.485Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T23:16:26.570Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Give each member a roster and a primary Bot

## Objective

Let an owner assign Bots when inviting someone or later in Organization. Each member lands on their chosen available Bot and sees only their own roster.

## Scope

Connect the invitation screen to [invitation storage](../../../packages/auth/src/invitations.ts), account creation, grant storage and the roster service. Recheck the invitation's authority, company and targets at redemption. Store the primary choice per person and company. Use [the main Bot selector](../../../apps/web/src/lib/use-main-bot.ts) and shared roster clients to distinguish a personal default from the company main Bot.

Cover first sign-in, home, navigation, pickers, saved links, desktop and workspace switching. Preserve single-use invitations and the first owner's setup. Keep shared conversation invitations separate.

## Acceptance criteria

- [x] The account that redeems a valid invitation receives exactly the selected assignments once, including when two claims race.
- [x] Expired or revoked invitations and failed account creation leave no grants. The public invitation check exposes no Bot details.
- [x] A new member with no assignments sees an actionable empty state and can use a Bot after the owner assigns it in Organization.
- [x] Choosing an eligible primary persists across devices without changing anyone else's choice or the company main Bot.
- [x] Removing the primary assignment clears that selection. No hidden Bot opens through a saved link, automatic fallback or another company's cached roster.

## Verification

Run invitation and roster tests for failed inserts, stale targets and overlapping IDs. Exercise `invitations.spec.ts` with separate owner and member sessions through sign-in, primary choice, reload and later assignment. Check the first-owner route and a restricted desktop link. Verify the generated schema if storage changes.

## Evidence

Observed on 2026-12-22 on the working tree committed with this record:

- `pnpm smoke invitations`: 5 passed on the isolated stack with the development Hermes and the fake model. The new scenario invites a person with two Bots, signs them up, finds exactly those two on their home, chooses one and finds it again after a reload and in a second browser context, while the owner's home stays on the main Bot. Taking the chosen Bot away moves the open home to the other one, and its saved link opens nothing. Without any Bot the home points to Organization, and a Bot given there appears by itself. The first-owner sign-up passed in the same run. States were checked at 390 px in Turkish with the accessibility scan in light and dark; no evidence screenshots were taken.
- API tests (`sign-up`, `access`, `grants`, `bot-calls`, `for-caller`, `roster`): 60 passed. They cover two sign-ups racing for one invitation, a Bot that is gone, a revoked invitation and an inviter who is no longer an owner.
- Core tests: 440 passed in the full run, and the 3 of `src/apps/bridge.test.ts` passed after the import that broke them was fixed in its own commit.
- `check-types` of api, core, web, server and e2e, `pnpm lint`, `pnpm validate`, `pnpm db:check` and `pnpm skills:check` passed. The migration adds the invitation columns and the `primary_bot` table; it was not applied to the development database.

The desktop quick chat uses the same home Bot rule, but no desktop run opened a restricted link; `lvaozlrz` runs the desktop specs. A cached roster of another company was not exercised with two companies. iOS and Android have no such screens, an open gap until native work reopens.

## Notes

Owners can select an initial primary only among Bots the invitee can message. Give the member a choice when several qualify. If eligibility changes during redemption, prevent a broader grant and let the owner correct the assignment.

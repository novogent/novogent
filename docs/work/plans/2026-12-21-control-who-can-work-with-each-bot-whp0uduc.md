---
schemaVersion: 1
status: in_progress
priority: high
owner: claude-db49507c-cedd-402c-8828-2b1d105e029b
dependsOn: []
reason: null
history:
  - at: 2026-12-21T22:10:33.302Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:24.818Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:13.489Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T22:20:54.378Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Control who can work with each Bot

## Objective

Let a company reserve its main Bot for the CEO and give each teammate only the Bots and actions they need. Two people can use the same Bot privately or start a shared conversation. The owner chooses which Bots may contact each other. A personal workspace keeps a usable first chat.

## Scope

The company server decides which people may see a Bot, message it privately, join a shared conversation, assign work or manage it. Only a signed-in owner can change Bot permissions. Membership alone grants no Bot access. Owner status alone grants no access to another person's private history. A person can use several Bots and a Bot can serve several people. Each person can choose a primary Bot from those they can message. The company keeps one main Bot. Job titles, reporting lines and a primary selection confer no rights.

Keep one Hermes profile per Bot and one canonical `Bot Chat`. Protect every person's conversations, stored context and outputs throughout their lifetime. Apply the same rules across enrolled machines, web, the installed web app, desktop and Bot actions. Preserve the single `reportsTo` relation for reporting, budget and handover. Draw additional directed connections separately.

Defer custom roles, department rules, temporary grants, multiple reporting managers and per-tool permission editors until real use reveals a need. Native iOS and Android UI work remains paused. Keep shared contracts usable by those clients.

## Delivery strategy

Start with [the authorization contract](../tasks/2026-12-21-define-bot-access-and-account-for-every-entry-point-sk80urh8.md) and [the Organization editor](../tasks/2026-12-21-assign-bot-permissions-in-organization-kptza4sb.md). Connect [invitation and roster selection](../tasks/2026-12-21-give-each-member-a-roster-and-a-primary-bot-nb80jtqe.md) and [the identity behind each action](../tasks/2026-12-21-limit-bot-actions-to-the-rights-of-the-caller-ye32da91.md) to the same decision. Apply it to [management](../tasks/2026-12-21-separate-bot-management-from-conversation-access-apigwdd7.md) and [Bot requests](../tasks/2026-12-21-allow-directed-messages-between-selected-bots-oyac0jsj.md).

Establish [what the profile may remember](../tasks/2026-12-21-keep-personal-content-out-of-shared-bot-memory-tpafy6jm.md) before opening [personal conversations](../tasks/2026-12-21-open-a-separate-conversation-for-each-person-and-bot-z4nu4lkl.md). Carry the audience into [shared conversations](../tasks/2026-12-21-share-conversations-only-with-selected-participants-os4hw4uj.md), [work results](../tasks/2026-12-21-enforce-assignments-and-protect-work-results-8j2wrbwi.md) and [files and previews](../tasks/2026-12-21-protect-bot-files-and-content-opened-outside-chat-ee39xrcp.md). Check [every recipient](../tasks/2026-12-21-filter-search-live-updates-and-notifications-by-recipient-kzl6j5wn.md) and [withdrawal and recovery](../tasks/2026-12-21-revoke-bot-access-through-reconnect-and-recovery-jft87fvu.md) before [the integrated rehearsal](../tasks/2026-12-21-prove-bot-access-across-people-machines-and-workspaces-lvaozlrz.md). See the [generated sequence](../sequence.md) for dependency order.

Run the complete scenario before inviting production users with different permissions. If isolation fails, restrict the affected path, preserve verified ownership and retest. Recover from the last consistent application and database pair with access checked again before serving requests. Never restore broad access to get past a failed check.

## Acceptance criteria

- [ ] The owner can give the CEO the main Bot and two teammates the same specialist without making the main Bot available to either teammate.
- [ ] Each teammate can return to their own conversation with the specialist without receiving the other's personal content through chat, recall or a linked resource.
- [ ] An invited participant can collaborate in a separate shared conversation while an uninvited user of the same Bot cannot read it.
- [ ] An allowed Bot request succeeds across homes and an unapproved destination receives no call, including through an intermediary.
- [ ] Removing an assignment cuts off the affected person's open, queued and reconnected access while the other teammate can continue.
- [ ] An identical local profile name in a second company never selects the first company's Bot, history or permissions.
- [ ] A sole owner can still reach the main Bot on first use and after reopening the workspace.

## Verification

Use independent authenticated sessions on the isolated smoke stack. Exercise overlapping names in two companies and use the two-home contract for dispatch across development Hermes homes. Invite from the real screen, assign, converse, share, delegate and revoke during a turn. Compare what each recipient sees with stored ownership, the responding home, dispatch counts and redacted audit events. Require a working allowed action alongside every denied path. Repeat the affected entry after reconnect and company switch. Record fake-model, gateway, browser and desktop evidence separately.

For each changed client flow, use the owning smoke spec, including phone web at 390 px, light and dark accessibility checks and Turkish and English resources. Check desktop links and cached data. State the untested native surfaces. Keep production data and real deliveries out of the rehearsal.

## Evidence

Source review at `c52b74dd` found company-wide Bot access in ADR-023 and a single main conversation per profile in ADR-008. The installed Hermes 1.0.7 documentation and source distinguish sessions from the shared profile environment. These findings describe the starting point.

## Notes

The access defaults here are proposed changes to the current product contract. Resolve the affected decisions in the first task. A separate conversation alone cannot protect people who distrust the machine or the tools running on it. Keep sensitive capabilities in a separately isolated environment where that boundary is needed. The physical-machine check in task `9u1fg5ca` remains independent.

---
schemaVersion: 1
status: blocked
priority: normal
owner: null
dependsOn: []
reason: Member 9u1fg5ca needs an independent physical computer for the deferred cross-network verification and recovery run.
history:
  - at: 2026-12-20T23:26:03.849Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:28:38.595Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:27.799Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:36:00.494Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-20T23:41:59.993Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T01:39:54.988Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T01:39:55.314Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: blocked
    reason: The identity change in xnwojfhr requires an authorized environment that preserves the running development company. Every remaining task depends on it.
  - at: 2026-12-21T01:43:49.509Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: blocked
    to: ready
    reason: Authorized to preserve the existing database and use a fresh development store in this checkout.
  - at: 2026-12-21T01:43:49.765Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T02:19:52.108Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T02:40:52.722Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T14:32:22.852Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T14:32:32.781Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: blocked
    reason: Member 9u1fg5ca needs an independent physical computer for the deferred cross-network verification and recovery run.
---

# Run one company across multiple Hermes installations

## Objective

Multi-Hermes support lets a company owner connect independent Hermes installations on the same computer or on different machines. A person signs in once, sees one team, and can give work to any Bot. A Bot can work with teammates on other machines under the same company policy. Adding a machine never creates a second company or requires a second company login.

## Scope

Keep one Novogent server responsible for the company, its accounts, permissions, organization, policy, budget rules, audit history, and API. A Hermes installation here means a distinct root home and its runtime. Two homes can share a binary. Each home owns its profiles, sessions, tools, credentials, and execution. Keep one main Bot for the company, even though each home has a `default` profile. Preserve a new owner's one-machine setup and the desktop app's separate company sessions.

Cover all existing flows, including those reached only from Bots, scheduled work, links, plugins, and the installer. Use [the feature table](../../../README.md#feature-status), [the router](../../../packages/api/src/routers/index.ts), [the server mounts](../../../apps/server/src/index.ts), the live socket routes, plugin hooks, stored records, and actual clients as the starting inventory. Reconcile additions before closing. A pre-existing platform limit must remain explicit. No working feature may disappear for a remote Bot. A version refusal proves only safe handling of an unsupported host. Prove the feature on a supported version or keep its acceptance open.

Web, phone and tablet PWA, and desktop are the active interfaces. Carry shared contracts through existing native consumers. Record separate iOS and Android screen and device gaps while native work is paused under AGENTS.md "Done means every platform". Keep Turkish and English, light and dark, keyboard access, screen readers, dynamic type, reduced motion, and the phone layout. Use the approved drawings and shared controls.

Exclude pooling unrelated companies, cloning the same live profile to several machines, automatic failover of a running turn, and building a second Hermes protocol. A remote machine receives only the data and authority needed for its work. This plan grants no live network access, production changes, paid calls, publication, or delivery to people.

### Coverage by API entry point

Use this table to find the task responsible for a path. A named procedure takes precedence over its router. Counts describe the planning snapshot from `pnpm ctx unit @novogent/api`. Repeat the [entry-point review](../tasks/2026-12-20-account-for-every-existing-feature-and-entry-point-j9gestr7.md) against the checkout at implementation and closure. Include direct routes, callbacks, and workers even when they have no router entry.

| Router or procedure                                                                                                     | Procedures | Verification owner                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------- | ---------: | ----------------------------------------------------------------------------------------------------------------------------------- |
| `access`, `invitations`, `healthCheck`, `privateData`                                                                   |          7 | [Session and enrollment barriers](../tasks/2026-12-20-pair-and-revoke-hermes-installations-from-settings-d5qi6dvp.md)               |
| `company`, `organization`                                                                                               |         13 | [Authority, membership, policy, and undo](../tasks/2026-12-20-apply-company-policy-and-reporting-lines-across-machines-yaj1wcs4.md) |
| `budget`                                                                                                                |          6 | [Combined usage and scoped stops](../tasks/2026-12-20-enforce-company-budgets-and-pause-across-installations-oyzh85fz.md)           |
| `files`, `checkpoints`                                                                                                  |         27 | [Workspace ownership and restore](../tasks/2026-12-20-share-the-company-workspace-without-mixing-bot-files-zo26f9lh.md)             |
| `roster`, `live`, `bots.list`                                                                                           |          9 | [Discovery, sections, and live status](../tasks/2026-12-20-open-one-roster-across-healthy-and-offline-machines-ye2ewv1u.md)         |
| `accounts`, `models`, `localModels`                                                                                     |         30 | [Targeted credentials and compute](../tasks/2026-12-20-choose-accounts-and-models-on-the-machine-that-runs-them-gaewkv8s.md)        |
| `setup`, `botAdmin`, `company.joinBot`                                                                                  |         15 | [Placement and initial setup](../tasks/2026-12-20-create-and-manage-bots-on-a-chosen-machine-bgye3cji.md)                           |
| `bots`, `topics`, `pins`, `lookout`                                                                                     |         40 | [One conversation and its requests](../tasks/2026-12-20-keep-chats-and-live-requests-with-their-bot-h29yvbn8.md)                    |
| `abilities`, `capabilities`                                                                                             |         26 | [Installed tools and shared knowledge](../tasks/2026-12-20-manage-knowledge-and-tools-across-machines-27qemtdb.md)                  |
| `connections`, `passwords`, `secrets`, `scans`                                                                          |         27 | [Bound channels and human inputs](../tasks/2026-12-20-bind-connections-and-passwords-to-their-destination-zhpv48ph.md)              |
| `computer`, `voice`, `bots.sendVoice`                                                                                   |         22 | [Screen leases and media](../tasks/2026-12-20-route-calls-and-computer-sessions-to-the-right-bot-msdd7omn.md)                       |
| `groups`                                                                                                                |         12 | [Room authority and peer delivery](../tasks/2026-12-20-connect-teammates-and-groups-across-hermes-gateways-1i1ic9ri.md)             |
| `board`, `goals`                                                                                                        |         12 | [One assignee and dispatch owner](../tasks/2026-12-20-assign-and-track-work-across-hermes-boards-9beefikq.md)                       |
| `routines`, `messaging`                                                                                                 |         30 | [Job ownership and inbound events](../tasks/2026-12-20-run-routines-and-messaging-on-their-owning-machine-449vym59.md)              |
| `memory`                                                                                                                |         29 | [Local, shared, and linked facts](../tasks/2026-12-20-keep-shared-and-private-memory-separate-across-machines-nm9z5q0c.md)          |
| `actions`, `cards`, `hub`, `reports`, `company.answer`, `company.answerReview`, `company.decision`, `company.decisions` |         15 | [Decisions, activity, and results](../tasks/2026-12-20-carry-decisions-and-results-across-the-company-p2mnrhms.md)                  |
| `pages`, `views`, `apps`                                                                                                |         22 | [Renderer and app boundaries](../tasks/2026-12-20-publish-rich-replies-and-company-apps-from-any-machine-m1wm8rnc.md)               |
| `templates`, `plans`, `transfer`                                                                                        |         23 | [Portable plans and ownership](../tasks/2026-12-20-apply-templates-and-transfer-company-settings-across-machines-ob824j3r.md)       |
| `notifications`                                                                                                         |          9 | [Recipients, devices, and presence](../tasks/2026-12-20-deliver-notifications-and-links-to-the-intended-conversation-gel27uhr.md)   |
| `settings`, `hermesSettings`, `remoteAccess`                                                                            |         25 | [Configuration and maintenance](../tasks/2026-12-20-install-and-maintain-hermes-machines-independently-zm07g8nr.md)                 |
| `backups`                                                                                                               |         17 | [Snapshot and recovery boundaries](../tasks/2026-12-20-back-up-and-recover-the-whole-company-1rarhkyg.md)                           |

## Delivery strategy

1. Apply the [ADR amendments](../tasks/2026-12-20-amend-the-company-and-hermes-architecture-decisions-9nebvpe4.md) in place. Start with the one-company boundary, then [test the actual Hermes capabilities](../tasks/2026-12-20-exercise-two-independent-hermes-homes-safely-a56lgh9b.md) before committing to a transport. Trace each entry point to its state and its caller. Identify which operations require a Novogent process beside Hermes.
2. Replace public identity and all its consumers together while the one-home case still exercises the entire product. Use the [company identity contract](../tasks/2026-12-20-give-bots-stable-identities-across-hermes-homes-xnwojfhr.md) at every client boundary. Bind a stable company Bot ID to one installation and profile. Scope subordinate resources to their owner. Never guess a target from a display name or choose the first responsive machine.
3. Use the [server resolver](../tasks/2026-12-20-route-server-operations-to-the-owning-hermes-installation-9vwa5slu.md) and [authenticated plugin channel](../tasks/2026-12-20-authenticate-each-installation-and-its-bot-actions-9ikn3398.md) to establish revocable connections and enforce policy before accepting work from a new machine. Keep one company scheduler for company decisions. Let each Hermes execute its own work. Resolve shared files and authority before exposing the combined roster.
4. Deliver each feature through the same server API. Record whether each operation belongs to the company, one installation, one Bot, or a combined read. Bound concurrency per installation. An unavailable source is unknown, never an empty result or a successful write. Reconcile writes using their original targets and receipts. Keep dependent work stopped when authority cannot be confirmed.
5. Exercise maintenance, restore, and loss of a machine. Drain work before changing an installation. If a change fails, isolate that installation and restore the last verified matching code, data, and bindings. Preserve uncertain outcomes for reconciliation. Leave other installations running. Require the [integrated recovery and coverage checks](../tasks/2026-12-20-verify-feature-parity-under-failure-and-recovery-9u1fg5ca.md) before closure. Use the [generated sequence](../sequence.md) for dependency order.

## Acceptance criteria

- [x] One installation works end to end without pairing or an extra machine choice.
- [ ] One sign-in reaches all enrolled homes, including two with the same profile names and a third added after setup.
- [ ] Every operation reaches the intended Bot even when both homes return the same local resource identifier.
- [ ] A team completes work across machines with one traceable outcome and the right actors, permissions, costs, and files.
- [ ] Every existing feature has evidence through its real entry point at the supported level on both local and remote installations.
- [ ] A disconnected, incompatible, or revoked home cannot redirect work or grant authority to another home.
- [x] A healthy home remains usable during a partial outage, with incomplete totals and undelivered controls visible.
- [ ] Reconnect reconciles ambiguous writes and missed events without duplicating effects.
- [ ] Recovery restores the company and its verified homes without merging identities or reviving revoked access.
- [ ] A second company on the same client receives no data, credentials, or notifications from the first.

## Verification

Use one isolated company with two independent development homes, the fake model, separate lock directories, and deliberately colliding names. Compare a one-home run, two homes on one host, and a distinct machine boundary. Add a third home, and open another company as a negative control. Exercise a real web and desktop journey across domains. Disconnect one machine after dispatch but before its acknowledgement, restart the server, revoke and reconnect, then recover from backup. Verify history, provider receipts where authorized, files, usage, audit entries, and absent effects at the other home. Record the version and actual transport of each home.

Each task owns its API, consumers, translations, tests, and reference updates. Run the relevant package checks under AGENTS.md "Ship fast, verify once". Use `pnpm hermes:contract` for changes to the Hermes boundary and `pnpm hermes:plugin` for plugin changes. Exercise UI changes through their real routes with `pnpm smoke` and the applicable desktop spec. Run heavy checks serially. Separate fixture, contract, local runtime, browser, desktop, device, and provider results. Keep missing proof open. The plan needs its own combined run beyond individual task results.

## Evidence

- Twenty-seven member tasks are done. The [integrated verification](../tasks/2026-12-20-verify-feature-parity-under-failure-and-recovery-9u1fg5ca.md) records the remaining physical test. The final API, Bot and documentation comparison found 424 procedures across 49 mounted router keys, eight additions since the planning snapshot, no removals and no unmatched path. The historical table above stays at its original counts.
- `pnpm smoke --config multi.config.ts --evidence` passed on macOS with two development Hermes 1.0.7 homes on loopback. Web and desktop opened the same second-home attachment. The primary namesake ran the assigned card once while the companion was unavailable. The company recorded the answer, retained the pause through a server restart and delivered the decision on reconnect. Both homes acknowledged the pause. The report, measured call, encrypted local notification, pair and revoke events had the expected identities. The old credential stopped working. The other desktop origin received no sign-in or navigation from this company.
- Fourteen single-home web checks and five desktop checks passed. The two-home contract passed after f63904ae fixed an abort during revocation. A third home was exercised by a registry fixture. Disconnection, recovery and replacement were also exercised separately with a local TLS proxy and isolated backup fixtures (1rarhkyg). No independent physical computer took part.

- e0a46c8 amended the architecture decisions. The entry-point review (7a5d262) traced 417 procedures under 49 keys, including `apps.backend` added after the planning snapshot. 294380e and 2260761 established the two-home development contract. The first three tasks are complete.
- The identity task xnwojfhr passed the single-home browser, name-reuse and two-home binding checks. An isolated SQLite database and two local Hermes 1.0.7 installations kept distinct identities and Bot Chats across reconnects. f7ce72e switched public requests and links to company Bot IDs. At this stage the cross-machine journey still lacked client evidence.

The initial review on 2026-12-20 found one hub in `apps/server/src/services.ts`, one installation per hub in `packages/hermes/src/hub.ts`, and a profile name as the public Bot ID in `packages/api/src/bot-record.ts`. The installed Hermes release stamp and repository tag identify 1.0.7. At planning time the entry-point mapping covered 416 indexed procedures under 49 router keys. No multi-machine behavior has been verified by this review.

## Notes

The amended [company boundary](../../../.agents/skills/novogent/decisions/005-self-hosted-installation-per-company.md) governs implementation. The installed Hermes guide covers cross-machine work in `user-guide/bot-mode.md` under `hermes peer`. Peer messaging alone cannot supply the company roster, all management operations, or company authorization. A company must never need an open desktop app to keep its Bots working.

Continue in this checkout. The development databases and the demo template marker were preserved before fresh schemas were initialized. Resume the plan before resuming 9u1fg5ca. Use an independent test computer for the third home, retain both local controls, and repeat the combined journey with cross-network disconnect and recovery. Keep native iOS and Android, live provider delivery, real operating-system service upgrades and production recovery outside the local verification claim.

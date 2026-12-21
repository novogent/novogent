# ADR-005: One company server with one or more Hermes homes

> Status: Accepted
> Date: 2026-12-20
> Basis: A team can work on several computers under one policy and one sign-in. Separate companies must retain independent accounts and data.
> Evidence: Source review; Linux runtime for the desktop company list

## Context

A person or team installs Novogent on their own computer or server for personal work, projects or a company. The company's files, memory and records are its own, and the product must work for many companies with different sizes and configurations, not for one company's setup.

## Decision

- One Novogent server owns one workspace, called a company internally. A starting purpose affects the initial menu and greeting only. Independent personal and team workspaces have separate servers, databases, Hermes roots and sessions. Its SQLite database holds accounts, permissions, the installation registry, Bot bindings, organization, policy, budget rules, and audit history. Its working folder is the authoritative company workspace. Each additional company needs a separate server, database, and workspace.
- The company starts with one local Hermes root. The owner can enroll additional roots on that computer or elsewhere. Each root belongs to exactly one company. Two roots may share an executable. Each has a separate local gateway registry, working path, and plugin channel. Adding a root never repeats company setup. Only the company chooses the main Bot ([ADR-008](008-a-bot-is-a-profile-with-one-bot-chat.md)).
- Classify each operation by its owner. Run company decisions once, local operations at their bound root, and combined reads independently per root. Return available results with explicit gaps. A missing reply cannot revoke membership, clear a budget, or authorize a retry. Preserve the operation ID and destination until its receipt or state resolves the outcome.
- Every app connects to all of a person's companies at once, in every version: it keeps each company's address, gives each company a session of its own so a sign-in never reaches another company (two servers on one host and different ports included), and shows what waits in each, in its count and its notifications. The web app is each company's own address, so a browser holds one tab per company.
- Each enrolled host retains its profiles, sessions, local files, installed tools, and provider credentials. Exchange only authorized inputs, results, policy, and selected workspace content over the authenticated connection ([ADR-007](007-server-only-connection-through-the-installed-gateway-client.md)). Bind file grants to their recipient and revision. Reject conflicting writes. Keep private memory within [ADR-026](026-memory-on-honcho.md). A new external destination needs explicit authority.
- The owner can export a protected recovery point. Each companion encrypts its own Hermes backup and workspace before transfer. Keep identities, directory proofs, original paths and secrets inside the archive. Refuse a full restore if a required part is missing or changed. Restore the company with sessions closed and peers paused. A replacement needs the same installation identity, exact previous bindings and a fresh owner code. Preserve unaffected homes.
- The primary home serves one company folder through the Files procedures. A companion's absolute paths stay local. For a shared text edit, a person or Bot opens the relative company path and submits that read's version with the new text. The server serializes those saves by resolved destination. A name match on another home does not publish or replace a file. A snapshot restore must name the reviewed revision of that Bot's working folder. Refuse an incomplete review, a changed session or binding, or a request for a file outside the reviewed changes.
- On disconnect keep bindings and label stale reads. Block new governed actions without current authority. Never run a missing host's turn elsewhere. Before resuming, verify the host and reconcile outstanding work, policy, and stops. A replaced host needs fresh enrollment and a verified restore. Removing a binding never deletes the home.
- Telemetry is off by default or requires explicit consent; crash reports are sent only with permission. A new outbound flow of user data needs the maintainer's authorization.
- The core is general: nothing specific to one company is written into Novogent. What a company of one kind needs arrives as a template its main Bot adapts ([ADR-027](027-templates-as-files-adapted-by-the-main-bot.md)).
- A cloud is not required. A hosted edition is an open product question in plan section 0; the license reserves that right to the licensor ([ADR-021](021-noncommercial-license.md)).

## Alternatives and consequences

| Option                                         | Benefit                              | Cost or reason not selected                                                           |
| ---------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------- |
| Self-hosted, one server per company (selected) | One sign-in and policy across hosts. | Partial results and pending actions need explicit states.                             |
| One multi-tenant cloud service                 | Easiest onboarding.                  | Company data leaves its machine; Novogent operates infrastructure.                    |
| Several companies per server                   | Fewer machines.                      | A shared authority would mix company sessions and records.                            |
| Apps that hold one company at a time           | One window, one session.             | A person in two companies would sign out and in to switch and miss the other's notes. |

## Implementation and evidence

The [multi-Hermes plan](../../../../docs/work/plans/2026-12-20-run-one-company-across-multiple-hermes-installations-d2ggkyjt.md) tracks delivery. The primary root starts locally. [CompanyHermes](../../../../packages/api/src/company/installations.ts) associates each additional root with an authenticated connection. Pairing alone leaves a root pending admission. A second company window does not enroll a second root.

[services.ts](../../../../apps/server/src/services.ts) builds one database client for the company and selects the primary Hermes through `HERMES_HOME` and `NOVOGENT_WORKSPACE`. No telemetry or crash reporting exists in the code. The desktop app keeps its companies in `desktop.json`, one window and one `persist:company-<id>` session partition per company, all of them loaded so the tray and notes cover every company, and each company's page has a switcher that lists them with what waits in each and shows another company in the same window. Each company has a colour the owner picks (`company_appearance`), which every app shows behind its page rail and on its switcher tile ([companies.ts](../../../../apps/desktop/src/main/companies.ts), [desktop architecture](../references/desktop/architecture.md)). The native apps have no company list yet; it is owed when native work reopens (plan section 0, 2026-11-30). Ready-made templates are in [templates/](../../../../templates/README.md).

## Verification

Start with one company and one home. Enroll a second with the same profile names. Open both Bot Chats and verify the workspace and charge for each. Disconnect one during a write, then reconnect and check exactly one effect. Revoke its connection and verify neither the old host nor a second company can use it.

A change that adds an outbound request names its destination and data; a request carrying user data without authorization fails review. Two companies must not share a database file, Hermes home or working folder. The desktop spec's two-company test (`tooling/e2e/specs/desktop/shell.spec.ts`) adds a second company beside the first on the same host, checks that no request to it carries the first one's sign-in, that the tray, the Window menu and a note name both, that both come back after a restart and that removing one clears its session; an app change that loses the company list fails it. A native app without a company list is a named gap.

## Revisit conditions

Revisit if several servers must write one company's records, when the maintainer decides on the hosted edition, or when Hermes changes its unit of isolation.

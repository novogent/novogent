# ADR-005: One self-hosted installation per company

> Status: Accepted
> Date: 2026-11-28
> Basis: A company's data stays on the machine Novogent is installed on; Novogent is a separate product any company installs, and a company's own setup is applied later as a template; one installation can run several companies; telemetry stays off the company's data.
> Evidence: Source review; Linux runtime for the desktop company list

## Context

Novogent is a product that anyone who wants to run a company with AI employees installs on their own computer or server. The company's files, memory and records are its own, and the product must work for many companies with different sizes and configurations, not for one company's setup.

## Decision

- One Novogent server is one company: one Hermes home (`HERMES_HOME`) and one working folder on the same machine. Several companies mean several servers.
- Every app connects to all of a person's companies at once, in every version: it keeps each company's address, gives each company a session of its own so a sign-in never reaches another company (two servers on one host and different ports included), and shows what waits in each, in its count and its notifications. The web app is each company's own address, so a browser holds one tab per company.
- The company's data stays on that machine: Novogent's SQLite database, the working folder and Hermes's own data. Nothing leaves it except what a feature explicitly sends, and that leaves encrypted where a third party carries it (notifications, [ADR-018](../../ng-mobile/decisions/018-push-through-expo-with-encrypted-payloads.md)).
- Telemetry is off by default or requires explicit consent; crash reports are sent only with permission. A new outbound flow of user data needs the maintainer's authorization.
- The core is general: nothing specific to one company is written into Novogent. A company arrives as a template: Hermes profile distributions plus a company setting (goal skeleton, roles, closed list, connection list). The maintainer's own company is installed later as the first template.
- A cloud is not required. A hosted edition is an open product question in plan section 0; the license reserves that right to the licensor ([ADR-021](../../ng-operations/decisions/021-noncommercial-license.md)).

## Alternatives and consequences

| Option                                         | Benefit                                                      | Cost or reason not selected                                                           |
| ---------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Self-hosted, one server per company (selected) | Data stays with the company; no Novogent-run infrastructure. | Installation, updates and remote access must be automatic for non-technical owners.   |
| One multi-tenant cloud service                 | Easiest onboarding.                                          | Company data leaves its machine; Novogent operates infrastructure.                    |
| Several companies per server                   | Fewer machines.                                              | One Hermes home per company is Hermes's own isolation unit; mixing breaks it.         |
| Apps that hold one company at a time           | One window, one session.                                     | A person in two companies would sign out and in to switch and miss the other's notes. |

## Implementation and evidence

[services.ts](../../../../apps/server/src/services.ts) builds one database client and one Hermes hub from one `HERMES_HOME` and one `NOVOGENT_WORKSPACE`. No telemetry or crash reporting exists in the code. The desktop app keeps its companies in `desktop.json`, one window and one `persist:company-<id>` session partition per company, all of them loaded so the tray and notes cover every company, and each company's page has a switcher that lists them with what waits in each and shows another company in the same window. Each company has a colour the owner picks (`company_appearance`), which every app shows behind its page rail and on its switcher tile ([companies.ts](../../../../apps/desktop/src/main/companies.ts), [desktop architecture](../../ng-desktop/references/architecture.md)). The native apps have no company list yet; it is owed when native work reopens (plan section 0, 2026-11-30). Templates and backups are planned (plan sections 5.6 and 6.6).

## Verification

A change that adds an outbound request names its destination and data; a request carrying user data without authorization fails review. Two installations must not share a database file, Hermes home or working folder. The desktop spec's two-company test (`tooling/e2e/specs/desktop/shell.spec.ts`) adds a second company beside the first on the same host, checks that no request to it carries the first one's sign-in, that the tray, the Window menu and a note name both, that both come back after a restart and that removing one clears its session; an app change that loses the company list fails it. A native app without a company list is a named gap.

## Revisit conditions

Revisit when the maintainer decides on the hosted edition, or when Hermes changes its unit of isolation.

# Novogent operations

## Scope

Use when planning or changing how Novogent is installed, run, exposed, updated and released on a company's machine: the installer in packages/installer that apps/cli and the desktop app run (onboard, connect, update, the user service), the `novogent` package, the deploy/ containers (Docker, Coolify), Cloudflare Tunnel or private-network setup, installing or updating Hermes there, the Novogent-to-Hermes compatibility table, backups, release packaging, the license, commercial licensing and notices, or telemetry defaults. Remote access trust is [security](security.md); the development Hermes is [hermes](hermes.md).

Inputs are the operation (install, update, remote access, backup, release, license, telemetry), the target operating systems, the plan section and phase that defines it, and the authority the operation needs. Output is a bounded operational change or a read-only plan with its proof requirements. The installer, the desktop releases and the signed release package exist, and publication on npm is planned: read the [operations architecture](operations/architecture.md) for what exists today. The root contract's lifecycle, publishing and security boundaries apply to every step.

## Procedure

1. Identify the operation and its plan source: installation and updates (plan 6.3, phase 4), remote access (6.4, [ADR-013](../decisions/013-remote-access-through-the-apps.md)), data and backups (6.6), license, distribution and telemetry (9, 15), product release (phase 7). Separate what exists, what the plan decides and what is an open question (S3, S11, S18, S21).
2. For the installer (`packages/installer`, run by `apps/cli`), keep the plan's steps: check the operating system; settle the Node the server runs on, Hermes's own first; install Hermes through Hermes's own installer or check its version; install the Novogent server as a user service (systemd on Linux, launchd on macOS, Task Scheduler on Windows); enable Novogent's Hermes plugin; leave the model account sign-in to the person; open the browser; set up outside access; show the address as a QR code. Each step is idempotent, resumable and reports what it did; every question has a Turkish and English text in the `installer` catalog group and an option for unattended runs. The person never needs a terminal after the one install command. Test an installer change with `pnpm novogent:pack` and a run of the built `bin/novogent.mjs` against a scratch `--home` and a separate Hermes home, never the person's own `~/.hermes`.
3. For remote access, the default is Cloudflare Tunnel set up by the installer with a browser sign-in; the private option is Tailscale; the account-free quick tunnel is only for a first try. A change to remote access on an installation needs the owner's authorization and a review in [security](security.md).
4. For Hermes on a company machine, install and update through Hermes's own path, restart the gateway only after running turns finish (`drain`, S11), and keep the Hermes range each Novogent version carries true (`HERMES_MIN_VERSION` and `HERMES_TESTED_VERSION` in `packages/hermes/src/install.ts`, [Hermes versions](operations/architecture.md#hermes-versions)). Never run turns, updates or restarts against a company's Hermes from this repository; development uses the development Hermes ([hermes](hermes.md)).
5. For release, follow [ADR-022](../decisions/022-distribution-through-the-installer.md): the server through the `novogent` npm package (phase 7), the phone apps through the stores (TestFlight and signed APKs during development), the desktop app as an installer with automatic updates. Every package ships its dependencies' license texts. Installed servers update themselves from a manifest the maintainer signs ([signed updates](operations/architecture.md#signed-updates)); never make, read or ask for the private key, and never add a way to install that skips the signature. Publishing anything, reserving the npm name, or a store submission needs explicit authorization for that action and target.
6. Keep the license consistent ([ADR-021](../decisions/021-noncommercial-license.md)): `LICENSE.md`, the root, `apps/cli` and `apps/desktop` manifests, the README, the About line in Settings and `hermes-plugin/` carry PolyForm-Noncommercial-1.0.0, and the PolyForm text stays byte-identical.
7. Keep telemetry off by default; crash reports only with the person's consent; no new outbound flow of user data without authorization ([ADR-005](../decisions/005-self-hosted-installation-per-company.md)).
8. Report configured, observed and unverified outcomes separately. The installer's acceptance is a one-command install on a clean Linux, macOS and Windows machine with the first Bot working within 15 minutes (phase 4); a system without that run is a named gap.

## References

- Read the [operations architecture](operations/architecture.md) for the current run and build path, the installer, remote access, backups, the compatibility table and release.
- Read [LICENSE.md](../../../../LICENSE.md) for the license text and [ADR-021](../decisions/021-noncommercial-license.md) for what is free and what needs a commercial license.
- Use [security](security.md) for the trust analysis of remote access and secrets, [hermes](hermes.md) for Hermes compatibility checks, and [desktop](desktop.md) and [mobile](mobile.md) for their packaging.

## Failure handling

- If a step needs the maintainer's accounts (Cloudflare, Apple, Google, Expo, npm, signing certificates), stop at that boundary and name the action needed; an agent never creates or enters them.
- If an operation would touch a real installation or a production Hermes, stop; reproduce it in a disposable environment or report it as unverified.
- If a plan question (S3, S11, S18, S21) is unanswered, design around it as an explicit open choice; do not present a guess as the installer's behavior.
- If a license, telemetry or retention choice is not in the plan or a record, report the decision needed instead of choosing one.
- If a deployment, release or package serves a business other than Novogent, follow AGENTS.md "Commercial use needs a commercial license".

## Completion

The changed operation is observed in its target environment, or its proof requirement is stated with the environment it needs. Authorizations taken or still needed are named. License files, manifests and README agree, and every planned piece the change depends on is named with its plan phase.

## Decisions

- [ADR-021: PolyForm Noncommercial license with commercial licenses](../decisions/021-noncommercial-license.md), Accepted.
- [ADR-022: Distribution through the installer, with the npm name reserved in phase 7](../decisions/022-distribution-through-the-installer.md), Accepted.

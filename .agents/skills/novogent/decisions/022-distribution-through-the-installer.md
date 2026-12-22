# ADR-022: Distribution through the installer, with the npm name reserved in phase 7

> Status: Accepted
> Date: 2026-12-21
> Basis: The name is `novogent` everywhere, and Novogent reaches each company's machine through its installer.
> Evidence: Source review

## Context

The people who install Novogent are often not technical. Installation must be one command on Linux, macOS or Windows, set up Hermes, the server, the plugin and remote access, and leave everything else to the app. The product's name must be the same everywhere a person meets it.

## Decision

- Install the server code, Node launcher and service once. [ADR-005](005-self-hosted-installation-per-company.md) assigns data and Hermes state to workspaces. A new build must support every registered workspace. Save and try each database before switching. Restore all saved databases and installation records if startup fails. Refuse an incompatible rollback or a purge that would destroy other workspaces.

- Enrollment reuses the company server. Isolate root paths, locks, ports, service names, and plugin links per home. Before changing an executable, determine every affected installation and drain its active work. Verify each client and plugin before resuming. Keep the last consistent version and data available for rollback.

- The name is `novogent` everywhere: the licensor, the npm package and the npm scope.
- The server is distributed through the npm package `novogent`; the install command is `npx novogent onboard` and the update command `npx novogent update` (also one button in the app).
- The installer is the only path that installs or updates Novogent and Hermes on a company's machine. It installs the server as a user service, enables Novogent's Hermes plugin, opens the browser to the founding Bot, sets up outside access and pairs a phone by QR.
- The npm package `novogent` and the `@novogent` scope are reserved in phase 7, before any public text names the install command, together with brand research for the name. Until then nothing is published.
- The iOS and Android apps are distributed through the stores (TestFlight and signed APKs during development); the desktop app as an installer with automatic updates.

## Alternatives and consequences

| Option                                              | Benefit                                                          | Cost or reason not selected                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| An npm installer, `npx novogent onboard` (selected) | One command where Node exists; updates through the same package. | Node must be present first; the installer must work on three systems.         |
| Container images                                    | Reproducible.                                                    | Needs container tooling a non-technical owner lacks; Hermes runs on the host. |
| Per-system native installers for the server         | Familiar.                                                        | Three installers to build and sign before the product is ready.               |

Reserving the name now would publish a placeholder before the product exists; phase 7 bundles the reservation with the release work. The risk is that the name is taken meanwhile.

## Implementation and evidence

Onboarding creates the company server. The [companion installer](../../../../packages/installer/src/companion.ts) sets up a named service, its own working folder, locks and Hermes home. [Maintenance](../../../../packages/installer/src/companion-maintenance.ts) runs at the target. Cross-computer service upgrades still need verification.

The installer, its services and `novogent update` exist ([operations architecture](../references/operations/architecture.md)). The desktop app's release channel is the public GitHub repository `novogent/novogent`, published by `pnpm desktop:release` from a commit with a green `pnpm run ci`; nothing is published there without explicit authorization. The workspace packages are private `@novogent/*` names and are not published. How the installer installs and updates Hermes on each system is open (S21). The [operations architecture](../references/operations/architecture.md) lists the planned steps.

## Verification

Exercise independent homes on shared and separate binaries. A failed trial must leave other installations usable and preserve every binding.

On a clean Linux, macOS and Windows machine, `npx novogent onboard` installs everything and the first Bot works within 15 minutes, with no terminal after the command (phase 4). Publishing the package or reserving the scope is a publishing action that needs explicit authorization.

## Revisit conditions

Revisit if the npm name or scope is taken before phase 7, or if brand research rejects the name.

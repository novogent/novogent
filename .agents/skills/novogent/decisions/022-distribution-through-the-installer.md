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
- An installed server learns of releases by itself. It reads one signed manifest from the newest release of the GitHub repository `novogent/novogent`, not from npm, whose name `novogent` is not registered, so whoever registered it would decide what the address serves. An Ed25519 signature by a key built into the installed version decides whether a release is genuine, wherever its files lie. The private key stays with the maintainer and reaches neither GitHub nor a build server. The request carries no version, no id and no company data.
- Security updates install themselves by default; every other one is announced and waits for an owner. An owner can turn automatic installation off, and can postpone a security update by a day at a time, up to seven days, or one day for an urgent one. An update waits until no Bot is in the middle of a turn, for at most three days, or 24 hours when urgent. It does not install itself when it needs a newer Hermes, when another installation shares this Hermes, or after a person went back from it.
- Code decides all of this. A Bot can read the state, check, postpone and start the installation of the one verified release for an owner who asks; no procedure takes an address, a version or a file. The main Bot's messages are cards the server writes, without a model.
- A server the desktop app installed updates itself in the same way, whether or not the app is open. A Docker image is updated by replacing it and a checkout by its code; these only announce. Replacing its own image would need the container engine's socket, which gives control of the whole machine. A security update that needs a person stays on every owner's screen until it is installed.
- The npm package `novogent` and the `@novogent` scope are reserved in phase 7, before any public text names the install command, together with brand research for the name. Until then nothing is published.
- The iOS and Android apps are distributed through the stores, and later versions of their code arrive from the company's server ([ADR-033](033-the-phone-app-takes-its-code-from-the-server.md)); the desktop app as an installer with automatic updates.

- LibreOffice, which draws slides and PDF files, is about 300 MB, so onboarding does not bring it. Novogent uses the one a computer has. Else an owner's set-up in the app downloads a build pinned by version and SHA-256 into the installation's folder. Opening a file never installs anything. The container image holds it.

## Alternatives and consequences

| Option                                                      | Benefit                                                                                   | Cost or reason not selected                                                                                 |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| An npm installer, `npx novogent onboard` (selected)         | One command where Node exists; updates through the same package.                          | Node must be present first; the installer must work on three systems.                                       |
| Container images                                            | Reproducible.                                                                             | Needs container tooling a non-technical owner lacks; Hermes runs on the host.                               |
| Per-system native installers for the server                 | Familiar.                                                                                 | Three installers to build and sign before the product is ready.                                             |
| A signed manifest on GitHub Releases (selected for updates) | The channel the desktop app already uses; a stolen GitHub account alone installs nothing. | The maintainer signs each release by hand, and a lost key needs a release signed with another built-in key. |
| Updates from the npm registry                               | One package for the install command and updates.                                          | The name is not registered, and the registry account alone would decide what runs.                          |

Whoever holds the signing key can run code on every installation. `RELEASE_KEYS` is a list so that a release signed with a known key can bring the next one.

Reserving the name now would publish a placeholder before the product exists; phase 7 bundles the reservation with the release work. The risk is that the name is taken meanwhile.

## Implementation and evidence

Onboarding creates the company server. The [companion installer](../../../../packages/installer/src/companion.ts) sets up a named service, its own working folder, locks and Hermes home. [Maintenance](../../../../packages/installer/src/companion-maintenance.ts) runs at the target. Cross-computer service upgrades still need verification.

The installer, its services and `novogent update` exist ([operations architecture](../references/operations/architecture.md)). The desktop app's release channel is the public GitHub repository `novogent/novogent`, published by `pnpm desktop:release` from a commit with a green `pnpm run ci`; nothing is published there without explicit authorization. The workspace packages are private `@novogent/*` names and are not published. Signed updates exist in [the installer's release module](../../../../packages/installer/src/release/index.ts) and [the server's desk](../../../../packages/api/src/updates/desk.ts), with tests on temporary folders. `RELEASE_KEYS` holds the public key; while it is empty, installations ask nothing and the release scripts refuse every release. No run on a real installation is recorded, and the start of the updating process on Windows is unverified. How the installer installs and updates Hermes on each system is open (S21). The [operations architecture](../references/operations/architecture.md) lists the planned steps.

## Verification

Exercise independent homes on shared and separate binaries. A failed trial must leave other installations usable and preserve every binding.

On a clean Linux, macOS and Windows machine, `npx novogent onboard` installs everything and the first Bot works within 15 minutes, with no terminal after the command (phase 4). Publishing the package or reserving the scope is a publishing action that needs explicit authorization.

## Revisit conditions

Revisit if the npm name or scope is taken before phase 7, or if brand research rejects the name.

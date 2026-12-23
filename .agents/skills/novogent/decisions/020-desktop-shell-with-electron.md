# ADR-020: Desktop shell with Electron

> Status: Accepted
> Date: 2026-12-21
> Basis: The desktop client is Electron. The desktop app supports everything, installing Novogent included, and that installation lives in a package the desktop app uses rather than only inside the app.
> Evidence: Source review

## Context

Owners and team members who work at a computer want Novogent as an app: visible in the tray, reachable with a shortcut, with system notifications, and updated automatically, on Linux, macOS and Windows. The web app already holds every page.

## Decision

- A local installation can serve several workspaces. Keep a window and session per workspace address. The local installation shortcut opens the first workspace over loopback. Keep its saved HTTPS address for the next launch. Store only an origin when opening a workspace, never its first owner code.
- A window, session partition, and sign-in belong to a company. Enrolled Hermes roots are resources inside that company. The shell selects a company first and resolves a notification target within it.

- The desktop app is an Electron shell in `apps/desktop` that wraps the Novogent web app. Pages stay in `apps/web`; the shell adds the tray icon with the waiting count, a global shortcut for quick chat, native notifications and automatic updates. After the person allowed a Bot, it also runs that Bot's commands on this computer ([ADR-031](031-a-bot-on-the-persons-computer.md)).
- Its windows are clients of the Novogent API like web and native; they never talk to Hermes, and the app never embeds a Hermes interface.
- Its main process installs and manages the Novogent on its own computer through the installer package (`packages/installer`), the same flows the `novogent` command runs, with the `novogent` package the app carries. It reaches Hermes only through the installer, which runs Hermes's own commands (its installer, `hermes pm`, `hermes plugins`, `hermes gateway install`); it never opens a gateway connection.
- Its main process follows a company whose page is not loaded through that company's Novogent API, on the session its window signed in with, so counts, notes and their answers need no page. The rules for what counts and what a note says have one owner in `packages/core`, which the page uses too.
- Its strings, design values and shared logic come from `packages/i18n`, `packages/tokens` and `packages/core`.
- It ships as an installer with automatic updates.

## Alternatives and consequences

| Option                                 | Benefit                                                                               | Cost or reason not selected                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Electron around the web app (selected) | Same pages as the web; mature tray, notification and update support on three systems. | Large download; Electron security settings to maintain.      |
| The PWA only                           | Nothing to build.                                                                     | No tray, global shortcut or reliable system notifications.   |
| A lighter shell on the system web view | Smaller download.                                                                     | Web view differences per system; less mature update tooling. |

## Implementation and evidence

The company switcher exists. Cross-home navigation through it remains unverified.

Implemented in `apps/desktop` (Electron 45, electron-builder for packaging): the shell opens each company's Novogent the person added, one window and one session partition per company ([ADR-005](005-self-hosted-installation-per-company.md)), with the tray, badge, notes, quick chat and `novogent://` links across them; its main process runs the installer for the Novogent on its own computer; it updates itself through electron-updater from the public GitHub repository `novogent/novogent` and, on the person's one click, restarts into the new version and updates the Novogent on its own computer with it. Evidence on Linux is unit tests and `pnpm smoke --config desktop.config.ts` on a headless compositor; on macOS (Apple silicon) the installed app has installed the Novogent on its own computer and opens it. Windows has no run. The window loads the web app's own origin, so `createAuth`'s `desktopOrigins` stays unused. The [desktop architecture](../references/desktop/architecture.md) records the Linux findings for plan S18 and what is open.

## Verification

Open two companies with the same profile names and two homes in the first. Verify sign-in isolation and exact navigation after wake.

On Linux, macOS and Windows the installed shell shows the signed-in web app, updates its tray count, opens quick chat from the shortcut, shows a notification that opens the right Bot and installs an update. Each system without evidence is a named gap.

## Revisit conditions

Revisit if S18 shows Electron cannot provide notifications, tray or updates on Linux acceptably, or if the PWA gains the missing system features on all three systems.

# Novogent desktop shell

## Scope

Use when changing or verifying Novogent's desktop app: the Electron shell in apps/desktop that opens the company's Novogent web app and adds the address page, a tray icon with the waiting count, the Dock or taskbar badge, a global shortcut for quick chat, native notifications, novogent:// links, a Bot's commands on this computer and automatic updates. The pages inside it are [web-ui](web-ui.md), the oRPC contract is [api](api.md), and packaging and release are [operations](operations.md).

Inputs are the desktop capability, the operating systems it must run on and the web pages it shows. Output is a change to the Electron shell in `apps/desktop` with evidence on each operating system ([ADR-020](../decisions/020-desktop-shell-with-electron.md)). Read the [desktop architecture](desktop/architecture.md) first: it lists the pieces, their behavior, the Linux findings of plan S18 and what is open.

## Procedure

1. Confirm the state in the [desktop architecture](desktop/architecture.md): the shell runs on Linux with evidence and on macOS as an installed app with the open checks listed there, Windows has no run yet, and automatic updates are built with no run against a published release yet.
2. Keep pages in `apps/web`. The shell loads the company's web app from the address the person chose and adds only what a browser cannot: the tray icon with the count of what is waiting, the badge, a global shortcut that opens a quick chat, native notifications, links, opening when the person signs in to the computer, a Bot's commands on this computer after the person allowed that Bot ([ADR-031](../decisions/031-a-bot-on-the-persons-computer.md)) and automatic updates (plan sections 6.1, 6.5 and 7). The page talks to it only through `apps/web/src/lib/desktop.ts`, which does nothing in a browser.
3. The shell's windows are clients like the others: they show the company's Novogent, never talk to Hermes and never embed a Hermes app or the dashboard ([ADR-001](../decisions/001-novogent-is-the-only-interface.md)); a window loads the web app's own origin, so better-auth's trusted origins already cover it. Installing and managing the Novogent on this computer runs in the main process through `@novogent/installer` ([ADR-020](../decisions/020-desktop-shell-with-electron.md)); a flow the shell needs goes into that package, never into the shell, so the `novogent` command gets it too.
4. Keep the renderer unprivileged: no Node access in pages, context isolation and the sandbox, a preload that exposes only named shell functions to the right page, every IPC message checked against its sender and validated with zod, navigation kept to the configured origin, and no remote code loaded into the main process. Store no message content on disk ([ADR-019](../decisions/019-phone-keeps-only-the-chat-list.md)).
5. Strings come from `packages/i18n` in both languages; design values from `packages/tokens`.
6. Verify with `pnpm --filter desktop check-types`, `pnpm --filter desktop test` and `pnpm smoke --config desktop.config.ts <spec…>` with the specs the change reaches (on Linux it runs headless and records the tray and notes over D-Bus; on a Mac its windows are invisible and take no focus), and on macOS and Windows by a run there, or name each operating system without evidence: the window shows the web app signed in, the tray count changes, the shortcut opens the quick chat, a notification appears and opens the right Bot, and an update installs. Packaging, signing and update channels are release work for [operations](operations.md).

## References

- Read the [desktop architecture](desktop/architecture.md) for the pieces, the behavior, the Linux findings and the open questions.
- Read [show the screen](desktop/show-screen.md) when the work touches the picture a person takes of the screen.
- Use [web-ui](web-ui.md) for the pages, [api](api.md) for any procedure the tray needs, [security](security.md) for the shell's trust boundary, and [operations](operations.md) for installers and updates.

## Failure handling

- If a feature can be done in the web app, do it there; the shell does not fork pages.
- If an operating system is not available, keep its acceptance open and name the run needed.
- If automatic updates need signing certificates or accounts, stop at that boundary; they belong to the maintainer.

## Completion

The shell runs the signed-in web app on each required operating system with its tray, shortcut, notifications and updates proven by observation, or each missing piece is a named gap with its plan item.

## Decisions

- [ADR-020: Desktop shell with Electron](../decisions/020-desktop-shell-with-electron.md), Accepted.
- [ADR-032: The browser runs where the person chose](../decisions/032-the-browser-runs-where-the-person-chose.md), Proposed; nothing is built.

---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn: []
plan: 3hkwmryl
reason: null
history:
  - at: 2026-12-17T07:47:12.354Z
    actor: claude-code-26bc0508
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-17T07:47:20.709Z
    actor: claude-code-26bc0508
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T07:47:20.927Z
    actor: claude-code-26bc0508
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T10:27:11.055Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T10:40:16.757Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T10:52:45.340Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T10:52:45.577Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
  - at: 2026-12-17T14:07:26.157Z
    actor: claude-code-e07f53e4
    action: transition
    from: done
    to: ready
    reason: Restate the platform gap without attributing it to a person
  - at: 2026-12-17T14:07:27.011Z
    actor: claude-code-e07f53e4
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-17T14:07:27.703Z
    actor: claude-code-e07f53e4
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T14:07:28.494Z
    actor: claude-code-e07f53e4
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Export a chat

## Objective

A person saves a Bot Chat or topic as a file (Markdown, HTML or JSON) to keep or share it outside Novogent.

## Scope

Included: an export action on the Bot Chat and on topics; the three formats Hermes renders; hiding secrets in the file by default, with Hermes's redaction; the file arriving as a download in the browser and in the desktop app.

Excluded: exporting routine runs, messaging chats and group chats, and exporting several chats at once.

## Acceptance criteria

- [x] The Bot Chat and every topic offer an export in Markdown, HTML and JSON.
- [x] The downloaded file holds the conversation in the chosen format, named after the Bot and the chat.
- [x] Secrets are hidden in the file unless the person turns that off for this export.
- [x] The export works in the desktop app as well as in the browser.
- [x] A failed export says so instead of saving an empty file.
- [x] Every new string exists in Turkish and English, and the action passes the accessibility scan in light and dark.

## Verification

The Hermes-first check confirms `session.export` on the shared gateway of the development Hermes. API tests cover each format, redaction on and off, and a refused export. A smoke spec exports a chat the run created and checks the downloaded file, at 390 px in Turkish with the accessibility scan in light and dark. The desktop download is checked by a run of the desktop app or named as a gap.

## Evidence

Commit 2f44688 (`feat(api,web): export a chat as Markdown, HTML or JSON`). Hermes-first rung 1: `session.export` on the shared gateway at Hermes 1.0.5 renders and redacts the file.

- `pnpm hermes:contract` passed against the development Hermes with the fake model: the Bot Chat exports as Markdown, HTML and JSON; a `ghp_` secret sent in the chat is absent with `redact` and present without it; a topic's export holds the topic and not the Bot Chat.
- `pnpm --filter @novogent/api test` 339 pass, among them `bots.test.ts`: the format and `redact` reach the Bot, `TOO_LARGE` and `EMPTY` come back by name.
- `pnpm --filter @novogent/core test` 378 pass (`exportFileName` with each extension); check-types of `@novogent/hermes`, `@novogent/api`, `@novogent/core` and `web` exit 0; `pnpm lint` exit 0.
- `pnpm smoke chat-composer.spec.ts -g "exports as a file"` passed: a Markdown export named `<Bot> - <chat>.md` holds the reply and hides the secret; a JSON export with hiding turned off holds it; the sheet is captured with the accessibility scan.
- Desktop on macOS: `pnpm smoke --config desktop.config.ts -g "first run asks|exports from the window"` passed (commit aa19c9a). The window hands the export to Electron's download, which the test answers in the main process as the save dialog would; the saved `<Bot> - <chat>.md` holds the message the run sent. Running it needed commit 6b6246b, which fixed two first-run assertions that no longer matched the shell (the frame ground, the development name).
- Gap: iOS and Android.

## Notes

The chat header owns the chat's menu (`apps/web/src/components/chat/header.tsx`).

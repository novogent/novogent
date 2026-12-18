---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn: []
plan: 3hkwmryl
reason: null
history:
  - at: 2026-12-17T07:47:12.762Z
    actor: claude-code-26bc0508
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-17T07:47:22.036Z
    actor: claude-code-26bc0508
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T07:47:22.254Z
    actor: claude-code-26bc0508
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T11:09:12.072Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T11:23:04.812Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T11:23:05.043Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Keep the computer awake while Bots work

## Objective

On an installation that runs on a person's computer, the computer does not fall asleep while Bots are working, so their work, routines and remote access are not cut off; the owner chooses off, while Bots work, or always.

## Scope

Included: the setting in Settings, Server with "while Bots work" as the default; the Novogent server holding the operating system's own sleep prevention while any Bot works (or always), on macOS, Linux and Windows; releasing it when work ends or the setting changes.

Excluded: preventing sleep when a laptop lid closes, and installations in containers, where the page says the setting does not apply.

## Acceptance criteria

- [x] Settings, Server offers off, while Bots work and always, with while Bots work chosen on a new installation.
- [x] With while Bots work, the computer stays awake from the first working Bot until the last one finishes, and may sleep after.
- [x] With always, the computer stays awake while Novogent runs; with off, Novogent never holds it awake.
- [x] Changing the setting takes effect without restarting Novogent.
- [x] In a container, the page says the setting does not apply.
- [x] Every new string exists in Turkish and English, and the page passes the accessibility scan in light and dark.

## Verification

The Hermes-first check confirms Hermes offers no API for this, so the Novogent server owns it. Unit tests cover the command used on each operating system and its release. Local runtime on this Mac: with a development Bot working, `pmset -g assertions` shows Novogent's assertion, and it is gone after the turn. A smoke spec changes the setting through Settings, Server, at 390 px in Turkish with the accessibility scan in light and dark. Linux and Windows runtime are named gaps unless run there.

## Evidence

Delivered in 676fa55 (`feat(api,web): keep the server's computer awake while Bots work`).

- Hermes-first: rung 4, the Novogent server. Hermes 1.0.5 has no sleep prevention for a server (its desktop app holds Electron's own); its `/api/status` reports `gateway_busy`, which the server's desk reads every 15 seconds.
- Unit tests: `pnpm --filter @novogent/installer test` 33 pass (the command for macOS, Linux and Windows tied to the server's process; the hold starts once, ends on release, and a tool that ends by itself is not restarted). `pnpm --filter @novogent/api test` 346 pass (the desk holds while a turn is in flight and releases after, always and off as chosen, nothing where it does not apply; the owner changes the choice and a member gets FORBIDDEN).
- Static: `check-types` 0 for `@novogent/db`, `@novogent/installer`, `@novogent/hermes`, `@novogent/api`, `web` and `server`; `pnpm lint` 0; `pnpm validate` on the 16 touched files passed; `oxfmt --check` clean; `pnpm db:check` "Migrations reach the schema."
- Local runtime on this Mac against the development Hermes: the desk with the real `caffeinate`, while bora ran a long fake-model turn. Idle: no assertion. During the turn: `pmset -g assertions` listed `PreventUserIdleSystemSleep` from the server's `caffeinate -i -w <pid>`. After the turn: gone.
- Smoke: `pnpm smoke settings -g "keeps the computer awake"` 2 passed. While Bots work is chosen on a new installation; always holds the computer awake at once and holds after a reload; off releases it; the container answer shows the note in place of the choice; the accessibility scan runs in light and dark for both states. No hold was left after the stack stopped.
- Named gaps: Linux (`systemd-inhibit`, which polkit may refuse; a refusal is logged and not retried) and Windows (PowerShell `SetThreadExecutionState`) were not run on those systems. iOS and Android are out of scope for a server setting.

## Notes

Settings need a persisted value; check `packages/db` for an existing server settings table before adding one.

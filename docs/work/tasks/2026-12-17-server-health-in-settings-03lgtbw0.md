---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn: []
plan: 3hkwmryl
reason: null
history:
  - at: 2026-12-17T07:47:12.490Z
    actor: claude-code-26bc0508
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-17T07:47:21.149Z
    actor: claude-code-26bc0508
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T07:47:21.372Z
    actor: claude-code-26bc0508
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T10:52:45.808Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T10:55:22.457Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T10:55:22.732Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
  - at: 2026-12-17T14:07:38.052Z
    actor: claude-code-e07f53e4
    action: transition
    from: done
    to: ready
    reason: Restate the platform gap without attributing it to a person
  - at: 2026-12-17T14:07:39.278Z
    actor: claude-code-e07f53e4
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-17T14:07:39.782Z
    actor: claude-code-e07f53e4
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T14:07:40.228Z
    actor: claude-code-e07f53e4
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Server health in Settings

## Objective

The company owner sees why the server misbehaves without a terminal: Hermes's logs and Novogent's own server log, the configuration problems Hermes finds, and a security audit, all in Settings, Server, beside the repair.

## Scope

Included: a log viewer for Hermes's logs (choosing the log, level and a search) and for Novogent's server log where the installer manages the server; Hermes's configuration issues; running Hermes's security audit and reading its findings.

Excluded: editing configuration from these views, sending diagnostics anywhere, and logs of other machines.

## Acceptance criteria

- [x] Settings, Server shows Hermes's recent log lines, with the log, the level and a search to narrow them.
- [x] Where the installer manages the server, the owner can read Novogent's own server log there too; elsewhere the page says the log lives where Novogent runs.
- [x] The configuration issues Hermes reports are listed in plain words, or the page says there are none.
- [x] The owner can run the security audit and read each finding with its severity.
- [x] Only the company owner can open these views; the API refuses anyone else.
- [x] Every new string exists in Turkish and English, and the page passes the accessibility scan in light and dark.

## Verification

The Hermes-first check confirms `/api/logs`, `/api/config/issues` and `/api/ops/security-audit` on the development Hermes. API tests cover each read, the refusal for a person who is not the owner, and Hermes unreachable. A smoke spec opens each view through Settings, Server on the smoke stack, at 390 px in Turkish with the accessibility scan in light and dark.

## Evidence

Commit d57794f (`feat(api,web): server health in Settings: logs, settings problems, security check`). Hermes-first rung 1: Hermes's dashboard serves `/api/logs`, `/api/config/issues` and the `security-audit` action at 1.0.5.

- `pnpm hermes:contract` passed against the development Hermes: a Bot's agent log narrowed by a search (300 lines), its settings problems (none) and the last audit's state.
- One real audit on the development Hermes through `POST /api/ops/security-audit`: 8 s, 105 components, no known vulnerabilities, read back as `done`.
- `pnpm --filter @novogent/hermes test` 61 pass (`health.test.ts`: findings read with severity, source and fixes; a failed run keeps Hermes's words; no run reads as none). `pnpm --filter @novogent/api test` 341 pass (`health.test.ts`: the owner's log read reaches Hermes with the log, Bot, level and words; the server log is null without an installation; settings problems by Bot; the audit; a member refused with `FORBIDDEN` before Hermes; an unreachable Hermes fails). `pnpm --filter @novogent/installer test` 31 pass (a log file's last 500 lines read whole).
- Check-types of `@novogent/hermes`, `@novogent/installer`, `@novogent/api` and `web` exit 0; `pnpm lint` exit 0.
- `pnpm smoke settings.spec.ts -g "server's health"` passed: the audit row (answered at the network level, since a run sends the package list to OSV.dev), a finding after Check now, the settings problems saying none, the Logs page with its lines, an error level and words that match nothing, and the server source saying it keeps no log here; both views captured with the accessibility scan.
- Gap: the systemd journal read (`journalctl --user`) is unobserved; this Mac has no systemd. The launchd and Task Scheduler file read is covered by the installer test.
- Gap: a settings problem Hermes reports is not reached on the development home, whose settings have none; the API test covers a listed one.
- Gap: iOS and Android.

## Notes

Log lines can hold personal data and secrets Hermes did not redact; the views stay owner-only and nothing leaves the server.

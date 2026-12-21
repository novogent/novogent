---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - 27qemtdb
  - p2mnrhms
  - m1wm8rnc
  - nm9z5q0c
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:38.399Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:33:07.369Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:59.090Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T12:48:59.245Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T13:24:50.022Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T13:24:50.451Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Apply templates and transfer company settings across machines

## Objective

Let an owner apply one company plan to several machines, import a Bot, and hand the company over without losing placement or moving credentials.

## Scope

Own `packages/api/src/templates/`, `routers/templates.ts`, `routers/plans.ts`, `company/transfer.ts`, the template engine and catalog, setup and transfer screens, and development company setup. Keep templates portable. Bind logical Bot references to verified installations at application time. Resolve the company main Bot separately from each home default. Validate required model services, skills, tools, views, and profile conflicts at each destination.

Preview placement and missing requirements before applying. Keep one application per company, with durable per-step outcomes and safe resume. Preserve share links, revocation, share permissions, settings export and import, and change of owner with undo. Remap organization, goals, rules, routines, and references deliberately. Exclude host credentials, pairing grants, and private addresses from portable files.

## Acceptance criteria

- [x] An unchanged single-home template and a distributed template create the intended Bots, views, and routines exactly once.
- [x] An unavailable or incompatible destination is identified before its dependent steps run.
- [x] A restart after partial application resumes without duplicating profiles or misrouting existing references.
- [x] A transfer to a company with different machine identities requires explicit mapping and preserves the single owner.

## Verification

Apply a bundled company with the fake model. Interrupt after a remote Bot is created, then resume and inspect actual profiles and scheduled work. Import the settings into a disposable company, revoke a share link, and test ownership reversal. Check a portable export for sensitive fields.

## Evidence

- Six browser scenarios passed across the bundled company plan, template and settings transfer suites, including explicit mapping and ownership reversal. The API run passed 80 tests. Web and API types and the skill checks passed.
- A local TLS run with two Hermes 1.0.7 homes and the fake model interrupted a distributed agency role immediately after profile creation. The other home had no such role. The placement check rejected moving it, reported the offline destination and let the same home finish after reconnection. Replaying left one profile, one view and one routine. A share from that profile was readable and revocation removed access.

## Notes

Keep template files free of installation-specific defaults. The product's company plans are distinct from the repository's work records.

Implemented in a5cd5775 and cbbfa585. The first TLS trial exposed an unfinished plugin setup. A retry now verifies the pending receipt before enabling the plugin. The successful trial ran the notification service against a private database. Test profiles and jobs were removed. Both Hermes homes ran on the same Mac. Web placement follows the company plan and Bot creation screens. No mobile runtime or real provider was exercised.

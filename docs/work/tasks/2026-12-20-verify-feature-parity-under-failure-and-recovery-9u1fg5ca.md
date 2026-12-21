---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
dependsOn:
  - 1rarhkyg
  - gel27uhr
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:39.034Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:33:52.457Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:36:00.223Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T13:58:55.286Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Verify feature parity under failure and recovery

## Objective

Demonstrate that one company works across Hermes installations through its actual clients and Bots, including the failures no single feature test can expose.

## Scope

Own the integrated journey under `tooling/e2e/`, contract coverage, and the final comparison against the live product. Rerun the entry-point inventory and reconcile every addition, rename, and missing caller against member evidence. Include setup, sign-in, invitations, access and security, company and user settings, appearance, updates, and What's new alongside Bot workflows. Confirm the as-built ADRs, product status, installation guide, command reference, and support limits.

Exercise a new one-home company, same-host independent homes, and a genuine remote host. Within one company, give two Bots equal local names, assign a goal from one to the other, exchange a file, request a decision, and return a report. Break the connection after an accepted write. Enforce pause, reconnect, resume, revoke, and restore while a second company remains open. Compare persisted effects, rendered state, and audit history.

## Acceptance criteria

- [ ] Every current entry point has direct evidence at its required level, with no silent local-only path.
- [ ] The combined journey produces one card execution, decision, report, charge per billable event, and authorized notification per intended device.
- [ ] A healthy home continues through partial failure without stale grants, duplicate sends, or cross-company effects.
- [ ] A clean one-home installation still works without additional configuration.
- [ ] The final comparison accounts for every uncovered platform, provider, or capability and does not mark missing required proof as passed.

## Verification

Use the plan's contract, plugin, package, route, and desktop checks. Run the new combined smoke journey at phone width with keyboard and accessibility checks. Verify Turkish and English and both themes. Record versions, topologies, failure points, and observed outcomes in the work records. Check every acceptance item against the actual recipient and the unchanged negative control. Run `pnpm work:check` and `pnpm work:sequence --check`.

## Evidence

## Notes

Only close the parent with its own integration evidence. Take missing behavior back to its owner. Distinguish current platform exclusions from regressions. Real provider contact, external delivery, and publication require separate authority.

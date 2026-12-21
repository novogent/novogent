---
schemaVersion: 1
status: blocked
priority: normal
owner: null
dependsOn:
  - 1rarhkyg
  - gel27uhr
plan: d2ggkyjt
reason: An independent physical test computer is unavailable. The two-home web and desktop journey passed on one host. Cross-network verification and recovery remain open under ADR-009.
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
  - at: 2026-12-21T14:32:05.109Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T14:32:32.391Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: blocked
    reason: An independent physical test computer is unavailable. The two-home web and desktop journey passed on one host. Cross-network verification and recovery remain open under ADR-009.
---

# Verify feature parity under failure and recovery

## Objective

Demonstrate that one company works across Hermes installations through its actual clients and Bots, including the failures no single feature test can expose.

## Scope

Own the integrated journey under `tooling/e2e/`, contract coverage, and the final comparison against the live product. Rerun the entry-point inventory and reconcile every addition, rename, and missing caller against member evidence. Include setup, sign-in, invitations, access and security, company and user settings, appearance, updates, and What's new alongside Bot workflows. Confirm the as-built ADRs, product status, installation guide, command reference, and support limits.

Exercise a new one-home company, same-host independent homes, and a genuine remote host. Within one company, give two Bots equal local names, assign a goal from one to the other, exchange a file, request a decision, and return a report. Break the connection after an accepted write. Enforce pause, reconnect, resume, revoke, and restore while a second company remains open. Compare persisted effects, rendered state, and audit history.

## Acceptance criteria

- [ ] Every current entry point has direct evidence at its required level, with no silent local-only path.
- [x] The combined journey produces one card execution, decision, report, charge per billable event, and authorized notification per intended device.
- [x] A healthy home continues through partial failure without stale grants, duplicate sends, or cross-company effects.
- [x] A clean one-home installation still works without additional configuration.
- [x] The final comparison accounts for every uncovered platform, provider, or capability and does not mark missing required proof as passed.

## Verification

Use the plan's contract, plugin, package, route, and desktop checks. Run the new combined smoke journey at phone width with keyboard and accessibility checks. Verify Turkish and English and both themes. Record versions, topologies, failure points, and observed outcomes in the work records. Check every acceptance item against the actual recipient and the unchanged negative control. Run `pnpm work:check` and `pnpm work:sequence --check`.

## Evidence

- On 2026-12-21, `pnpm smoke --config multi.config.ts --evidence` passed against two independently guarded Hermes 1.0.7 homes on one Mac with the development model, separate locks and an outbound loopback WebSocket (96365c79). Earlier runs also exercised WSS through a local TLS proxy. Neither crosses a physical machine boundary.
- The owner paired from a 390 px keyboard session. Chromium and Electron opened the same second-home attachment. The browser read its contents after reload. The second `ada` had a different company ID and gained exactly one metered model call with a positive cost delta. The company marked it missing when offline. The model used test rates.
- The companion's plugin endpoint assigned a goal to the primary namesake. The harness discarded the caller's receipt after accepting an escalation and disconnected the companion. One pending question was readable in the company log and a premature revocation returned a conflict. One encrypted notification reached the registered loopback receiver with the right decision URL. The primary still read the file and finished the card with one start and one completion.
- The owner answered offline. Restarting the isolated company server preserved the settled, undelivered decision and completed card. Both homes acknowledged the pause before resume. The answer reached the original Bot, the report had the correct author, the owner revoked the installation and the retired credential failed. SQLite contained one delivered decision and the expected pair and revoke events. The primary Bot kept its ID. A separate desktop window stayed open on a second local origin. It received neither the sign-in cookie nor an authorization header or navigation event. This origin was a controlled receiver.
- A cancellation racing revocation previously terminated the company process. A failing test reproduced it before f63904ae. The 13 remote client tests and four server peer socket tests passed after the fix, as did `pnpm hermes:contract:multi` with both gateways. The browser and desktop journey then passed with the real process restart.
- The paired machine screen passed the automated accessibility checks in English and Turkish, light and dark, at 390, 768 and 1280 px. Five desktop cases passed, covering owner versus member access, initial sign-in, two company partitions, proxy errors and a cached offline page. The setup and recovery guide, as-built decisions, product and command references were reconciled in 205649bb. `pnpm skills:check` and `pnpm agents:check` passed.
- Recovery evidence comes from the separate protected two-home exercise in 1rarhkyg. It includes a real development Hermes backup and import, interruption, rollback, replacement and trust invalidation. The combined browser run restarted its own server. It did not replace the development homes or restore a live installation.
- Fourteen one-home browser cases passed without pairing. They exercised first signup, sign-in, session loss and return, invitation use and refusal, passkey changes, device sign-out, appearance preferences across devices and What's new.
- The final scoped run passed 98 API tests for enrollment, routing, metering, decisions and Bot actions. The plugin doctor and all 181 plugin tests passed on Hermes 1.0.7. Server, API and browser harness type checks, the catalog dependency check and the migration-to-schema check passed. The working checkout includes a separate unstaged `keys` import in `packages/hermes/scripts/contract.ts`. The single-home contract used that checkout.
- The final inventory matches 424 public procedures under 49 router keys, the Bot catalog (52 explicit refusals), action descriptions and all three procedure references. The four transport procedures are private. The context index correction c280892b recovered composed groups and returned procedure factories. Removing `bots.send` from the comparison triggered the missing-entry check. Running these procedures on another computer remains unverified.
- Against the 416-operation planning snapshot, `apps.backend` and `apps.prompt` bring pages, views and apps to 24. `company.waiting` brings company and organization to 14, `groups.eligibility` brings groups to 13, `plans.placement` brings templates, plans and transfer to 24. `settings.machines`, `settings.manageMachine` and `settings.pairMachine` bring settings, Hermes settings and remote access to 28. No path disappeared and each matched one owner under exact-path precedence.

## Notes

Only close the parent with its own integration evidence. Take missing behavior back to its owner. Distinguish current platform exclusions from regressions. Real provider contact, external delivery, and publication require separate authority.

Resume with a separate physical test computer, a disposable development Hermes and the fake model. Keep the two existing test homes and add that machine as the third home to the same company. Verify the reachable HTTPS origin, certificate, WebSocket upgrade, installation identity and cross-home room route. Repeat the combined journey with a real second company window and a genuine transport interruption before the caller receives acknowledgement. Restore a complete protected backup into isolated destinations and verify renewed trust, counts, files, history and the unchanged control. Record versions and both positive and negative observations. Keep the plan open until these checks pass. No production service, external provider, live push delivery, paid usage, iOS or Android is certified by the local runs.

---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn: []
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:34.571Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:28:38.987Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:28.157Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:54.896Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-20T23:42:00.294Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-20T23:47:56.321Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-20T23:47:56.649Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Amend the company and Hermes architecture decisions

## Objective

Give every owner the same answer to who owns a company, a Bot, and a remote action. Resolve the current one-home constraints before implementing any new path.

## Scope

Edit the governing records in `.agents/skills/novogent/decisions/` in place. Apply these proposed amendments.

- ADR-005 keeps one company server and one company database. Allow one or more enrolled Hermes roots on the same host or different hosts. Specify which records stay central, what travels, where it persists, and how disconnect affects access. Separate companies stay separate.
- ADR-007 keeps Hermes's version-matched client at the execution host. Keep gateway tickets local and single use. Define how the company authenticates a host, scopes authority, detects the wrong installation, and revokes access. ADR-013 covers remote access, callbacks, and signed hooks. Preserve the client boundary in ADR-010.
- ADR-008 keeps one profile and exactly one Bot Chat per Bot. Give each Bot a stable company identity bound to a home and profile. Scope subordinate IDs, distinguish the main Bot from local defaults, and spell out rename, reuse, and replacement.
- ADR-009 names the isolated test homes, locks, workspaces, and fake model checks. Retain the refusal of real homes.
- Reconcile ADR-003, ADR-011, ADR-022, ADR-024, ADR-026, ADR-027, and ADR-028 with the new runtime, storage, policy, memory, and placement rules. Review desktop and notification decisions for company isolation.

Update affected rules in `AGENTS.md`, the decision catalog, skill references and evaluations, system map, glossary, product, configuration, deployment, and development references. Keep current implementation gaps explicit.

## Acceptance criteria

- [x] Each conflicting accepted clause has one replacement in its original record with consequences, alternatives, evidence, and revisit conditions.
- [x] A reader can trace two profiles named `default` to distinct Bots while finding one main Bot and one company authority.
- [x] An offline, replaced, or foreign installation has a defined rejection and recovery path.
- [x] No active instruction requires one home per company or allows a client to hold Hermes authority.

## Verification

Trace company creation, a remote Bot turn, and a revoked host through the updated decisions. Search for single-home, local filesystem, profile-name, and loopback assumptions. Distinguish the loopback contracts that remain local. Run `pnpm agents:check`, `pnpm skills:check`, and the changed routing cases without paid calls. Check links and format only edited files.

## Evidence

- Source review on 2026-12-20. ADR-005 and ADR-011 keep setup and the main binding central. ADR-008 resolves two local `default` profiles through separate company IDs. ADR-007 and ADR-010 authorize a remote turn before dispatch, retain its ticket on the host and reject late results on revocation. ADR-005 requires reconciliation or verified restore before resuming.
- Checked the rules, catalog, references, glossary and deployment guidance for single-home, profile-name and loopback assumptions. Local attach, dashboard and plugin listeners stay on their execution host. Current singleton limits are marked.
- `pnpm agents:check`, `pnpm skills:check` and formatting passed. Offline `skills:eval --replies` scored the three changed routing cases with supplied answers. No model or runtime was exercised.

## Notes

Record the basis for each accepted change. A proposal does not authorize wider access, retention, or outbound data flows. Resolve any such decision before the dependent implementation. Keep the existing records active until their amendments are accepted.

The shared policy and roster require one authority. Independent execution requires a binding per Bot, version checks per installation and isolated test homes. The accepted records define these boundaries. They grant no live pairing, data transfer, or external access.

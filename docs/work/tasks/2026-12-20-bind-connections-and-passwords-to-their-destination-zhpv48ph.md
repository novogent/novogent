---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
dependsOn:
  - gaewkv8s
  - h29yvbn8
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:37.110Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:31:43.882Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:57.669Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T09:49:01.994Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Bind connections and passwords to their destination

## Objective

Let a person connect a service or unlock a password store for one Bot without exposing another machine's credentials.

## Scope

Own `connections`, `passwords`, `secrets`, `scans`, matching modules under `packages/hermes/src/`, and Bot connection, password, and request screens. Bind MCP discovery, address setup, OAuth returns, health, operation responses, and reconnect to the initiating person, company, home, and Bot. Keep vault records, password manager sources, unlock state, and API keys in the owning Hermes.

Use the existing secret schemas and signed-in procedures. Resolve a request from its stored tool call and original target. Route a scanned code or key only to the intended action. Cancel incomplete flows on revocation. Keep provider material out of transcripts, browser history, diagnostics, and Bot-visible responses.

## Acceptance criteria

- [ ] Two Bots can use a connection of the same name with independent settings.
- [ ] An OAuth return consumed after switching Bots completes only the original authorized request.
- [ ] A stale or cross-home response cannot satisfy another Bot's secret request.
- [ ] Locking, changing, or removing one credential leaves the namesake's store untouched.

## Verification

Use a local provider fixture and disposable values generated at runtime. Start setup from a Bot page and a tool request. Reverse callback order across homes, then replay an expired answer. Inspect destination state, redacted audit output, and unchanged credentials elsewhere.

## Evidence

## Notes

Reuse one server-owned mapping for callbacks. Never trust a destination supplied by a return URL or let a Bot fill a secret field.

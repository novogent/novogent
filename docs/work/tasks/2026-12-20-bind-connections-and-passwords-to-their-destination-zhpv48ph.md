---
schemaVersion: 1
status: done
priority: normal
owner: null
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
  - at: 2026-12-21T10:08:45.052Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T10:08:45.285Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Bind connections and passwords to their destination

## Objective

Let a person connect a service or unlock a password store for one Bot without exposing another machine's credentials.

## Scope

Own `connections`, `passwords`, `secrets`, `scans`, matching modules under `packages/hermes/src/`, and Bot connection, password, and request screens. Bind MCP discovery, address setup, OAuth returns, health, operation responses, and reconnect to the initiating person, company, home, and Bot. Keep vault records, password manager sources, unlock state, and API keys in the owning Hermes.

Use the existing secret schemas and signed-in procedures. Resolve a request from its stored tool call and original target. Route a scanned code or key only to the intended action. Cancel incomplete flows on revocation. Keep provider material out of transcripts, browser history, diagnostics, and Bot-visible responses.

## Acceptance criteria

- [x] Two Bots can use a connection of the same name with independent settings.
- [x] An OAuth return consumed after switching Bots completes only the original authorized request.
- [x] A stale or cross-home response cannot satisfy another Bot's secret request.
- [x] Locking, changing, or removing one credential leaves the namesake's store untouched.

## Verification

Use a local provider fixture and disposable values generated at runtime. Start setup from a Bot page and a tool request. Reverse callback order across homes, then replay an expired answer. Inspect destination state, redacted audit output, and unchanged credentials elsewhere.

## Evidence

- 55959132 routes connections, key and vault operations and scan setup through the verified profile. Reversed returns with identical provider IDs, wrong owner, wrong Bot, replay, link closure before return, reconnect and loopback suppression passed in a local provider fixture. The focused run passed 59 API and 4 server tests, plus API and server types. Hermes's sign-in test, Hermes, i18n and web types, the skill check and the installed Hermes 1.0.7 contract passed.
- A TLS pairing of two development Hermes homes on one Mac created two temporary namesakes. The main Bot and a stored request fixture for the companion added independent disposable keys. A cross-Bot answer was refused, replay was already answered, replacement reached only the second profile and both removals were verified. The values were absent from the returned metadata, request marks and inspected audit rows. Both temporary profiles were removed.
- Seven browser cases passed covering chat requests, the return page, passwords and address setup. The remaining sign-in case passed on rerun after 904d9d02 corrected the obsolete form selector. No external provider login, real scan or paid service was used.

## Notes

Reuse one server-owned mapping for callbacks. Never trust a destination supplied by a return URL or let a Bot fill a secret field.

The primary server maps a digest of the return state and connection to one person and verified destination for the lifetime of the flow. A companion disconnect invalidates that link even when the same machine reconnects.

---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
dependsOn:
  - xnwojfhr
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:35.184Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:29:53.201Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:55.675Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T02:40:52.471Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Route server operations to the owning Hermes installation

## Objective

Execute a request on exactly one intended home, whether that home is local or remote. Bound the effect of a slow or incompatible installation.

## Scope

Replace the singleton in `apps/server/src/services.ts` and context consumers with a company resolver. Keep `packages/hermes/src/hub.ts` responsible for one home. Carry its installation, client version, process environment, lock directory, workspace, HTTP host, attach queue, and cleanup together. Keep the connection per profile. No global environment switching.

Use the proven Hermes transport for each operation. Where a CLI, file, control socket, or local-only client is required, run the narrowly scoped server operation beside that Hermes. Keep gateways, tickets, and raw paths on their host. Validate both directions. Expose typed operations and event streams, never arbitrary commands or an unrestricted HTTP proxy. Bound queues, timeouts, cancellation, and reconnect per home. Separate company reads from combined reads and targeted writes.

## Acceptance criteria

- [ ] A real roster read and profile operation reach two distinct homes without changing process globals.
- [ ] An unsupported method on one host is reported there and never retried on another host.
- [ ] Dropping one transport does not block a healthy Bot or turn an incomplete read into an empty list.
- [ ] Shutdown releases only the owned connections and API processes, leaving other installations and their turns intact.

## Verification

Trace an e2e read and reversible write through the real request context to each host. Check the return path against the registered installation. Exercise drift, an invalid reply, a late event after reconnect, and cancellation under load through the contract harness.

## Evidence

## Notes

Use each home's installed Hermes client. A binary version and a shared hostname are neither sufficient nor unique installation identifiers. An uncertain mutation requires reconciliation by operation ID before any repeat.

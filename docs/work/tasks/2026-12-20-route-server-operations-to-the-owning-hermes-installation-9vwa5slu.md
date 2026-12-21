---
schemaVersion: 1
status: done
priority: normal
owner: null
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
  - at: 2026-12-21T03:18:17.630Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T03:20:01.214Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T03:20:01.554Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Route server operations to the owning Hermes installation

## Objective

Execute a request on exactly one intended home, whether that home is local or remote. Bound the effect of a slow or incompatible installation.

## Scope

Replace the singleton in `apps/server/src/services.ts` and context consumers with a company resolver. Keep `packages/hermes/src/hub.ts` responsible for one home. Carry its installation, client version, process environment, lock directory, workspace, HTTP host, attach queue, and cleanup together. Keep the connection per profile. No global environment switching.

Use the proven Hermes transport for each operation. Where a CLI, file, control socket, or local-only client is required, run the narrowly scoped server operation beside that Hermes. Keep gateways, tickets, and raw paths on their host. Validate both directions. Expose typed operations and event streams, never arbitrary commands or an unrestricted HTTP proxy. Bound queues, timeouts, cancellation, and reconnect per home. Separate company reads from combined reads and targeted writes.

## Acceptance criteria

- [x] A real roster read and profile operation reach two distinct homes without changing process globals.
- [x] An unsupported method on one host is reported there and never retried on another host.
- [x] Dropping one transport does not block a healthy Bot or turn an incomplete read into an empty list.
- [x] Shutdown releases only the owned connections and API processes, leaving other installations and their turns intact.

## Verification

Trace an e2e read and reversible write through the real request context to each host. Check the return path against the registered installation. Exercise drift, an invalid reply, a late event after reconnect, and cancellation under load through the contract harness.

## Evidence

- `pnpm hermes:contract:multi` passed on both development homes. Replaying a confirmed write after an intervening change returned the original receipt and left the later value intact. An unknown operation returned no receipt.
- `068eb9f`, `722a614` and `80cc023` give each home its own hub, verified reconnect, cancellation and bounded attach queue. The two-home contract kept a turn on the first gateway running through the second gateway's disconnect and reopened both chats. The API host test observed a child that ignored termination exit before close resolved.
- `92e926f` exercises the company router against the development homes and an isolated loopback WebSocket. Both namesakes appeared in one roster. Each setting round-trip left its sibling unchanged and restored the starting value. A method absent from the peer returned 501. Dropping the peer made the aggregate return 503 and left the first chat reachable.
- The API binding, installation and remote suites passed 19 tests. They cover foreign or invalid replies, an expired connection, cancellation of a full set of requests, an unsupported capability and a lost acknowledgement reconciled by operation ID on reconnect. Five gateway queue and host lifecycle tests passed. The server, API and contract scripts passed scoped type checks. `pnpm hermes:contract` passed against Hermes 1.0.7 in the shared checkout.
- The independent Agency development server started on its fresh schema with 12 distinct active Bot IDs and one primary home. The web proxy and server returned healthy responses, and the owner setup page opened in Chrome. The original database and template marker remain together under `.dev/multi-hermes/agency-pre-company-ids/`. No old Bot reference was inferred from a name.

## Notes

Use each home's installed Hermes client. A binary version and a shared hostname are neither sufficient nor unique installation identifiers. An uncertain mutation requires reconciliation by operation ID before any repeat.

The peer contract starts with an established session on loopback. It proves the request and response path on one computer. Enrollment, encrypted authentication and revocation belong to d5qi6dvp. The distinct-machine run and persistence through full company restore remain separate acceptance checks. Receipts currently survive a socket reconnect in the same process.

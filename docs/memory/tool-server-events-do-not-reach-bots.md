---
id: tool-server-events-do-not-reach-bots
type: rejected
scope:
  - packages/hermes/src/routine-hooks.ts
created: 2026-12-23
verified: 2026-12-23
links: []
tags: []
---

# A connected service's events cannot start a Bot's routine yet

Hermes's experimental MCP events client (mcp_servers.<name>.events) subscribes from the default profile only: it stores each route with profile default, exposes no HTTP or gateway method, and its docs name subscriptions from a secondary profile under gateway.multiplex_profiles as unsupported. Every Bot but the default one is such a profile.

**Why:** A client of Novogent's own would repeat Hermes's work and need the service's sign-in, which only Hermes holds. A routine's signed webhook already starts a Bot from any service that can call an address.

**Apply:** Reconsider when Hermes serves these subscriptions for a secondary profile; then bind the route to the routine's cron_job as routine-hooks.ts does.

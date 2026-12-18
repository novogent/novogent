---
name: ng-performance
description: "Use when a Novogent change risks, or a report shows, slow requests, screens, queries, streams or bundles: statement count and query plan, gateway calls per request, payload size, render cost on a long chat or list, bundle weight, stream throughput or startup time. Measure at the real caller before and after a change. Gateway and Bot Mode behavior stays with ng-hermes, schema and index changes with ng-data; an unknown failure cause goes to ng-verification."
---

# Measure and improve performance

## Scope

Inputs are the symptom or the change at risk, its real entry point (an oRPC procedure, a screen, an event stream, a route chunk), the data sizes it must serve (messages in a Bot Chat, Bots, tasks, records), and any stated budget. Output is a measurement before and after at that entry point, the change that moved it, and a regression test that fails if the cost returns. A read-only request ends with the measurement and ranked causes.

## Procedure

1. State the cost as a number at a named entry point: SQLite statements per request, Hermes gateway calls per request, rows scanned, response bytes, p95 latency on a named data size, JavaScript shipped to a route, events handled per second, time to a first rendered message. A symptom without a number is measured first. Use [budgets and measurement](references/budgets-and-measurement.md) for the unit and the tool. A throughput figure for scheduled or streamed work is the smallest of the bounds the code enforces on that path: the cadence, each run's time budget and timeout, the batch size and the gateway's own limits. Name the bound that binds.
2. Find the growth shape before the constant. Run the operation at two data sizes (for example 10 and 500 messages, or 2 and 40 Bots) and compare. Cost that grows where it should not (N+1 reads, a gateway call per Bot or per message, per-row writes, an unbounded history load) is the defect; a slow constant comes second.
3. Trace the path with `pnpm ctx find <words>` and `pnpm ctx consumers <Symbol>` from entry point to query or gateway call, and read `pnpm ctx recall <path>` for recorded traps. Inspect each loop into its callee: `Promise.all`, a function named `batch` and a cache do not change the statement or call count.
4. For a slow query, read its plan with `EXPLAIN QUERY PLAN` on a scratch or seeded development database, never with a mutating statement against data you did not create. Check the index against the predicate and sort, the table's row counts, and whether a subquery runs per row. A new index is a schema change under [ng-data](../ng-data/SKILL.md).
5. Fix at the owner that produces the cost: set-based reads in the router's query, one gateway call where several are made per request ([ng-hermes](../ng-hermes/SKILL.md)), paging or windowing of a long history, a lazy route chunk in the web app, a derived value computed once in `packages/core`. Keep authentication, validation and event ordering intact; removing them is not an optimization.
6. Prove it with a test that runs the operation at two sizes and asserts the statement or call count stays flat, and fails on the old code. For latency, render or bundle claims, record the before and after numbers with the data size, machine and commit.

## References

- [Budgets and measurement](references/budgets-and-measurement.md): units, default budgets, tools for each layer and how to report a measurement.
- [ADR-043](decisions/043-web-performance-budgets.md) for web page and bundle budgets: ceilings per route family, enforced by `pnpm perf:check` (a route with no family or a build over its byte ceilings fails) and measured by `pnpm perf [surface…]` for LCP, CLS and TBT on the isolated smoke stack.

## Failure handling

- If the entry point cannot run locally (no seeded data of the needed size, no stack), measure what can be measured (statement count in a fixture, a plan on a scratch database), and name the unmeasured number as a gap.
- If the fix needs a schema change, a new dependency or a changed Hermes call pattern, follow its owner's boundary; do not trade a contract for speed.
- If a measurement is noisy (latency varies more than the change), report the spread over repeated runs and rely on statement count, call count or rows scanned instead.
- If the cost is a product decision (showing an exact total over a very long history), report the options and their cost rather than silently degrading the answer.

## Completion

The report states the cost before and after at the real entry point with its data sizes, the growth shape at two sizes, the change and its owner, and a test that fails if the statement or call count grows with the data again. Unmeasured layers, such as native startup on a device, are named as gaps.

## Decisions

- [ADR-043: Web performance budgets per route family](decisions/043-web-performance-budgets.md), Accepted.

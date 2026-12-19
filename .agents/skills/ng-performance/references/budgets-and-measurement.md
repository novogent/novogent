# Budgets and measurement

Read this when stating a performance cost or choosing how to measure it. The budgets below are shapes that hold for any data size. The web page budgets of [ADR-043](../decisions/043-web-performance-budgets.md) (LCP, CLS, TBT and gzipped JavaScript per route family, enforced by `pnpm perf:check` and `pnpm perf`) are the only numeric repository budgets; any other numeric budget is set from a measurement of the current state, recorded with its data size, and only then enforced.

## Default budgets

| Layer              | Budget                                                                                                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request statements | Constant in the number of rows returned or written. A list, detail or bulk request issues a fixed number of statements per relation type, not per row.                                  |
| Gateway calls      | A request makes a fixed number of Hermes gateway calls, not one per Bot or per message. A list of Bots does not open one session lookup per Bot on every render.                        |
| Query size         | Every list, history and lookup is bounded by a page size or window; no statement reads an unbounded relation into memory, and a Bot Chat history loads in pages.                        |
| Payload            | A response carries the fields the caller displays or needs, not whole rows or whole transcripts it drops.                                                                               |
| Streams            | An event handler does bounded work per event, and a reducer step does not rescan the whole transcript. A reconnect resumes from a cursor rather than replaying history.                 |
| Web route          | Routes load through lazy chunks; a page does not pull a server-only package into its bundle (the `client-bundle-purity` validator checks that).                                         |
| Native screens     | A long list is virtualized; JavaScript work on the interaction path stays off the render path; the app does not block its first screen on a network round trip it can show a state for. |
| Startup            | The first screen needs the minimum modules and no gateway call; connection and Bot lists load after the first paint.                                                                    |

A change that breaks a shape is a defect regardless of how fast it is on small data.

## First load of the web client

Facts measured with `pnpm perf` on the phone profile (562.5 ms per request, 1474.56 Kbps, HTTP/1.1 from the smoke stack's `vite preview`), which hold for any route added later:

- Requests before the first paint cost more than bytes. The profile adds its latency to every request, and HTTP/1.1 runs six at a time, so 47 small chunks loaded by the entry held the first paint at 7.4 s while their bytes needed under 2 s. The web build puts everything the entry imports statically into one `shell` chunk (Rolldown's `$initial` tag in `apps/web/vite.config.ts`) and groups code two or more routes share by the routes that use it, merging groups under 5 KB into a neighbour (ADR-043 has the comparison). A route's own code stays out of the groups: merged into a neighbour, it loads with every route that neighbour serves, which put the sign-in page at 306 KB.
- A route file's `validateSearch`, `beforeLoad` and `loader` stay in the first load; only its components are split. A zod schema there puts all of zod into every first visit, so route search values are checked with plain functions.
- A workspace package imported through an `index.ts` that re-exports everything needs `"sideEffects": false` in its manifest, or the bundler keeps every re-exported module whose top level runs code; `@novogent/core` and `@novogent/i18n` declare it.
- Every `beforeLoad` runs one after another and before any route's code is requested, so a check that can wait for the route's code (the home's welcome gate) is a `loader`, which runs alongside it.
- Asking for the matched routes' code from `main.tsx` before the router's first load, through `router.loadRouteChunk` or a lazy component's `preload()`, left the pages without a measured LCP on this profile; it is not used.
- Only the active language's catalog loads (about 30 KB gzipped). `main.tsx` awaits it before the first render, so the `catalogPreload` plugin in `apps/web/vite.config.ts` writes an inline script into `index.html` that picks the language as `main.tsx` does and requests the `catalog-<language>` chunk beside the shell; without it the catalog cost a round trip after the shell, and the sign-in and chat pages got slower. The script sits before the stylesheet, because an inline script after one waits for it to load.
- A menu, popover or the palette in the signed-in frame is a plain button until a pointer, focus or press asks for it (`deferPopup` in `apps/web/src/components/deferred-popup.tsx`, `deferred` in `apps/web/src/lib/deferred.ts`). Base UI's menu is about 45 KB that every signed-in route would otherwise load.
- A warm open is served by the service worker's precache, so whatever the first paint needs must be in it. The Inter latin and latin-ext fonts are; without them the roster's warm LCP waited on a font request.
- A list painted from two streams shifts when the second arrives. The roster holds its rows (bones) until the groups' first answer, at most 1 s after the Bots are known, because group rows sit among Bot rows by activity.
- A picture keeps one box from placeholder to loaded picture or failure. A chat keeps to its newest line, so a picture that took its own size on load moved everything above it (CLS 0.27 on `/bots/ada`).
- A long list's first draw is a long task. The chat draws 40 entries at first and draws its thread from `useDeferredValue` copies, which React renders in slices; drawing 102 entries at once was one 526 ms task, and every change to the thread's context redrew all of them again. A deferred redraw starts over whenever another render comes first, so the chat takes a streaming reply's events in batches (`LIVE_BATCH_MS` in `use-bot-chat.ts`): applied one by one, every few milliseconds, they left the thread on its first frame until the turn ended.
- `pnpm perf` waits for the network to go quiet watching from before the navigation; a watch started at `load` missed the catalog request and reported no first paint.

## Measure each layer

| Layer                | Tool                                                                                                                                                                                                                                                 | Evidence level    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Statement count      | A counting logger passed to the Drizzle instance in the owner's test (`drizzle(client, { logger })`), run at two sizes with the count asserted. Raw statements issued on the client directly are not logged; count those by wrapping the client.     | Fixture execution |
| Gateway call count   | The fake gateway behind `BotConnection` in a package test counts calls per request; `pnpm hermes:contract` shows which gateway methods a flow reaches on the development Hermes.                                                                     | Fixture execution |
| Query plan           | `EXPLAIN QUERY PLAN` for a `SELECT` on a scratch or seeded development database; plain `EXPLAIN` forms for anything that writes.                                                                                                                     | Local runtime     |
| Request latency      | Repeated requests against the isolated smoke stack with the data size stated; report median and p95 over at least 20 runs. A single timing is not a measurement. The fake model answers instantly, so it measures the server path, not a real model. | Local runtime     |
| Page load and render | `pnpm perf [surface…]` for LCP, CLS and TBT on the web client, or a `pnpm smoke` spec reading the navigation and long-task entries at the widths the UI evidence uses.                                                                               | Local runtime     |
| Bundle weight        | `pnpm perf:check` against an existing production build of the web app. Building an app is a lifecycle action that needs an explicit request; without a build, compare the imports a change adds instead.                                             | Build output      |
| Native performance   | A simulator or device profile of the screen, or the bundle report of the native build; iOS runs on a Mac. Without one, native cost is a named gap.                                                                                                   | Device evidence   |

Name the evidence level of every number. A statement count from a fixture proves the query shape; it does not prove latency on a real installation or on a phone.

## Report a measurement

State, for each number: the entry point, the data sizes, the commit and dirty-path count, the machine or stack, the number of runs, and the before and after values. Put the shape result (flat or growing across two sizes) first, because it holds on every machine.

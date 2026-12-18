# ADR-043: Web performance budgets per route family

> Status: Accepted
> Date: 2026-11-28
> Basis: The agent-operated repository ([ADR-040](../../ng-work/decisions/040-agent-operated-repository.md)): every web route has a budget held by two checks; the LCP ceiling holds the installed app's warm open, and a first visit gets a looser measured ceiling.
> Evidence: Local runtime (`pnpm perf web` and `pnpm perf:check` on the isolated smoke stack)

## Context

Nothing in the repository stops a screen from getting slow or a bundle from growing: lint, types and tests do not measure load cost. The web client is a React 19 and Vite application with TanStack Router file routes, installed as a PWA, and people open it on a phone as often as on a desktop. Its router tree is generated into `apps/web/src/routeTree.gen.ts`, so the set of routes is known from source.

Scope: the web application, its route tree, its production build output and the isolated smoke stack. Native applications, API latency and gateway throughput are out of scope; [ng-performance](../SKILL.md) covers those with statement counts, call counts and request timings.

## Decision

Every route of the web client has a budget, and two checks hold the budgets.

- One budget file under `tooling/e2e/src/perf/` states, per route family, the route-tree destinations it covers (an exact path, or a prefix ending in `/*`), whether it is measured signed in or signed out, the sample pages the live runner opens, a shell JavaScript ceiling and a per-route JavaScript ceiling. Every ceiling carries its criterion, and every breach message prints it.
- Vitals: LCP at most 2500 ms and CLS at most 0.1, the Core Web Vitals "good" thresholds, imported from `web-vitals` rather than retyped, measured on a warm open: the installed app opening again, its document and code served by its service worker. INP needs a user interaction and a navigation has none, so a lab run measures Total Blocking Time as INP's proxy, with a ceiling of 200 ms. INP itself is not measured.
- First visits: a family with samples also has a first-visit LCP ceiling (`coldLcp`), measured with empty caches and no service worker. On the phone profile a first visit downloads the shell before anything paints (first paint at about 3.9 s for 199 KB), so no first visit meets 2500 ms. Its ceiling is the measured median rounded up to the next 500 ms, and it only tightens.
- Profiles: the phone profile is 390 by 844 under the mobile throttling that Lighthouse applies (4x CPU slowdown, 562.5 ms request latency, 1474.56 Kbps down and 675 Kbps up), and the desktop profile is an unthrottled 1280 by 800. A route family is measured on the profile of the device its audience mostly uses; the Bot list and Bot Chat are measured on the phone profile.
- Bytes are gzipped JavaScript, a stand-in for transfer size. No byte ceiling is invented in advance: the ceilings hold a measured production build, rounded up to the next 10 KB, and only tighten unless this record states why one rises. The shell counts the entry's first load plus the heavier language catalog, because a first visit loads exactly one catalog beside it.
- Coverage: `pnpm perf:check` reads the route tree from the generated file with the TypeScript parser and fails, naming the route, when a destination has no family, when two families cover one destination, or when a family pattern matches no route. There is no second route inventory.
- Bundle weight: the same check reads an existing build and never builds one. Absent build output is reported as unmeasured, and a build whose per-route chunk information cannot be read fails.
- Live vitals: `pnpm perf [surface…]` measures the samples against the isolated smoke stack, a production build served by `vite preview` on the development Hermes with the fake model. Each sample opens three times as a first visit, on a fresh page with a cleared cache and service workers blocked, and three times warm, in a second context that allows service workers once an unthrottled visit has installed the app and its worker controls the page; each median is compared with its ceiling. A warm run whose document did not come through the service worker fails, because it would measure a network load. A run waits for the network to go quiet, watching from before the navigation, because the entry asks for its language catalog before `load` fires. A sample that redirects or answers 400 or above fails, because it would measure another page. Each sample writes a JSON sidecar with the runs, medians, ceilings, profile, `HEAD` commit and dirty-path count.

- Ceilings: every ceiling holds the second build of 2026-12-01 (vite build, gzip level 6). The shell is 200 KB (measured 199.3 KB), sign-in 80 KB (70.8 KB), a signed-in route 210 KB (208.9 KB on `/groups/$groupId`), the chat 250 KB (242.0 KB) and a Bot page 220 KB (210.6 KB on about). That build loads one chunk as the first load, with only the active language's catalog beside it, requested by an inline script in `index.html` so it adds no round trip. The signed-in frame's menus, popovers and palette are plain buttons until a pointer, focus or press asks for them. Code two or more routes share is grouped by the routes that use it. Most of a signed-in route's weight is still the frame's sidebar roster, which every signed-in route loads.
- Rises: the chat rose from 10 KB to 11 KB on 2026-11-28 for the keyboard-reachable message log (ADR-050) and translated sign-up errors, and to 110 KB on 2026-11-29 when the Bot Chat gained Markdown, work lines, asks, the composer, find and export, and the frame's menus joined every signed-in route. The first build of 2026-12-01 made the first load one chunk and set every ceiling again (shell 230 KB, sign-in 100 KB, signed-in route 250 KB, chat 260 KB, Bot page 270 KB); the second build tightened each to the values above.
- Grouping: shared code is grouped with Rolldown's `entriesAware` groups at `minShareCount: 2`, and a group under 5 KB joins its closest neighbour. A route's own modules stay out of the groups, because merged into a neighbour they load with every route that neighbour serves. The reply renderers' libraries (KaTeX, Mermaid and the packages they depend on) have a `renderer` group of their own, ranked below the shell and above the shared groups: grouped with shared code, a few kilobytes of Mermaid joined the board's chunks. A group under the threshold merges into the group whose set of routes differs least from its own, and the merged chunk loads for both sets, so a small module the signed-in frame shares with one screen brings that screen's chunk to every signed-in route. Code the frame runs therefore lives in the frame's own modules (the company's live updates in `components/company/live.ts`, the menu focus window in `shell-context.ts`, the template ids in `packages/core/src/bots/template-ids.ts`), and the sign-in page imports nothing of the frame's at run time (it reads the desktop bridge from `window`); `pnpm perf:check` shows the breach when a change undoes this. The service worker leaves the chunks only the renderers reach out of its precache, so an install does not fetch several megabytes for a diagram it may never show. Gzipped JavaScript over the shell on the builds compared:

  | Grouping                                | Sign-in | Roster   | Chat              |
  | --------------------------------------- | ------- | -------- | ----------------- |
  | 20 KB merge, a route's own code grouped | 306 KB  | 313 KB   | 306 KB            |
  | 20 KB merge, shared code only           | 154 KB  | 229 KB   | 251 KB            |
  | 10 KB merge, shared code only           | 70.5 KB | 178 KB   | 252.5 KB          |
  | 5 KB merge, shared code only (chosen)   | 70.8 KB | 152.8 KB | 241.8 KB          |
  | No merge                                | 65.8 KB | 103 KB   | 226 KB (80 files) |

  Without merging, the chat's 80 files each cost a request on the phone profile; the 5 KB merge loads 39.

- Measurements on the second build of 2026-12-01 (medians of three, phone profile): warm LCP 980 ms on `/login`, 2172 ms on `/`, 1160 ms on `/bots/ada` and 1056 ms on `/invitations`, with CLS 0 and TBT at most 122 ms on each. First visits took 5112, 7820, 8312 and 6964 ms with first paint at 3.9 s, against 5288, 8600, 8016 and 7496 ms on the first build of that day and 8580, 13960, 15280 and 12324 ms before it.

## Alternatives and consequences

| Option                                            | Benefit                                                                                                           | Cost or reason not selected                                                                                                                |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Playwright plus `web-vitals` in the smoke harness | Reuses the harness's isolated stack, sign-in and evidence stamping; `web-vitals` is the reference implementation. | No Lighthouse score or audits; TBT is computed from long tasks here rather than by Lighthouse's simulation.                                |
| Lighthouse CI                                     | Standard reports, simulated throttling, resource budgets.                                                         | A second browser runner with its own sign-in and dependency tree, and a hand-kept URL list for its route budgets.                          |
| One 2500 ms LCP ceiling for every visit           | One criterion for every open.                                                                                     | No first visit on the phone profile meets it, because the shell's bytes arrive at about 3.9 s; the check could only fail.                  |
| Budgets without route coverage                    | Less to maintain.                                                                                                 | A new screen ships with no ceiling, which is the failure this record exists to prevent.                                                    |
| Measured INP through scripted interactions        | The field metric itself.                                                                                          | Needs an interaction per family that reflects what the route is for; left as a revisit condition rather than a ceiling no run can produce. |

Route-to-chunk mapping depends on the build tool's output format. A build-tool upgrade that changes it fails the bundle check loudly instead of passing it, and the reader of that format is the one place to update.

## Implementation and evidence

The budget file is [budgets.ts](../../../../tooling/e2e/src/perf/budgets.ts). `pnpm perf:check` runs `tooling/e2e/specs/perf/static.spec.ts`, which reads route coverage from the generated route tree and weights from the build's chunk graph (`tooling/e2e/src/perf/bundle.ts`). `pnpm perf` runs `tooling/e2e/specs/perf/web.spec.ts` through `vitals-tests.ts` and `vitals.ts`. The build side lives in [apps/web/vite.config.ts](../../../../apps/web/vite.config.ts): the `shell`, `renderer` and `shared` chunk groups, the `catalog-<language>` chunks with the inline script that preloads the active one, and the service worker's precache, which holds the Inter latin and latin-ext fonts so a warm open never waits on them. The measurements above are local runtime evidence on the isolated smoke stack. The desktop app and the native apps have no measurement. The `client-bundle-purity` validator is a neighbouring static check on what a client imports, and `pnpm smoke` shares the harness.

## Verification

Run `pnpm perf:check`: every route has one family, and an existing build stays inside its byte ceilings; adding a route file without a family fails naming the route, and a build without a `catalog-<language>` chunk fails. Run `pnpm perf web` and read the sidecars; a breach names the visit (warm or first), the measured median, each run, the ceiling and its criterion. A sample that redirects to sign-in is the failure that exposes a wrong session or a broken sample, and a warm run not served by the service worker is the failure that exposes a missing install.

## Revisit conditions

Revisit when the server answers clients over HTTP/2, which changes what a request costs and so the grouping threshold, when route families gain scripted interactions that let INP be measured, when the router or build tool changes its output format, or when the desktop shell gets its own surface.

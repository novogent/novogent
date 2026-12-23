# Novogent web interface

## Scope

Use when designing, implementing or reviewing a Novogent web page or route, web composition and providers, packages/ui primitives, design tokens, the frame and densities, the Bot face, Turkish and English strings, the design and motion references, or the PWA. Native screens are [mobile](mobile.md), the desktop shell is [desktop](desktop.md), procedure contracts are [api](api.md), a cross-screen journey brief is [ux](ux.md), and a dedicated accessibility review is [accessibility](accessibility.md).

Inputs are the requested interaction, its actor, the route, the observable states, and the required widths, themes and languages. Output is a connected web interaction with evidence through its real route, or a read-only assessment when asked. `apps/web` composes routes and providers; `packages/core`, `packages/i18n`, `packages/tokens` and `packages/ui` own the shared behavior ([ADR-014](../decisions/014-web-client-on-react-tanstack-router-and-pwa.md)). The same screen on iOS and Android is part of the same feature (AGENTS.md "Done means every platform").

## Procedure

1. Name the actor and the one job of the screen. Read the route under `apps/web/src/routes/` (pages that need a session sit under the `_auth` layout), the providers in `src/main.tsx` and `src/routes/__root.tsx`, and the [web architecture](web-ui/architecture.md). Fetch through the `orpc` query utilities or a `packages/core` hook; logic that native and desktop will need too goes to `packages/core` first.
2. Read the [design system](web-ui/design-system.md) before composing any screen; read [motion](web-ui/motion.md) when anything animates, enters, leaves or changes state; read the [design foundations](web-ui/design-foundations.md) for the utility that carries each token. Follow its drawn screens rather than inventing a layout (AGENTS.md "Every UI change is designed").
3. Compose from the tokens ([ADR-015](../decisions/015-own-design-system-with-a-hue-per-bot.md)): Tailwind utilities mapped from `--ng-*`, lime `highlight` only on the current place and counts (a Bot's colour only in its face), `compact:` for the wide density, and `packages/ui` primitives that draw from the tokens. No raw colour literals or palette classes (the `design-token-bypass` validator). Add a primitive to `packages/ui` only when more than one screen shares it, and run `pnpm ctx consumers <Component>` before changing one.
4. Use Novogent's own controls: every list, menu, panel, date and time a person opens comes from a shared component, never from a popup the browser draws, and never rounds or narrows what a person can pick. The [design system](web-ui/design-system.md) section 2.4 names the component for each job. The `native-picker` validator refuses `<select>`, `<option>`, `<datalist>` and date, time, month and week inputs in web markup.
5. Show a Bot with `BotFace`, its state from the `packages/core` reducer and the states in `BOT_STATES`; give it a label only when it is the only name on screen.
6. Put every user-facing string in its group file under `packages/i18n/src/locales/en/` and `tr/` (one file per top-level group, joined by each language's `index.ts`) and read it with `useTranslation()` ([ADR-016](../decisions/016-turkish-and-english-from-the-first-release.md)). Keep main-screen words human (AGENTS.md "Human words on main screens"); text sent to Bots stays English. The `hardcoded-user-text`, `translation-key-resolution` and `locale-parity` validators check this.
7. Build every state the screen can reach: loading, empty, error, partial, success, disabled and overflow, plus `offline` when the server cannot reach Hermes. Render Bot output as text, never as injected markup ([security](security.md)).
8. Verify once, when the screen is finished (AGENTS.md "Ship fast, verify once"): `pnpm --filter web check-types` (it also runs a production build) and, for a new or changed flow, one `pnpm smoke` spec that reaches the page through its real route, with keyboard and focus and the accessibility scan in light and dark. The spec runs in the request's one smoke run after all units are finished, never by a worker. A `pnpm smoke --evidence <spec>` run and `pnpm perf <surface>` happen only when the maintainer asks. Hand the native counterpart to [mobile](mobile.md).

## References

- Always for a screen: the [design system](web-ui/design-system.md), then the drawing it belongs to: [home, Bot chat and Bot pages](web-ui/design-screens-bots.md) (7.1 to 7.4) or [Company and Work pages, search](web-ui/design-screens-company.md) (7.5, 7.6). For a Bot's figure and states: [the Bot face](web-ui/design-bot-face.md) (section 6). For anything that moves: [motion](web-ui/motion.md). For token utilities: [design foundations](web-ui/design-foundations.md).
- To add or translate a language beyond Turkish and English: [translation](web-ui/translation.md).
- Read the [web architecture](web-ui/architecture.md) for routes, providers, transport, tokens, the Bot face, translations, the PWA and known limits.
- What each existing screen does and which files own it: [sign-in, the app frame and settings](web-ui/built-frame.md), [Bots and chats](web-ui/built-bots.md), [company work and tools](web-ui/built-company.md). Read the one that holds the screen you change, and update its entry in the same commit.
- Accessibility conformance is [ADR-050](../decisions/050-accessibility-conformance-target.md), owned by [accessibility](accessibility.md).
- When the page is one step of a journey across screens or time, take the flow brief from [ux](ux.md) first.
- Use [api](api.md) if the procedure contract changes and [hermes](hermes.md) if the data must come from a new Hermes method.

## Failure handling

- If the data a screen needs is not in the API, stop at the contract and hand it to [api](api.md); do not fetch from another source or fake it in the client.
- If a design value is missing from the tokens, add it to `packages/tokens` with its meaning in the design system; do not inline a literal.
- If a string exists in one language only, the change is incomplete; write both.
- If the running stack or a smoke spec is unavailable, record the missing UI evidence and the exact lifecycle action needed; static checks do not close UI acceptance.
- If `ctx` reports no record for a component, read the source and report the gap; an empty result is not proof of non-use.

## Completion

The interaction works through its real route with the persisted or queried result, in both themes and both languages at the required widths, with keyboard access and the accessibility scan passing. The states are reached or named as unreached. Consumer checks name their `pnpm ctx consumers` output, and the native and desktop counterparts are delivered or named as gaps.

## Decisions

- [ADR-014: Web client on React, TanStack Router, Vite and a PWA](../decisions/014-web-client-on-react-tanstack-router-and-pwa.md), Accepted.
- [ADR-015: Novogent's own design system on tokens with one hue per Bot](../decisions/015-own-design-system-with-a-hue-per-bot.md), Accepted.
- [ADR-016: Turkish and English from the first release](../decisions/016-turkish-and-english-from-the-first-release.md), Accepted.

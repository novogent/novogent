# ADR-050: WCAG 2.2 AA accessibility conformance

> Status: Accepted
> Date: 2026-11-28
> Basis: AGENTS.md "UI completion" and "Done means every platform", which require WCAG 2.2 AA accessible interactions on every platform.
> Evidence: Source review

## Context

Novogent is the interface people use to run a company with Bots: they read a Bot's replies, answer what a Bot is waiting for and make decisions from a phone, a browser or a desktop window. Some of those people rely on assistive technology, and the interface is written entirely by agents, so without a named standard each agent would choose its own bar and nothing would check it. AGENTS.md "UI completion" already requires WCAG 2.2 AA accessible interactions and "Done means every platform" requires dynamic type and reduced motion, but neither records what conformance covers or how it is proven.

Scope: `apps/web`, the shared web components in `packages/ui`, the native app in `apps/native` and the desktop shell in `apps/desktop`. Generated documents and email follow the same target where their format allows.

## Decision

Every Novogent user interface conforms to WCAG 2.2 level AA. [accessibility](../references/accessibility.md) owns the target; [web-ui](../references/web-ui.md) applies it to web pages and [mobile](../references/mobile.md) to native screens.

- Fix accessibility at the shared owner. A control, sheet, menu or field in `packages/ui` carries its role, name, state, keyboard behavior and focus management, so every page inherits it. Build new interactive components on the Radix primitives the package already uses rather than on bare `div` handlers.
- A page supplies what only it knows: accessible names for icon-only actions, headings in order, labels and descriptions through translation keys with both a Turkish and an English entry, text alternatives for images, and the live-region message for an asynchronous outcome.
- Colour never carries meaning alone. A Bot's state keeps eyes and words; status colours (`danger`, `success`, `warning`) travel with an icon or text.
- Motion honors `prefers-reduced-motion` and the native reduce-motion setting. Pointer-only gestures such as swipe-back or drag have a single-pointer or keyboard alternative (WCAG 2.5.7), and targets are at least 24 by 24 CSS pixels (2.5.8); the design system's 44 px touch target is the stricter product rule.
- Automated checking is required and is not sufficient. Every smoke spec capture runs axe with the WCAG 2.2 AA rule set at each captured width and fails the spec on a violation. Keyboard-only operation, visible and unobscured focus, screen-reader names for the changed interaction, zoom to 200 percent, 320 CSS pixel reflow and the app's text-size setting are checked by hand and reported as observed or unreached. VoiceOver and TalkBack checks need a device or simulator and are named as unreached without one.
- A violation in an existing page is a defect under AGENTS.md "Keep edits attributable to the request": the agent that meets it fixes it at the owner. Excluding owned markup from the scan is not a fix; an exclusion is only for third-party embed markup and names its provider.

The [rules](../references/accessibility/rules.md) and [Novogent surfaces](../references/accessibility/novogent-surfaces.md) hold the per-pattern checklist.

## Alternatives and consequences

| Option                        | Benefit                                                                                       | Cost or reason not selected                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| WCAG 2.2 AA everywhere        | One bar for web, native and desktop; 2.2 adds focus and target rules a bottom composer needs. | Pages without a smoke spec have an unmeasured backlog that surfaces as failing specs; manual checks add UI time.     |
| WCAG 2.1 AA                   | The level most procurement documents still cite.                                              | Omits focus-not-obscured, target size and dragging alternatives, the failures most likely under floating glass bars. |
| AA on the web only            | Smaller immediate scope.                                                                      | Native is a first-class client under "Done means every platform", and the criteria map directly to its APIs.         |
| AAA                           | Highest bar.                                                                                  | Several AAA criteria (contrast 7:1 for all text, sign language) are not achievable for all content.                  |
| Advisory scan without failure | No immediate red specs.                                                                       | A report nobody has to act on keeps the backlog growing; no human reads advisory output in this repository.          |

The selected target turns every unmeasured violation on a page that gains a smoke spec into a failing spec. That cost is intended: it makes the backlog visible at the page that owns it.

## Implementation and evidence

- The design system already specifies the accessibility baseline this decision enforces: 44 px targets, a 2 px `:focus-visible` ring, a sr-only `<h1>` per screen, `role="log"` for the thread, `aria-live="polite"` for the live work line and `role="alert"` for errors ([design system](../references/web-ui/design-system.md)). Source review of `apps/web/src/components/bot-face.tsx` and `packages/tokens/src/tokens.css` found the tokens and the face that these rules describe; whether every shared component in `packages/ui/src/components` meets its criteria is not audited by this record.
- The axe scan belongs to the smoke harness in `tooling/e2e` (the `@axe-core/playwright` dependency is declared in its manifest). This record does not inspect the harness implementation and does not claim a spec has run the scan against a page.
- Native screens have no automated scan; React Native accessibility props with VoiceOver and TalkBack checks are the route, and no such check has been run for this record.

## Verification

Run the page's smoke spec and record, per page, the violated rules the scan reports; each is a defect owned by the component or page named in its target. For a changed interaction, operate it with the keyboard alone, confirm focus order and that focus is never hidden behind a glass bar or the composer, and confirm the accessible name and state a screen reader announces. For native, run the same flow with VoiceOver or TalkBack. The failure case that exposes a broken contract is an icon-only action with no accessible name, a Bot state shown only by motion or colour, or an asynchronous result with no live-region message.

## Revisit conditions

Revisit when WCAG 3 reaches Recommendation status, when a market Novogent serves requires a different standard, or when the automated scan proves unreliable enough (false positives on owned markup that cannot be resolved at the owner) to need a different engine.

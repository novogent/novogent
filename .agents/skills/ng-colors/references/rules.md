# Color rules

The principles, detection patterns and reporting format for color systems and contrast. Each principle links the reference that holds its recipe.

## Tokens before any palette

Novogent's colour is fixed by AGENTS.md "Design comes from the tokens" and recorded in the colour section of the [design system](../../ng-web-ui/references/design-system.md): chroma-free neutrals (`bg`, `elevated`, `sunken`, `ink`, `ink-2`, `ink-3`, the `fill-*` and `line*` steps, `glass`, `scrim`), three status colours (`danger`, `success`, `warning`) an accent that is the ink (`accent`, `accent-soft`, `accent-ink`), the person's `bubble`, and the blue of keyboard focus and selection (`focus-ring`, `selection`). A Bot's hue colours only its face and its swatch, and the company's only its tile. The Novogent mark keeps its own colours and appears at the head of the rail, in the header and on sign-in. A component never introduces a palette of its own, and the `design-token-bypass` validator refuses raw colour literals and palette utility classes in client code outside the token owners. Building or renaming ramps is a change to `packages/tokens/src/tokens.css` and `packages/tokens/src/index.ts`, made there with a dark value for every role token.

## Match the project's color system

Reuse the project's tokens and notation. Novogent writes every colour in `oklch()`, so a hex or `hsl()` value is a finding. Web components reference the Tailwind utilities mapped in the token theme (`bg-bg`, `bg-elevated`, `text-ink`, `text-ink-2`, `text-ink-3`, `bg-fill-1`, `border-line`, `bg-accent`, `bg-accent-soft`, `text-accent-ink`, `bg-bubble`, `ring-focus-ring`, `text-danger`), and native reads the same token values through Uniwind; there is no numbered ramp to reach for.

For a new system, `oklch()` is the best default, because its numbers behave the way the ramp rules below describe. Everywhere else, a color library produces the same ramp in the project's own notation ([color-formats.md](color-formats.md)).

## A system is ramps, not colors

One neutral ramp, one accent ramp and only the status ramps the product actually renders. A `warning` ramp nothing imports is maintenance for zero pixels. A second accent hue earns its place only when two things must be distinguishable at a glance. Novogent's accent is the ink rather than a stored ramp, its focus blue is one step per theme, and its three status colours are single steps per theme. These counts are the app's own: the data palette (`--ng-data-1` to `--ng-data-8`, eight hues per theme) colours the content a Bot sends, such as a chart's slices or a widget's figures, which takes as many hues as its data has and is never held to the one accent.

## Every step has a job

A ramp is not a gradient to pick from by eye. Each step exists because a role needs it: page background, component hover, border, solid fill, body text. Do not generate a step no role consumes. Both the Tailwind `50`–`950` and Radix `1`–`12` conventions map to those roles ([palette-structure.md](palette-structure.md)).

## Name primitives by hue, semantics by role

Primitives name a value (`--blue-600`) and are never applied in a component. Semantic tokens name a job (`--color-text-secondary`), point at a primitive and are the only tier components reference. That seam is what lets a theme repoint colors without touching components ([token-naming.md](token-naming.md)).

## Use a token only in its role

Never borrow a token because its value is right today. A separator used as a text color works until borders get lighter, and then the text goes with them. If a role has no token, add the token.

## Hold the hue across the ramp

A ramp holds one hue end to end, peaks in vividness mid-ramp and steps more finely at the light end. Build it with a color library, never by eye ([palette-generation.md](palette-generation.md)).

## One color, one meaning

Use a color for one purpose across the whole interface, treating anything within `15°` of OKLCH hue as the same color ([color-usage.md](color-usage.md)). Never let color be the only carrier of meaning. Pair it with an icon or a label, a requirement `ng-accessibility` owns. Novogent's status colours carry fixed meanings: `danger` for a failure or a destructive action, `warning` for something waiting on the person, `success` for a live or completed outcome. A Bot's colour carries identity only, and only in its face. The twelve Bot hues include values within `15°` of the status hues (15 and 40 beside danger, 65 beside warning, 140 and 165 beside success), so a face's colour never signals status: status keeps its own token and an icon or word.

## Fill exactly one action per view

When filled color encodes primary emphasis, one primary action gets it and peers stay neutral. Put the color on the background, not the label. A filled button reads as primary across the room; accent-colored text on a neutral button reads as a link. In Novogent the filled action is the shared `Button` default, which fills with the accent, the ink; the send button and the composer's one round action follow it.

Keep an established hierarchy that already signals emphasis another way. Several colored backgrounds are fine when they encode distinct states or categories rather than competing as peers.

## Measure the rendered pair, then report

Measure a foreground against the background it actually renders on, not the page background. When a pair fails, report the pair, its measured value and the threshold it misses, then leave the colors alone. They are a design decision. Change them only when asked, and remeasure after ([contrast.md](contrast.md)).

## Pick a gradient's interpolation space

The space is a look, not a correctness setting. Default to `in oklab`, and reach for `in oklch` when a two-hue gradient goes gray in the middle ([color-usage.md](color-usage.md)).

## Before you finish

| Pattern                                                                                                    | Fix                                                                                                  |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| A hex, `rgb(` or `oklch(` literal in a component file where a token exists                                 | Reuse or add the role token, in the project's notation                                               |
| One `oklch(` value in a codebase otherwise written in hex                                                  | Write it in the established notation unless a migration is in scope                                  |
| `var(--blue-600)` or `bg-blue-600` in a component file                                                     | Point a semantic token at the primitive and use that                                                 |
| A semantic name containing a hue or a component, as in `--color-blue-button` or `--color-sidebar-gray`     | Rename it for its role: `--color-accent-solid`, `--color-bg-surface`                                 |
| `--color-primary` and `--color-text-primary` both defined                                                  | Rename the brand token `accent`                                                                      |
| A `border` or `separator` token inside `color:`, or a `text` token inside `background:`                    | Add a token for the missing role                                                                     |
| `hsl(` ramp values that differ only in lightness                                                           | Rebuild with a constant perceived hue, in the project's notation                                     |
| `50`–`200` stepping as far apart in OKLCH `L` as mid-ramp steps do                                         | Tighten the light end to about `0.04`–`0.05` per step                                                |
| One chroma or saturation number copied across every hue's ramp                                             | Use the same proportion of each hue's own maximum                                                    |
| A status hue within `15°` of the accent hue                                                                | Move it at least `15°` away, or give the destructive action a distinct treatment                     |
| Dark tokens equal to the light ramp in reverse step order                                                  | Lower the accent's chroma, widen the dark end and remeasure every pair                               |
| Dark values that differ between the `prefers-color-scheme` block and the explicit dark block in the tokens | Keep the two declarations identical; a theme switch must never change a value                        |
| A contrast fix that changes hue and leaves lightness                                                       | Change lightness, the channel contrast responds to                                                   |
| `prefers-contrast: more` overriding a color for both appearances in one block                              | Give each appearance its own increased-contrast value                                                |
| Text on a color with alpha, such as `/50`, `rgba(` or `color-mix(` with `transparent`                      | Measure the rendered result, or use a solid token                                                    |
| `text-white` on a Tailwind `500` fill                                                                      | Measure it; white on most `500` hues fails 4.5:1. In Novogent text on an accent fill is `accent-ink` |
| `oklch()` chroma beyond sRGB with no sRGB value declared before it                                         | Declare the sRGB value first, then the vivid one inside `@media (color-gamut: p3)`                   |

## Reporting

Severity uses the [ng-review scale](../../ng-review/references/review-dimensions.md#severity) without `Critical`, an interface finding reaches only when it also crosses a security, secret or data-loss boundary.

**Severity.** `High` makes content unreadable or assigns a misleading semantic color. `Medium` is a noticeable theme, token or gamut failure. `Low` is isolated polish.

Three symptoms are `High` on sight whatever the surface, matching `ng-interface-review`'s escalation triggers. They are body or control text whose rendered pair fails its required ratio, state or meaning carried by color alone and a semantic color used against its meaning.

**Verification.** Without a browser: token values, the gamut of every declared color, both theme blocks present and contrast computed from the declared token pair. With one: the background actually rendered behind the text, including opacity and any image beneath it, measured in both light and dark. Report every check you could not run as `Not verified`.

On Novogent, rendered evidence comes from the page's `pnpm smoke` spec, which starts its own isolated stack on the development Hermes, checks each state at 390 pixels in Turkish and runs the axe scan in light and dark; for a visual judgment, `pnpm smoke --evidence <spec>` adds stamped screenshots at 1280, 768 and 390 pixels in light and dark and in Turkish and English. Then walk the page by hand. Never start the maintainer's dev servers for evidence; a state or platform the spec cannot reach is a named gap with its `pnpm smoke <spec>` rerun command.

**Format.** Group findings under the principle each violates, ordered by severity, one row per root cause listing every location it appears in:

| Severity | Location | Before | After | Why |
| -------- | -------- | ------ | ----- | --- |

`Location` is `path/to/file:line`. `Why` names the principle and the user impact.

End with `Block` when any `High` remains, `Approve` otherwise, leaving the rest in the table as work to do. Never `Approve` coverage you did not inspect. With nothing to report, state "No actionable color findings" and report verification.

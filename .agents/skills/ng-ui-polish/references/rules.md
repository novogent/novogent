# UI polish rules

The principles, detection patterns and reporting format for surfaces, icons and motion. Each principle links the reference that holds its recipe.

## Exact values, optional polish

The values below are exact, not ranges to approximate. `cubic-bezier(0.2, 0.9, 0.25, 1)` is not `cubic-bezier(0.4, 0, 0.2, 1)`, and `0.97` is not `0.95`. The optical nudges and the concentric padding cutoff are the exceptions. They are starting points, judged by eye.

Keep the project's component library, tokens and density, and match its motion language wherever no rule here gives a value. A deliberate and consistent project convention, such as a style with no shadows, is a preference and not a finding. The same detail done two ways within the project is a finding. Novogent's conventions are in the surfaces, radius and shadow sections of the [design system](../../ng-web-ui/references/design-system.md) and in the [motion reference](../../ng-web-ui/references/motion.md), which wins over any value or recipe here: where they name a curve, duration or scale, use theirs. Novogent's own refusals (colour outside the tokens, animation of anything but `transform` and `opacity`, a card inside a card, motion on keyboard shortcuts, scrolling and text already on screen) stay refused whatever a recipe here suggests. Where a value equals a token, use the token: `160ms` is `dur-fast`, `90ms` is `dur-press`.

Text wrapping, font rendering, tabular numbers and text spacing belong to `ng-typography`. Hit areas, keyboard support, ARIA and the reduced-motion requirement belong to `ng-accessibility`. Grouping, section spacing, breakpoints and spatial RTL belong to `ng-layout`, except directional icon mirroring. Color tokens and contrast measurement belong to `ng-colors`.

## Outer radius equals inner radius plus padding

Where nested surfaces share a visible, even inset, the outer radius is the inner radius plus the padding plus any border width. Past `24px` of padding, or where the padding is deliberately asymmetric, treat the layers as separate surfaces and keep each one's radius token. Recipes are in [surfaces.md](surfaces.md). Novogent's radii are `sm` 6, `md` 10, `lg` 14, `xl` 20, `2xl` 24, `3xl` 28, `full` and `face`; the user bubble is `xl` with an `sm` corner at the bottom right, the composer `2xl`, a sheet `3xl`, and the Bot face the `face` squircle at 32 percent of its size. Pick the token the arithmetic lands nearest; the `design-scale-bypass` validator refuses an arbitrary radius.

## Align optically where geometry looks off

Where geometric centering looks off, nudge by eye. Give a button `2px` less padding on its icon side, shift a play triangle toward its point and fix asymmetric glyphs in the SVG itself. Recipes are in [surfaces.md](surfaces.md#optical-alignment).

## Shadows for elevation, borders for structure

Where a border exists only to create depth, replace it with layered transparent `box-shadow` values. Keep borders on dividers, separators, table cells and selected states. Keep them on form inputs too, whose boundary needs 3:1 non-text contrast under `ng-accessibility`. Focus rings belong to `ng-accessibility` as well. Novogent prefers hairlines and fills to shadows: hairlines are 0.5 px inset shadows in `line-strong` (`.hairline-t`, `.hairline-b`), grouped lists sit on `fill-1`, and only the `float` shadow (bars, composer) and the `sheet` shadow (sheets) exist, both tinted from `--shadow-color` and used sparingly. Apply the recipes below only when changing those shadow tokens in `packages/tokens`, never inside a component.

Forced-colors mode removes every `box-shadow`. Keep `border: 1px solid transparent` under a shadow ring so that mode still draws an edge. Recipes are in [surfaces.md](surfaces.md#shadow-recipes).

## Outline images in pure black or white

Give content images a `1px` outline inset by `1px`. Use `oklch(0 0 0 / 0.1)` in light mode and `oklch(1 0 0 / 0.1)` in dark. Never use a palette near-black, a tinted neutral or the accent color, because the tint shows as a colored fringe on the image edge. Skip transparent artwork such as logos and illustrations. The recipe is in [surfaces.md](surfaces.md#image-outlines). In Novogent the outline belongs in the shared image and attachment components in `packages/ui/src/components`, never in one screen's markup, and its colour is a token in `packages/tokens` rather than a literal in a `.tsx` file (the `design-token-bypass` validator refuses literals).

## Transitions, not keyframes, for interactive state

Drive interactive state changes with CSS transitions, or a spring where the platform provides one, which retarget when the user reverses mid-flight. Keyframes run a fixed timeline and cannot reverse, so reserve them for sequences that run once. See [animations.md](animations.md).

## Press scales to 0.97

A pressed control scales to `0.97` over `dur-press` (`90ms`) with the `ease-out` token and is released on a soft spring or the same curve; a disabled one never scales. Give the control an opt-out where the motion would distract, through the component's existing variant API or a `static` prop. See [recipes](animations.md#scale-on-press). In Novogent that is the `.pressable` utility and the shared `Button` in `packages/ui`, changed once for every screen; native presses use the same value through Uniwind or Reanimated, with a haptic only where the platform convention has one.

## High-frequency interactions respond instantly

Keystrokes, row hovers and tab switches get instant feedback, or a transition of `dur-fast` (`160ms`) or less on `opacity` or `background-color`. Typing, sending and scrolling are instant and quiet. Reserve expressive motion for infrequent moments such as a view's first load, a success state or an empty state.

Every animated state change also leaves a static cue in the form of a color, icon or label. Motion is never the only feedback channel.

## Gate motion behind the reduced-motion preference

`ng-accessibility` owns the requirement, and no recipe here ships without it. Run movement, scale and blur only under `prefers-reduced-motion: no-preference`. Under reduced motion, replace them with an opacity cross-fade of 150 ms or less rather than removing the element instantly; the global rule in `packages/tokens` does this for `rise`, `pop` and `fade`, stops shimmer on plain `ink-2` and hides skeleton sweeps, and a Bot face still shows state changes through eyes and ring. Native reads the platform's reduce-motion setting. Recipes for CSS, Tailwind and Motion are in [animations.md](animations.md#reduced-motion-fallback).

## Stagger infrequent entrances by 100ms

Where sequence communicates hierarchy in a staged entrance, split the content into semantic chunks such as title, description and actions. Stagger them `100ms` apart, each entering with opacity, `4px` of blur and `8px` of `translateY` (the `rise` offset) over `300ms` to `dur-enter` (`400ms`) with `ease-out`. Never stagger routine interactions. See [enter-exit.md](enter-exit.md).

## Exits are shorter and smaller than enters

Exit with opacity, `4px` of blur and a fixed `-12px` `translateY` over about 80 percent of the entrance (`dur-fast`, `160ms`, for a small element) with `ease-out`, never the full container height. Slide fully out only where the destination carries meaning, such as a drawer closing. Remove the element instantly where motion adds no information. See [enter-exit.md](enter-exit.md#exit-animations).

## Skip state animations on first render

Where a presence library wraps a state swap, suppress the entrance on mount (`initial={false}` in Motion), so the default state does not animate in. In CSS, apply the entrance class only after mount. Never suppress an intentional entrance such as a Bot's first appearance. See [animations.md](animations.md#skip-animation-on-page-load).

## Cross-fade contextual icons with exact values

Where an icon swaps on an infrequent state change, such as play to pause or copy to copied, cross-fade it. Scale runs `0.25` to `1`, opacity `0` to `1` and blur `4px` to `0px`. Keep both icons in the DOM and cross-fade over `dur-base` (`280ms`) with the `ease-out` token. The web app has no motion library installed and a recipe never adds one (AGENTS.md "Prefer existing dependencies"); if one is adopted, the spring is `{ type: "spring", duration: 0.3, bounce: 0 }`. On native, Reanimated's layout or opacity transitions carry the same swap.

A tab's icon swap and the actions a row reveals on hover fall under **High-frequency interactions respond instantly**. Both recipes are in [icon-transitions.md](icon-transitions.md).

## Suppress transitions on theme switch

Disable every transition for the theme swap, force a style flush and restore transitions after the next frame. Otherwise every color transition fires at once and the switch smears. See the [recipe](animations.md#suppress-transitions-on-theme-switch).

## Transition only what changes

Name the exact properties, as in `transition-property: scale, opacity`, and never `all`. See [performance.md](performance.md).

## Name the animated property in will-change

Add `will-change` only after you see first-frame stutter, and name the property you animate: `scale` for `scale`, `transform` for `transform`. Limit it to transform properties, `opacity` and `filter`, and never use `all`. See [performance.md](performance.md#use-will-change-sparingly).

## Hover effects only on hover-capable pointers

Put hover-only styling behind `@media (hover: hover)`. On touch, `:hover` latches after a tap and reads as a stuck selected state. Tailwind 4's `hover:` variant already compiles under that query, and Tailwind 3's does not. Where a control draws its own pressed state, set `-webkit-tap-highlight-color: transparent` so the default gray flash does not double it.

## Contain scroll inside overlays

Give scrollable dialogs, drawers, menus and side panels `overscroll-behavior: contain`, so scrolling past their end never scrolls the page behind.

## Match icon stroke to text weight

An icon's rendered stroke tracks the weight of the text beside it, from `1.5px` at 400 to `2.5px` at 700. Use one icon library per surface. The table, sizing and grid rules are in [icons.md](icons.md). Novogent's web icons come from `lucide-react`; native uses one icon set through its own owner, and a screen never mixes libraries. Size a glyph to the control that holds it (the hit area, not the glyph, carries the 44 px target).

## One SVG, recolored per state

Icons use `currentColor` and take hover, selected and disabled states from CSS color and opacity, never from separate assets. Outline is the default variant, and fill marks the active state. Where a layout mirrors (Novogent ships left-to-right languages today), mirror only icons whose meaning follows reading direction. See [icons.md](icons.md#icons-in-rtl). An icon takes `ink`, `ink-2` or `ink-3`, the current Bot's accent where the control belongs to the Bot (the send button, back chevron), or a status colour with a word beside it, always through a token (AGENTS.md "Design comes from the tokens").

## Before you finish

| Detection                                                                                                                       | Fix                                                              |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Padded parent and child with the same `rounded-*` or `border-radius`                                                            | Add the padding to the outer radius                              |
| `box-shadow: 0 0 0 1px` ring with no `border` beside it                                                                         | `border: 1px solid transparent`                                  |
| `outline-slate-*`, `outline-zinc-*` or a hex outline color on `img`                                                             | `outline-black/10` and `dark:outline-white/10`                   |
| `transition-all` or `transition: all`                                                                                           | Name the changing properties                                     |
| `animation:` set on `:hover`, `.open` or another toggled class                                                                  | A transition on the same properties                              |
| `active:scale-95`, `scale-90` or `whileTap` below `0.97`                                                                        | `0.97` (`.pressable`)                                            |
| `:active` scale with no `:disabled` exclusion                                                                                   | `enabled:active:` or `:not(:disabled):active`                    |
| `bounce:` above `0` outside a playful moment (a Bot face, a new Bot, a success), or above `0.25` anywhere                       | `bounce: 0`, or 0.15 to 0.25 for a named playful moment          |
| `opacity: 0` in a base rule that only an `animation` reveals                                                                    | Hidden state in the `from` keyframe, `animation-fill-mode: both` |
| `translate`, `scale`, `filter` or `motion.*` animation with no `prefers-reduced-motion`, `motion-safe:` or `MotionConfig` guard | Gate it and cross-fade opacity under reduced motion              |
| Color transitions plus a theme toggle with no `disableTransitionOnChange` or override                                           | The theme-switch suppression recipe                              |
| `will-change: all`, or `will-change` on an element that never animates                                                          | Name the animated property or delete it                          |
| `fill="#..."` or `stroke="#..."` inside an icon SVG                                                                             | `currentColor`                                                   |
| Plain-CSS `:hover` or Tailwind 3 `hover:` outside `@media (hover: hover)`                                                       | Wrap it in the query                                             |
| `overflow: auto` or `overflow-y-auto` on a dialog, drawer or menu with no `overscroll-behavior`                                 | `overscroll-behavior: contain`                                   |

## Reporting

Severity uses the [ng-review scale](../../ng-review/references/review-dimensions.md#severity) without `Critical`, an interface finding reaches only when it also crosses a security, secret or data-loss boundary.

**Severity.** `High` breaks an interaction, as a keyframe toggle that cannot reverse or a hover state stuck on touch does. Two of `ng-interface-review`'s escalation triggers land here and are `High` on sight. One is motion that ignores `prefers-reduced-motion`, and the other is a state change carried by motion alone. `Medium` is a visible inconsistency in surfaces, icons or motion. `Low` is isolated polish.

**Verification.** Without a browser, read every state the component defines from the code, such as hover, pressed, selected, loading and empty, with its durations and easings. With one, walk each state and replay motion at 10% speed in the browser's Animations panel. Report every check you could not run as `Not verified`.

On Novogent, rendered evidence comes from the page's `pnpm smoke` spec, which starts its own isolated stack on the development Hermes, checks each state at 390 pixels in Turkish and runs the axe scan in light and dark; for a visual judgment, `pnpm smoke --evidence <spec>` adds stamped screenshots at 1280, 768 and 390 pixels in light and dark and in Turkish and English. Then walk the page by hand. Never start the maintainer's dev servers for evidence; a state or platform the spec cannot reach is a named gap with its `pnpm smoke <spec>` rerun command.

**Format.** Group findings under the principle each violates, ordered by severity, one row per root cause listing every location it appears in:

| Severity | Location | Before | After | Why |
| -------- | -------- | ------ | ----- | --- |

`Location` is `path/to/file:line`. `Why` names the principle and the user impact.

End with `Block` when any `High` remains, `Approve` otherwise, leaving the rest in the table as work to do. Never `Approve` coverage you did not inspect. With nothing to report, state "No actionable UI-polish findings" and report verification.

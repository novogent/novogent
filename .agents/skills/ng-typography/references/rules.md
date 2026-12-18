# Typography rules

The principles, detection patterns and reporting format for how text renders. Each principle links the reference that holds its recipe.

## Measured, not preferred

Some values here are exact. Unitless line-height, weight `400` or heavier below `18px`, a 60–75 character measure, `16px` inputs on iOS and `tabular-nums` on changing values are findings when missed.

Letter-spacing, pairing and scale ratios are heuristics. Report them only where they break the project's own scale. Never propose a new typeface, paid or free, unless the task asks for a type change.

## Fewer fonts, sizes and weights

Rarely use more than three fonts; marketing pages can carry more than apps. Weight and size carry hierarchy, so each extra one dilutes it. Pair for contrast. A serif headline over a sans body reads as deliberate, two near-identical sans-serifs read as a mistake. Novogent sets one family, Inter Variable, for display and body (fallback `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`), with a system monospace stack (`ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace`) for code and identifiers. Body text is antialiased with `cv11` and `ss01` and a tracking of -0.011em.

Below `18px`, use weight `400` or heavier. Weights `100`–`300` belong at `28px` and up, checked against the background even there. Categories, `Display` and `Text` cuts, formats and fallback stacks are in [choosing-fonts.md](choosing-fonts.md).

## Load the faces the design uses

Browsers synthesize a weight or style the family doesn't ship, distorting the face. Load every face the design uses. Disable synthesis only after verifying the fallback stack, and only the unwanted mode. The [synthesis longhands](variable-fonts-and-opentype.md#disable-synthesis-narrowly) show how.

## Properties over raw tags

When a CSS property exists, use it. `font-weight: 650`, not `font-variation-settings: "wght" 650`. `font-variant-numeric: tabular-nums`, not `font-feature-settings: "tnum" 1`. Properties keep working when a non-variable fallback renders.

Leave `font-optical-sizing` at its default `auto`. Hard-code `"opsz"` only when the design deliberately decouples optical size from font size. Reserve raw tags for custom axes like `"GRAD" 80` and features with no property, like `"ss01" 1`. Axes, features and variable versus static files are in [variable-fonts-and-opentype.md](variable-fonts-and-opentype.md).

## Use a type scale with semantic names

Define a small set of sizes and deviate from it as little as possible. Pair each size with its line-height and weight, so a role is one decision instead of three. Novogent's scale is six named roles in `packages/tokens`: `caption` 12/16, `footnote` 13/18, `subhead` 15/22, `body` 16/24, `title` 20/26 and `large` 28/34, used as `text-caption` through `text-large`. The typography section of the [design system](../../ng-web-ui/references/design-system.md) pairs each role with its use. A text-size setting scales the root font size (0.9, 1, 1.1, 1.2, 1.3), so every size is in `rem` and every layout survives the largest step.

Novogent already names sizes by use (`caption`, `footnote`, `subhead`, `body`, `title`, `large`), so the rules survive other people. A [role-based starting scale](spacing-and-sizing.md#type-scale) is in the reference.

## Heading sizes descend with level

Map heading levels to descending steps of the scale, so a subordinate heading never overpowers its parent. Deep levels may share a size where the scale runs out of steps, as long as weight or letter-spacing keeps them distinct. A heading is never smaller than body text unless it is a deliberate overline. See the [level mapping](spacing-and-sizing.md#heading-hierarchy).

## Line-height by role

Display text `1.1`, headings `1.2`–`1.3`, body copy `1.5`–`1.6`. Use unitless values so line-height scales with the font size; a fixed `24px` does not.

Tight line-height is for short text. Anything that wraps to three or more lines needs at least `1.4`, even in a height-constrained row. See the [card description example](spacing-and-sizing.md#line-height-for-wrapping-text).

## Letter-spacing by size

Headings at `24px` and up take `-0.01em` to `-0.02em`. Uppercase labels at `14px` or smaller take `0.05em`. Body copy stays at `0`. Use `em` so tracking scales with the size. In Novogent each type role carries its tracking (`-0.02em` for `title`, `-0.025em` for `large`, `-0.011em` for `body`, smaller steps for `subhead` and `footnote`), so a screen sets none; the `design-scale-bypass` validator refuses arbitrary tracking, and a code read letter by letter takes `tracking-code`. Headings are semibold and buttons medium; never go to `-0.05em` or below, `tracking-tighter` included.

Kerning is built into the font and on by default. `font-kerning: none` is never a fix.

## Cap the measure

Cap long-form text at 60–75 characters per line. Any unit works, as long as a cap exists and the line length lands in range. See [unit choices and the pixel equivalents](wrapping-and-punctuation.md#measure-line-length). In Novogent the chat's reading column is `max-width: 46rem`, which holds well over 75 characters of 16 px text on a wide screen. Assistant prose is 16 px at line-height 1.6; count the characters on a full line at 1280 px, and report a long-form block (a report, a document, a Bot page description) whose measure exceeds about 80, fixing it on the prose container rather than narrowing the whole column.

## Wrap deliberately

- `text-wrap: balance` evens out headings and short descriptions. Never on paragraphs, and Chromium ignores it past six lines.
- `text-wrap: pretty` keeps a lone word off the last line. Safe on any paragraph, long-form included.
- `overflow-wrap: break-word` where a long word, link or ID could escape the container.
- `white-space: nowrap` on labels and badges where a line break looks broken.

Keep interface text at `text-align: start`. `justify` belongs only in specific editorial layouts, and Novogent refuses justified text without `hyphens: auto` and the right `lang`.

## Tabular numbers on changing values

Apply `font-variant-numeric: tabular-nums` to timers, counters, amounts and numeric table columns, so every digit keeps one width and nothing shifts. Leave figures in prose proportional. Times in the roster and the thread (`footnote`, `ink-3`) are tabular, and so should any budget or token count. Identifiers and command previews take `font-mono tabular-nums`, and a figure in a narrow card scales within its container instead of truncating.

## Truncate with a way back

For one line, `overflow: hidden`, `text-overflow: ellipsis` and `white-space: nowrap`, which Tailwind's `truncate` sets together. For several, `display: -webkit-box`, `-webkit-box-orient: vertical`, `-webkit-line-clamp: 3` and `overflow: hidden`, which Tailwind's `line-clamp-3` emits.

A truncated value needs a way back to the full text, which `ng-layout` owns.

## Natural case, typographic punctuation

Store text in natural case and set case with `text-transform`, so a redesign never means rewriting copy.

Rendered text uses typographic characters where the [substitution table](wrapping-and-punctuation.md#smart-punctuation) allows: typographic quotes and apostrophes, the ellipsis character, non-breaking spaces and en dashes in numeric ranges. Novogent copy uses no em dash (AGENTS.md "Load unslop at session start"). Code keeps straight quotes.

## Underlines from the font

Set `text-underline-position: from-font` and `text-decoration-thickness: from-font`, or tune `text-underline-offset` and thickness by hand. A dotted `text-decoration-style` hints that a word carries extra information, such as an abbreviation or a defined term. See the [underline recipes](details-and-accessibility.md#underlines).

Color is the only part of a real underline that animates reliably. Any other underline animation needs a separate element, and its motion is `ng-ui-polish`'s.

## Inputs at 16px on mobile

iOS Safari zooms the whole page when an input's text is smaller than `16px`. Two fixes hold `16px` and look different, so ask which one the design wants. In Novogent the `body` role is 16 px and inputs take it, so the first fix is the default; a new input smaller than 16 px on a coarse pointer lands in the shared field component in `packages/ui/src/components/field.tsx` (`Input`, `Textarea`, `fieldClass`), never in a page:

- Size the input up on mobile (`text-base sm:text-sm`). Changes how it looks on small screens.
- Keep `font-size: 16px` and render the intended size with `transform: scale()`. Identical at every viewport, more code to maintain.

Both recipes, plus placeholder and caret styling, are in [details-and-accessibility.md](details-and-accessibility.md#forms-and-editable-text).

## Size floors

Start long-form body text at `16px`, the browser default. Move off it only for a reason you can name, such as a typeface that runs small, a narrow measure or a dense professional tool. Novogent keeps 16 px for messages and inputs, and uses `subhead` (15 px) for row subtitles and buttons.

UI text can go smaller. Novogent's smallest role is `caption` at 12 px for times, chips and footers; never go below it. Set `font-size` in [`rem`](spacing-and-sizing.md#units) so the reader's browser font size still applies. The smoke quality scan refuses body text under `12px` and functional text under `11px`, and the `design-scale-bypass` validator refuses a size outside the token scale.

## Font smoothing on the root

Apply `-webkit-font-smoothing: antialiased` and `-moz-osx-font-smoothing: grayscale` once on the root, never per component. Tailwind's `antialiased` sets both.

## Language and bidi behavior

Set `lang` so browsers and assistive technology pick the right quotes, hyphenation and pronunciation. Set `dir` on the document and wherever direction changes. Wrap a mixed-direction value in `<bdi>` and never reorder digits by hand. Novogent takes `lang` from the interface language (`tr` or `en`); a Bot answers in the person's language, so a message in the other language gets its own `lang`. Turkish needs the locale: `toLocaleUpperCase("tr")` and `text-transform: uppercase` map `i` to `İ` and `ı` to `I` only under `lang="tr"`, so an uppercase label without it is wrong. How long paragraphs and numbers behave is in [wrapping-and-punctuation.md](wrapping-and-punctuation.md#internationalization).

## Trim text boxes in tight containers

In buttons and badges, the space a font reserves above and below its letters makes text sit low. `text-box: trim-both cap alphabetic` trims it as a progressive enhancement. See the [edges, keywords and support](spacing-and-sizing.md#text-trimming-with-text-box).

## Decorative text in CSS, not images

Build drop caps, gradient text, outlines and text shadows in CSS so the text stays selectable and searchable. Novogent refuses gradient text outside the live-activity shimmer (a sweep of `ink-3`, `ink`, `ink-3`). The [properties and their support](details-and-accessibility.md#decorative-text) are in the reference.

## Keep useful text selectable

Keep text selectable by default. `::selection` can carry brand into the reading experience, as long as the selected combination stays legible. [Styling other ranges](details-and-accessibility.md#selection) such as search matches is in the reference.

`user-select: none` belongs on a draggable or gesture-driven surface where accidental selection interferes. Never across the interface and never because a button label can be highlighted.

## Before you finish

| Pattern                                                                                 | Fix                                                                         |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `font-weight` value with no matching weight in the loaded `@font-face` files            | Load that face or use a weight the family ships                             |
| `font-synthesis: none` on body or interface text                                        | Remove it; set only the unwanted longhand after checking the fallback stack |
| `font-variation-settings: "wght"` or `"opsz"`                                           | `font-weight`; drop `"opsz"` so `font-optical-sizing: auto` applies         |
| `font-feature-settings: "tnum"` or `"zero"`                                             | `font-variant-numeric: tabular-nums` or `slashed-zero`                      |
| `line-height` in `px` or `rem`                                                          | A unitless value                                                            |
| `leading-none` or `leading-tight` on a description, card body or anything that can wrap | `1.4` or more                                                               |
| `letter-spacing` in `px`                                                                | The same value in `em`                                                      |
| Body `font-size` in `px`                                                                | `rem`                                                                       |
| Weight `100`–`300` or `font-thin`, `font-light` on text under `18px`                    | `400` or heavier                                                            |
| `text-wrap: balance` on a paragraph                                                     | `text-wrap: pretty`                                                         |
| `text-align: justify` in application UI                                                 | `text-align: start`                                                         |
| `-webkit-line-clamp` without `display: -webkit-box`                                     | Add `display: -webkit-box` and `-webkit-box-orient: vertical`               |
| A timer, counter, time or numeric column without `tabular-nums`                         | `font-variant-numeric: tabular-nums`                                        |
| `...`, `--` or a hyphenated numeric range in rendered strings                           | `…`, a period or comma for the aside, an en dash for the range              |
| `text-decoration-skip-ink: none`                                                        | Remove it; set `text-underline-offset` or `from-font` instead               |
| `<input>` with `text-sm` or `14px` and no mobile override                               | One of the **Inputs at 16px on mobile** fixes                               |
| `-webkit-font-smoothing` or `antialiased` inside a component                            | Move it to the root                                                         |
| Mixed-direction value such as a name, number or URL without `<bdi>` or `dir`            | Wrap it in `<bdi>`                                                          |
| `user-select: none` or `select-none` on a layout root or text container                 | Remove it; keep it only on a drag or gesture surface                        |

## Reporting

Severity uses the [ng-review scale](../../ng-review/references/review-dimensions.md#severity) without `Critical`, an interface finding reaches only when it also crosses a security, secret or data-loss boundary.

**Severity.** `High` makes text unreadable, truncates content with no way back to it or clips text at 320px width or 200% zoom. The last two are `ng-interface-review` escalation triggers, so they stay `High` however minor the surface. `Medium` breaks the type system or the visual heading hierarchy. `Low` is isolated polish.

**Verification.** Without a browser, check declared size and weight per heading level, descending within each semantic section. Check declared line-height, units and measure. Check truncation rules against realistic string lengths. With one, compare computed values, then resize the viewport with real content to catch wrapping, lone last-line words and truncation. Report every check you could not run as `Not verified`.

On Novogent, rendered evidence comes from the page's `pnpm smoke` spec, which starts its own isolated stack on the development Hermes, checks each state at 390 pixels in Turkish and runs the axe scan in light and dark; for a visual judgment, `pnpm smoke --evidence <spec>` adds stamped screenshots at 1280, 768 and 390 pixels in light and dark and in Turkish and English. Then walk the page by hand. Never start the maintainer's dev servers for evidence; a state or platform the spec cannot reach is a named gap with its `pnpm smoke <spec>` rerun command.

**Format.** Group findings under the principle each violates, ordered by severity, one row per root cause listing every location it appears in:

| Severity | Location | Before | After | Why |
| -------- | -------- | ------ | ----- | --- |

`Location` is `path/to/file:line`. `Why` names the principle and the user impact.

End with `Block` when any `High` remains, `Approve` otherwise, leaving the rest in the table as work to do. Never `Approve` coverage you did not inspect. With nothing to report, state "No actionable typography findings" and report verification.

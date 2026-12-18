---
name: ng-typography
description: "Use when setting or reviewing how text renders in a Novogent interface: type roles and sizes, line-height, letter-spacing, measure, wrapping, truncation, tabular figures, font loading and features, input text size, dynamic type, punctuation, Turkish and mixed-direction text. Holds exact values where they exist and reports heuristics only where they break the shared scale. The words belong to ng-ux, heading structure to ng-accessibility, spatial layout to ng-layout and the token values to ng-web-ui."
---

# Novogent typography

## Scope

Inputs are the text-bearing component, page or diff, its realistic string lengths, its locales (Turkish and English) and whether the request is a change or a read-only review. Output is type set through Novogent's tokens and shared components with its evidence, or findings grouped by principle.

Some values are exact: unitless line-height, weight `400` or heavier below `18px`, a 60 to 75 character measure for long-form prose, `16px` inputs on iOS and `tabular-nums` on changing values are findings when missed. Letter-spacing, pairing and scale ratios are heuristics, reported only where they break the shared scale. Never propose a new typeface; Novogent's family is chosen. The current values live in the type section of the [design system](../ng-web-ui/references/design-system.md) and in `packages/tokens`.

The words belong to [ng-ux](../ng-ux/SKILL.md), semantic heading structure to [ng-accessibility](../ng-accessibility/SKILL.md) and spatial right-to-left layout to [ng-layout](../ng-layout/SKILL.md). [ng-colors](../ng-colors/SKILL.md) measures text contrast and ng-accessibility decides whether it passes. Native text follows the same roles through [ng-mobile](../ng-mobile/SKILL.md) with the platform's dynamic type.

## Procedure

1. Read [the rules](references/rules.md) and the type section of the design system before choosing a size, weight, leading or tracking.
2. Take the role from the token scale (`caption`, `footnote`, `subhead`, `body`, `title`, `large`). Add a role to `packages/tokens` and the design system rather than a one-off size, and never an arbitrary `text-[…]` size.
3. Check every changing figure for `tabular-nums` (times, counters), every identifier and command preview for the mono stack, and every narrow figure for container-relative sizing.
4. Wrap and truncate deliberately: `text-wrap: balance` on headings, `pretty` on paragraphs, `overflow-wrap` where a long word, URL or identifier can escape, and a way back to the full value for every truncation.
5. Check punctuation against the substitution table (typographic quotes, the ellipsis character, no em dash), set `lang` per language so Turkish case mapping and hyphenation are right, and wrap mixed-direction values in `<bdi>`.
6. Check scaling: everything in `rem` so the text-size setting (0.9 to 1.3) and browser zoom apply, and on native the platform's dynamic type up to its largest accessibility step.
7. Run the detection table under "Before you finish" in the rules against every changed file.
8. Verify through the page's `pnpm smoke` spec. Its quality scan refuses text under the size floors, leading under 1.3, lines over about 80 characters, tight tracking and spilling text. Then resize with real Turkish and English content by hand.
9. Report in the rules' Reporting format, or hand the findings to [ng-interface-review](../ng-interface-review/SKILL.md) in a cross-domain review.

## References

- [Rules](references/rules.md): every principle, the detection table and the reporting format. Read it for every task.
- [CSS cheat sheet](references/css-cheat-sheet.md) to map a declaration to its Tailwind utility.
- [Choosing fonts](references/choosing-fonts.md) for categories, optical cuts, formats and fallback stacks, when a font change is in scope.
- [Variable fonts and OpenType](references/variable-fonts-and-opentype.md) for axes, features, synthesis and variable versus static files.
- [Spacing and sizing](references/spacing-and-sizing.md) for the type scale, heading levels, line-height, units and `text-box` trimming.
- [Wrapping and punctuation](references/wrapping-and-punctuation.md) for measure, the substitution table and internationalization.
- [Details and accessibility](references/details-and-accessibility.md) for underlines, form and editable text, decorative text and selection.

## Failure handling

- If no role in the design system fits the text, add the role in `packages/tokens` and the design system in one change; never add a size outside the scale.
- If a fix needs a token or font change, make it at `packages/tokens` or the global styles with both themes checked, or report it when that owner is outside the requested scope.
- If realistic strings are unavailable, build long fixtures (40 percent longer than English, unbroken identifiers, long URLs, Turkish suffix-heavy words) rather than judging with short sample text.
- If the smoke stack is not available, keep the source findings and name the rendered checks as unverified with their rerun command.

## Completion

Every changed text uses a token role, keeps unitless leading and `rem` sizes, passes the size floors and the quality scan at every captured width, and wraps or truncates with a way back under realistic Turkish and English strings, at the largest text-size step. Each check is reported as observed or named as unverified.

## Decisions

None owned.

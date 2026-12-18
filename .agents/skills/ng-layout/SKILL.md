---
name: ng-layout
description: "Use when setting or reviewing the spatial structure of a Novogent interface: grouping, alignment, reading order, primary action, responsive structure from phone to sidebar layout, hidden-content cues, safe areas and the keyboard, logical properties and room for longer translations, so a layout survives resizing, zoom, Turkish strings and mirroring. Shows each failure as a clip, overlap, broken mirror or misread group. Page and Bot-face composition and token values stay with ng-web-ui, hit areas and focus with ng-accessibility, line length and truncation with ng-typography."
---

# Novogent layout

## Scope

Inputs are the page, card, form or component, its supported widths, its states and whether the request is a change or a read-only review. Output is a layout written in Novogent's tokens and shared layout owners with its evidence, or findings grouped by principle. A finding is a failure you can show, such as a clip, an overlap, a broken mirror or a misread group. A value that differs from a starting point here is not one.

Which screen leads with what is decided by the screens section of the [design system](../ng-web-ui/references/design-system.md) (one thing per screen, one obvious action) and AGENTS.md "Human words on main screens"; this skill arranges what that decision ranks. Values come from the design system and `packages/tokens`, so the numbers in the rules apply only where no token covers the case. Hit areas and focus belong to [ng-accessibility](../ng-accessibility/SKILL.md), radius, shadows and animation to [ng-ui-polish](../ng-ui-polish/SKILL.md), line length, text spacing and truncation mechanics to [ng-typography](../ng-typography/SKILL.md), and the words to [ng-ux](../ng-ux/SKILL.md).

## Procedure

1. Read [the rules](references/rules.md) and the space, radius and layout sections of the design system before choosing a value.
2. Compose the shared owners first: the primitives in `packages/ui/src/components` and the route layouts under `apps/web/src/routes/_auth`, and on native the screens in `apps/native/app` styled with Uniwind. Extend a shared owner rather than building a local layout.
3. Design phone first at 375 to 430 px, then the 900 px sidebar layout. Group with space, align to shared edges, keep visual order equal to DOM order and give each view one primary action. Write every direction-dependent value with logical properties.
4. Size text containers to grow: `max-width` and `min-height`, wrapping rows, `minmax(0, 1fr)` tracks and `min-width: 0` on flex children. Feed long Turkish and English strings as fixtures.
5. Adapt by content, preferring container queries inside reusable components. Keep the glass bars and the composer clear of focused and anchored targets, use `100dvh` minus the on-screen keyboard and respect safe areas on web and native.
6. Run the detection table under "Before you finish" in the rules against every changed file.
7. Verify once through the page's `pnpm smoke` spec (AGENTS.md "Ship fast, verify once"); when the maintainer asks for screenshots, one `pnpm smoke --evidence` run shows the layout at 1280, 768 and 390 pixels. Check 320 pixels, 200 percent zoom and the largest text-size step by hand, and the right-to-left mirror when the request names it. No automated scan looks for spilling text, sideways page scroll or a nested card, so look for them by hand at each width. A native layout is checked in a simulator or device at a small phone and a tablet size, and named as unreached otherwise.
8. Report in the rules' Reporting format, or hand the findings to [ng-interface-review](../ng-interface-review/SKILL.md) in a cross-domain review.

## References

- [Rules](references/rules.md): every principle, the detection table and the reporting format. Read it for every task.
- [Grouping and alignment](references/grouping-and-alignment.md) for grouping recipes, control affordance, shared edges, logical properties and reading order.
- [Spacing and adaptivity](references/spacing-and-adaptivity.md) for hidden-content cues, clearance between controls, edge insets, safe areas, breakpoints, container queries and growth.

## Failure handling

- If a token is missing for a recurring need, add it at its owner in `packages/tokens` with its dark value instead of an arbitrary value in a screen; report the gap when the owner is outside the requested scope.
- If a layout only works by moving content out of source order, change the DOM order instead; never use `order`, `row-reverse` or grid placement to fake it.
- If the smoke stack is not available, keep the source findings and name the widths, zoom and mirror checks as unverified with their rerun command.
- If the layout fault comes from what the screen chooses to show, hand it to [ng-web-ui](../ng-web-ui/SKILL.md) rather than rearranging the wrong facts.

## Completion

The layout holds at every captured width, at 320 pixels and at 200 percent zoom without clipping, overlap or sideways scroll, mirrors under `dir="rtl"` where checked, survives strings about 40 percent longer than English and crosses 900 px without remounting. Hidden and truncated content has a visible cue and a way to the full value. Each check is reported as observed or named as unverified.

## Decisions

None owned.

---
name: ng-colors
description: "Use when choosing, changing or auditing color in a Novogent interface: applying the --ng-* semantic tokens on the grey ground with white cards and the one lime highlight, the Bot hues of the faces, measuring rendered contrast pairs in both themes and on the dark frame, naming and repointing tokens, converting notation, checking gamut, or building ramps when the shared token system itself changes. Never reports a contrast value it did not measure. Whether a pair must pass belongs to ng-accessibility, surfaces, shadows and motion to ng-ui-polish, token values to ng-web-ui."
---

# Novogent colors

## Scope

Inputs are the component, page, token change or diff, both themes, the platform and whether the request is a change or a read-only review. Output is color applied through Novogent's semantic tokens with measured contrast, a shared-token change at its owner, or findings grouped by principle.

Never report a contrast value you did not measure, and never estimate a color you could compute. Notation and a gradient's interpolation space are project choices, not findings. A broken role mapping, a failing pair, an out-of-gamut step and a colour outside its token family are findings. Perceived lightness means OKLCH `L` from `0` to `1`.

The palette is fixed by AGENTS.md "Design comes from the tokens" and recorded in the colour section of the [design system](../ng-web-ui/references/design-system.md), implemented in `packages/tokens/src/tokens.css` and `packages/tokens/src/index.ts`. Whether a pair is required to pass belongs to [ng-accessibility](../ng-accessibility/SKILL.md), and surfaces, shadows and icon state color to [ng-ui-polish](../ng-ui-polish/SKILL.md).

## Procedure

1. Read [the rules](references/rules.md), starting with "Tokens before any palette", and the colour section of the design system.
2. Classify the request. Applying color in a page uses the existing semantic utilities (`bg-bg`, `text-ink`, `bg-accent`, `text-danger` and the rest) and, on native, the same token values through Uniwind; it never adds a palette, a raw stop or a literal. Changing the token system edits `packages/tokens` with a dark value for every role token, in the `prefers-color-scheme` block and the explicit dark block alike.
3. For a token-system change, build ramps with a color library in a scratch directory, map every step to a role, name primitives by hue and semantics by role, and keep the switching mechanism the tokens already use.
4. Measure every rendered pair against the background it actually sits on, in light and dark, including alpha, glass and the frame's dark scheme ([contrast](references/contrast.md) lists the Novogent pairs). Report a failing pair with its measured value and the threshold it misses, and change colors only when asked; remeasure after.
5. Check meaning: one color per purpose, a Bot's colour for identity only and only in its face, every status paired with an icon or a word, `danger` only on destructive or failed states, and one filled primary action per view.
6. Run the detection table under "Before you finish" in the rules against every changed file. The `design-token-bypass` validator refuses new raw colour literals and palette classes.
7. Verify through the page's `pnpm smoke` spec, whose axe scan flags failing contrast at every captured width in both themes, and measure by hand where the scan cannot see (hues, glass, native).
8. Report in the rules' Reporting format, or hand the findings to [ng-interface-review](../ng-interface-review/SKILL.md) in a cross-domain review.

## References

- [Rules](references/rules.md): the token contract, every principle, the detection table and the reporting format. Read it for every task.
- [Contrast](references/contrast.md) for measuring a rendered pair, alpha, images, both themes, the Novogent pairs and lightness-first fixes.
- [Color usage](references/color-usage.md) for one meaning per hue, status and destructive colors, emphasis and gradient interpolation.
- [Token naming](references/token-naming.md) when adding, renaming or repointing a primitive or semantic token.
- [Palette structure](references/palette-structure.md) for step roles in the `50` to `950` and `1` to `12` conventions and tinted neutrals.
- [Palette generation](references/palette-generation.md) when building or rebuilding a ramp, several hues or a dark ramp.
- [Color formats](references/color-formats.md) for notation, gamut, Display P3 fallbacks and values resolved at render time.

## Failure handling

- If a design asks for a hard-coded surface, a second accent or a colour outside the token families, keep the tokens and report the conflict; changing the palette is a design-system decision that needs explicit approval.
- If a pair fails and the fix would change a shared token, report the pair, the measurement and the token at its owner rather than overriding it in one component.
- If a contrast measurement cannot be taken because the smoke stack is unavailable or the background is an unknown image, report the pair as `Not verified` with the evidence that would settle it.
- If seeded or user-chosen Bot hues appear in a finding, treat them as data; the defect is the token formula that fails for that hue.

## Completion

Every changed color resolves to a semantic token in its family, every rendered text and component pair is measured in both themes (and for the hue extremes) and passes its threshold, and no new raw literal or palette class reaches client code. A token-system change carries dark values and keeps the two dark declarations identical. Each check is reported as measured or named as unverified.

## Decisions

None owned.

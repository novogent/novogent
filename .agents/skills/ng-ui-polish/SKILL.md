---
name: ng-ui-polish
description: "Use when polishing or reviewing surfaces, icons and motion in a Novogent interface once the interaction works, with the exact value each detail takes: radius, optical alignment, hairlines and elevation, image outlines, press feedback, enter and exit motion, icon states, hover gating and animation performance, on web and native. Also reviews motion code against its craft standards and sweeps for places that should or should not animate. The reduced-motion requirement belongs to ng-accessibility, color tokens to ng-colors, spacing to ng-layout and token values to ng-web-ui."
---

# Novogent UI polish

## Scope

Inputs are the component, page or diff, every state it defines, the platform and the mode: a change, a read-only review, a motion review or a sweep for missing motion. Output is polish applied through Novogent's tokens and shared components with its evidence, findings grouped by principle, motion findings grouped by impact with a `Block` or `Approve` verdict, or a gated list of motion opportunities with the rejected candidates.

The values in the rules are exact, not ranges. The optical nudges and the concentric padding cutoff are starting points judged by eye. A deliberate Novogent convention, such as hairlines and fills in place of shadows, is a preference and never a finding; the same detail done two ways is a finding. Where the [motion reference](../ng-web-ui/references/motion.md) or the [design system](../ng-web-ui/references/design-system.md) names a curve, duration, scale or radius, theirs wins over a recipe in these references.

Text rendering and tabular numbers belong to [ng-typography](../ng-typography/SKILL.md), hit areas, keyboard support, ARIA and the reduced-motion requirement to [ng-accessibility](../ng-accessibility/SKILL.md), grouping, spacing and spatial right-to-left behavior to [ng-layout](../ng-layout/SKILL.md) except directional icon mirroring, and color tokens and contrast to [ng-colors](../ng-colors/SKILL.md). The Bot face's state animation is owned by [ng-web-ui](../ng-web-ui/SKILL.md).

## Procedure

1. Confirm the interaction is sound first: every state reachable, keyboard and focus working. Polish waits behind a broken interaction. For a motion review, also follow [motion review](references/motion-review.md); for a sweep, follow [motion opportunities](references/motion-opportunities.md) and change no code.
2. Read [the rules](references/rules.md), the radius and surface sections of the design system and the motion reference.
3. Fix at the shared owner. Press feedback belongs in `.pressable` and the shared `Button`, hairlines and glass in `packages/tokens`, image outlines in the shared image and attachment components, and a native press in its shared pressable. Run `pnpm ctx consumers <Component>` before changing one.
4. Give each motion its exact value and its token where one matches (`ease-out`, `ease-sheet`, `ease-spring`, `dur-press`, `dur-fast`, `dur-base`, `dur-enter`). Animate only `transform` and `opacity`, gate movement, scale and blur behind `prefers-reduced-motion: no-preference` with a fade of 150 ms or less as fallback, and leave a static cue for every animated state change. Bounce is `0` except the playful moments the motion reference names.
5. Keep high-frequency interactions instant or under `dur-fast`; reserve staged entrances for rare moments (first launch, creating a Bot, the first message). Nothing moves for scrolling, the composer's text field, text already on screen or a keyboard shortcut.
6. Run the detection table under "Before you finish" in the rules against every changed file. The `design-token-bypass` validator refuses raw colour literals in client code.
7. Verify: walk each state, replay motion slowly in the browser's animation tools, and run the page's `pnpm smoke` spec for the captured widths and the quality scan. Check native motion in a simulator or device with reduce-motion on and off, or name it as unreached.
8. Report in the rules' Reporting format, or hand the findings to [ng-interface-review](../ng-interface-review/SKILL.md) in a cross-domain review.

## References

- [Rules](references/rules.md): every principle, the detection table and the reporting format. Read it for every task.
- [Surfaces](references/surfaces.md) for concentric radius, optical alignment, shadow rings and image outlines.
- [Animations](references/animations.md) for transitions versus keyframes, press scale, reduced-motion fallbacks, first-render suppression and theme switches.
- [Enter and exit](references/enter-exit.md) for staggered entrances and exits.
- [Icons](references/icons.md) for stroke weight, sizing, state colors, outline and fill variants and right-to-left mirroring.
- [Icon transitions](references/icon-transitions.md) for cross-fading contextual icon swaps with and without a motion library.
- [Performance](references/performance.md) for named transition properties, `will-change` and compositor-friendly animation.
- [Motion review](references/motion-review.md) for the ten motion standards, escalation triggers, fix order, easing, duration, springs, gestures and stagger values, and the motion report. Read it when reviewing motion code or choosing a value the rules do not name.
- [Motion opportunities](references/motion-opportunities.md) for the read-only sweep: the four-question gate, where to hunt and the opportunities report with rejected candidates.

## Failure handling

- If a recipe conflicts with the design system or the motion reference, keep theirs and say which recipe was set aside.
- If a polish change would alter a shared component every screen renders, run its consumers' checks and report the reach; when another contributor holds uncommitted hunks there, report instead of editing.
- If motion cannot be observed because the smoke stack or a device is unavailable, keep the source review of durations and easings and name the rendered walk as unverified.
- If an interaction is broken underneath the polish, report the interaction defect first and hand it to its owner skill.

## Completion

Every changed surface, icon and motion uses the exact rule value or its matching token, respects reduced motion with a fallback, leaves a static cue for each animated change, animates `transform` and `opacity` only and passes the validator and the smoke quality scan. Each check is reported as observed or named as unverified.

## Decisions

None owned.

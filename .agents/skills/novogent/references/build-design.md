# Build from a design

## Scope

Use when building Novogent UI from a Figma file or a design image so it matches the design: reads the design at its source through the Figma MCP when one is configured, or from the image otherwise, maps every value and component instance onto the shared tokens and components in packages/ui and packages/tokens, builds only what the frames show, compares the build against the design at each frame width and reports fidelity, rounding and deviations. Designing a journey is [ux](ux.md); composing a page without a design is [web-ui](web-ui.md); exploring alternatives is [variant](variant.md).

Inputs are a Figma link or a design image, the frames in scope, the screen and platform the build belongs to and the data it needs. Output is code that matches the design, built from what Novogent already has, with a fidelity report: each element's design value, built value and status, then the unwired parts, missing states and domain conflicts.

The design decides. Values come from the design file, never from taste or a pattern seen elsewhere, and a change the design does not show is a deviation and the user's call. It owns no domain rules. Where the design breaks a domain heuristic, build it as designed and report the conflict to its owner. Where it breaks a contract rule (AGENTS.md "Design comes from the tokens", "No literal UI text", [ADR-050](../decisions/050-accessibility-conformance-target.md)), build the conforming version and report the deviation. Owners are [accessibility](accessibility.md), [colors](colors.md), [typography](typography.md), [layout](layout.md), [ux](ux.md) for copy and [ui-polish](ui-polish.md).

## Procedure

1. Read the design at its source. A Figma link means a Figma MCP, only if one is configured: search the available and deferred tools for `figma` before saying it is unavailable, ask the user to authenticate when only an authenticate tool is listed, and report that none is configured when there is none, without building from memory meanwhile. [Reading a Figma file](build-design/figma.md) holds the calls. An image has no values: state the scale you assumed, treat every measurement as an estimate and ask for the Figma link when one exists.
2. Map every value onto Novogent before writing code, using the [design system](web-ui/design-system.md) and `packages/tokens`. A bound variable or a raw value equal to a token maps to that semantic token (the neutrals, the status colours, the Bot accent); a raw value with no token maps to the nearest one and is listed as rounded; a component instance maps to the shared component of that name and variant in `packages/ui`; an instance with no equivalent becomes plain markup listed as a deviation, with a question whether a shared component should exist; a one-off group stays plain markup. Never add a token, variant or arbitrary value to hit a number. Ask before rounding that visibly changes the design: more than 2px on spacing or size, or a color landing on another step.
3. Wire the data the design needs to what exists through its typed client. Where the backend for a part does not exist yet, build that part fed by props and name it as unwired. Copy goes into `packages/i18n` as keys with both a Turkish and an English entry; list any counterpart language you wrote.
4. Build only what the frames show: their breakpoints and the states the file draws. A state the file does not draw stays the existing component's default and is listed as missing. Leave everything around the piece as it was; a diff wider than the design is the most common failure. Name the native counterpart as a gap for [mobile](mobile.md) unless the request includes it.
5. Compare against the design. Render the build at each frame's width beside the design screenshot and walk it element by element over the collected properties: "gap is 12px, design is 16px" is a finding, "feels tight" is not. Fix every mismatch you caused and compare again until each remaining difference is a rounding or a question. Record the page evidence with a `pnpm smoke` spec as AGENTS.md "UI completion" requires, and check dark mode, which a light-only design does not show.
6. Report with the fidelity table under "Report the fidelity" in [the checks](build-design/checks.md), then stop.

## References

- [Reading a Figma file](build-design/figma.md): from link to node, the calls and what to trust in their answers. Read it before the first Figma call.
- [Checks](build-design/checks.md): the fidelity report and the detection table to run before calling the build done.

## Failure handling

- If a Figma link is given and no Figma tool is connected or authenticated, ask for it or for an exported image and do not guess values meanwhile.
- If rounding would visibly change the design, stop and ask which way to go.
- If the smoke stack cannot run, hand over the local URL with the widths to compare and mark the comparison unverified.
- If the design needs a shared component change another contributor is editing, report it instead of editing their hunks.

## Completion

Every frame in scope is built from shared tokens and components, every value is mapped or listed as rounded, every deviation and missing state is named, and the build was compared at each frame width with its smoke evidence recorded. A match not looked at is never reported as a match.

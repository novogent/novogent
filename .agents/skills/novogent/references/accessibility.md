# Novogent accessibility

## Scope

Use when building, fixing or reviewing the accessibility of a Novogent interface against WCAG 2.2 AA on web, native or desktop: semantics and ARIA, keyboard and focus, accessible names, forms, screen-reader announcements, target size, motion, zoom and dynamic type. Reports each failure against the criterion it breaks and fixes it at the shared owner.

Inputs are the component, page or flow, its states, the actor, the platform and whether the request is a fix or a read-only review. Output is a fix at the shared owner with its evidence, or findings grouped under the principle each one breaks. [ADR-050](../decisions/050-accessibility-conformance-target.md) sets WCAG 2.2 AA as the target for web, native and desktop; AGENTS.md "UI completion" requires it. The accessibility section of the [design system](web-ui/design-system.md) lists what Novogent's screens already promise. This reference holds the criterion rules, recipes and review method behind both.

Neighbours own the adjacent rules: [web-ui](web-ui.md) wires the page, [colors](colors.md) measures contrast and changes colors, [typography](typography.md) owns text sizing, iOS input zoom and language metadata, [layout](layout.md) owns target spacing and spatial right-to-left behavior, [ux](ux.md) owns label, error and alt-text wording, and [ui-polish](ui-polish.md) owns animation recipes, hover styling and scroll containment. Native screens apply the same criteria through [mobile](mobile.md).

## Procedure

1. Read [the rules](accessibility/rules.md) before writing or reviewing. A finding cites a WCAG 2.2 A or AA criterion by number, or a task an assistive-technology user cannot complete. AAA criteria, APG conventions and the 44 pixel touch target are recommendations, never `High`.
2. Find the owner before fixing. Web controls start from the shadcn and Radix primitives in `packages/ui/src/components`, native controls from the React Native accessibility props, and the Bot face from `apps/web/src/components/bot-face.tsx` (`aria-hidden` beside a printed name, `role="img"` with "{name}, {state}" when it is the only name). Run `pnpm ctx consumers <Component>` before changing a shared owner and fix the gap there, not in the page that noticed it.
3. Name every control from a translation key in `packages/i18n`, with both a Turkish and an English entry (AGENTS.md "No literal UI text").
4. Walk the flow by keyboard alone: every task completes without a pointer, focus stays visible and is never hidden behind the glass bars or the composer, and Escape closes the top layer before it stops a reply. Then read the accessibility tree: every control exposes a name, a role and its state.
5. Check motion and zoom. The global reduced-motion rule covers CSS only; a script-driven animation reads the preference itself. Content reflows at 320 CSS pixels and survives 200 percent zoom and the app's text-size setting.
6. Run the detection table under "Before you finish" in the rules against every changed file.
7. Produce runtime evidence through the page's `pnpm smoke` spec, which scans each captured width with axe against WCAG 2.2 AA. Keyboard, focus and screen-reader checks stay manual: report each as observed or unreached, and name the VoiceOver and TalkBack passes a native change still needs.
8. Report in the rules' Reporting format. In a cross-domain review, hand the findings to [interface-review](interface-review.md) instead.

## References

- [Rules](accessibility/rules.md): every principle, the detection table and the reporting format. Read it for every task.
- [Semantics and ARIA](accessibility/semantics-and-aria.md) when choosing an element, a landmark, an accessible name or a disabled state.
- [Focus and keyboard](accessibility/focus-and-keyboard.md) for focus rings, skip links, `tabindex`, focus trapping, APG key maps and route changes.
- [Forms](accessibility/forms.md) for labels, `autocomplete`, input types, error messaging and submit behavior.
- [Screen readers](accessibility/screen-readers.md) for live regions, announcements and alt text by purpose.
- [Motion and zoom](accessibility/motion-and-zoom.md) for reduced motion, timers, autoplay, reflow and text resize.
- [Hit areas](accessibility/hit-areas.md) for target sizes, their exceptions, overlap and drag alternatives.
- [Novogent surfaces](accessibility/novogent-surfaces.md) for the chat log, the Bot face and the native and desktop mappings of these criteria.

## Failure handling

- If the fix belongs in a shared component holding another contributor's uncommitted hunks, report the defect with its path, criterion and fix instead of editing their hunks (AGENTS.md "Never discard shared work").
- If the smoke stack is not available, keep the source findings and name the smoke run and manual walks as unverified with the `pnpm smoke <spec>` command; never start the maintainer's servers.
- If a design request conflicts with a criterion, keep the criterion and report the conflict. WCAG 2.2 AA is an accepted decision, not a preference.
- If the axe scan flags third-party embed markup, exclude only that embed's selector, never owned markup.

## Completion

Every changed control exposes a name, a role and its state; every flow completes by keyboard with visible focus; reduced motion and 320 pixel reflow hold; the smoke spec passes its axe scan at every captured width, in both themes and both languages. Manual and native checks are reported as observed or named as unreached, because a passing automated scan covers only part of WCAG and never covers VoiceOver or TalkBack.

## Decisions

- [ADR-050: WCAG 2.2 AA accessibility conformance](../decisions/050-accessibility-conformance-target.md) (Accepted)

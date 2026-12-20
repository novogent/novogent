---
name: frontend-design
description: Create intentional, production-grade frontend interfaces with high design quality. Use when designing, building or refining web components, pages, dashboards, landing pages or visual artifacts. Preserve an established product's design system while tailoring composition and interactions to its audience and task.
license: Complete terms in LICENSE.txt
---

<!-- Third-party text under the Apache License 2.0, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Agent skills under the Apache License 2.0". -->

Design interfaces with deliberate hierarchy, useful interactions and careful visual execution. For implementation requests, deliver working code and verify the result. For design or review requests, stay within that scope.

The user provides frontend requirements: a component, page, application, or interface to build. They may include context about the purpose, audience, or technical constraints.

## Design thinking

Before choosing a layout or visual treatment:

1. Identify the audience, primary decision and next action. In Novogent, apply the root rule "Identify the requested outcome" in [AGENTS.md](../../../AGENTS.md) before actor- or surface-dependent design: the company owner, a person on the team or a Bot, and the clients that show the screen.
2. Inspect the existing product's design tokens, typography, themes, shared components and neighboring interactions. Work within that visual language unless a redesign is explicitly requested. For a new visual identity, choose a coherent direction from the audience and purpose rather than requiring an extreme style.
3. Prioritize content and interaction around the task. For cards, widgets and detail layouts, follow the [design system](../novogent/references/web-ui/design-system.md) and its [motion](../novogent/references/web-ui/motion.md) rules. Different screens may need different compositions while retaining the same design system.
4. Account for responsive behavior, accessibility, localization, performance and actual data availability. Use [web-ui](../novogent/references/web-ui.md) for Novogent web behavior and shared component contracts, and [mobile](../novogent/references/mobile.md) for the native app. Colour, type, spacing and motion come from `packages/tokens` (AGENTS.md "Design comes from the tokens").
5. Consider proportionate functional and visual refinements under the root initiative rule. Explain their benefit and verification. Novelty alone is not a reason to add controls, settings, motion or dependencies.

Use creativity to make the task clearer and the composition more effective. Familiar controls and consistent styling can support an entity-specific design; a different font or theme on each page does not establish quality.

For implementation, connect the design to real data and actions through the existing owners. Verify the primary interaction, failure states and visual result at the required sizes. A polished mockup or a page that renders raw fields does not establish a completed interaction.

## Visual execution

Refine the details that determine whether the interface is readable and usable:

- Preserve the established font families and type scale. Improve weight, line height, alignment, wrapping and emphasis within the system. For a new identity, choose fonts for legibility, language coverage and brand fit; do not ban or select a family merely because it is common.
- Use semantic color tokens and supported themes. Reserve emphasis for priority, state and action. Check contrast and provide meaning beyond color. Do not introduce a separate palette or theme for each entity.
- Use motion when it communicates feedback, state or spatial relationships. Reuse the existing motion approach, respect reduced motion and avoid delaying work. Animation, staggered entrances and scroll effects are optional design choices, not completion requirements.
- Choose density, grouping, section order, column proportions and responsive layout according to the task. Preserve shared spacing and interaction conventions. Avoid repeated raw-field cards, arbitrary asymmetry and visual novelty that harms scanning or navigation.
- Use backgrounds, borders, elevation and imagery to clarify grouping, depth or identity. Keep decoration subordinate to content and interaction. Plain surfaces can be the right choice; gradients, textures, shadows and custom cursors are not prerequisites for a polished result.

Reject generic composition by checking whether each section answers a real question and supports the entity's workflow. Preserve useful secondary facts without giving every field equal visual weight. Do not fabricate metrics, content or claims to fill a design.

Reuse a layout when the tasks genuinely match; vary it when their priorities differ. Both reuse and variation need a functional basis. Keep the shared component, validation and API contracts intact when changing page composition.

Keep implementation complexity proportionate to the user benefit. Prefer existing components and dependencies. Add shared support at its owner when the required interaction is missing rather than duplicating the system locally.

Review populated, loading, empty, error, partial, disabled and overflow states where applicable. Verify keyboard/focus, text expansion, responsive priority and actual action results. Distinguish design reasoning from observed browser evidence in the delivery.

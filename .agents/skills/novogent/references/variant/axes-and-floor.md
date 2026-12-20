# Axes and floor

The axes a variant may diverge on and the floor every variant clears before it enters the picker.

## Different answers, not different tints

Each variant is a different answer to the same brief, on an axis an interface craft reference owns:

| Axis      | Owner                          | What varies                                   |
| --------- | ------------------------------ | --------------------------------------------- |
| Structure | [layout](../layout.md)         | Grouping, order, column count, what collapses |
| Density   | [layout](../layout.md)         | Spacing scale, how much fits                  |
| Emphasis  | [colors](../colors.md)         | Where filled color goes, what recedes         |
| Type      | [typography](../typography.md) | Scale steps, weight contrast, measure         |
| Voice     | [ux](../ux.md)                 | Labels, tone, how much copy                   |

Pick **one primary axis** and give each variant a different position on it. The axis names the picker's group heading. Secondary choices follow from it rather than varying on their own. A dense variant may need a smaller type step, and that is coherence, not a second axis.

## The floor every variant clears

Before a variant enters the picker it clears [interface-review](../interface-review.md)'s escalation triggers, which are:

- Every control has an accessible name and a visible focus indicator.
- Keyboard reaches everything a pointer does.
- Motion and auto-playing content respect `prefers-reduced-motion`.
- Nothing clips, overlaps or becomes unreachable at 320px width or 200% zoom.
- Body and control text pass their required contrast ratio.
- No state or meaning rides on color alone, and no state change on motion alone.
- A destructive action has an undo, an audit record or a distinct treatment.
- Truncated content has a way to reach the full value.
- Nothing hides past a scroll edge or behind a disclosure with no visible cue.
- Every error names a way to recover.
- No semantic color is used against its meaning, such as the danger hue on a non-destructive action.
- The variant fits a 390px phone first; a layout that only works at 1280px is dropped.

Novogent adds its own presentation contract to the floor: every variant takes colour, type, spacing, radius, motion and icons from the tokens and the design system (AGENTS.md "Design comes from the tokens"), keeps the screen to the grey ground, white cards and the one lime highlight, with other colour only where the design system gives it a meaning, renders a Bot's state through the Bot face rather than a new indicator, uses the main-screen words (AGENTS.md "Human words on main screens") and is readable in light and dark and in Turkish and English.

That floor is identical across variants. It is not an axis and never trades against one. Where a direction can only work by breaking it, say so and drop the direction.

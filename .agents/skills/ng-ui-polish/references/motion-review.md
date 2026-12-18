# Motion review

How to review animation and motion code: the posture, the standards it is measured against, the escalation triggers, the order of fixes, the reference values and the report. Where [the rules](rules.md) give an exact value for the same case, the rules win; the values here fill every case the rules do not name.

## Restraint first

Bias toward motion that feels right, not motion that merely runs. A transition that works but feels sluggish, lands from the wrong origin, fires too often or drops frames is a regression, not a pass. Default to flagging; approval is earned. When unsure whether motion feels right, the strongest move is often to delete it.

Review only motion. A non-motion defect found on the way goes to its owner skill, and general code review belongs to `ng-review`.

## The ten standards

Every animation in scope is measured against these. A violation is a finding.

1. **Justified motion.** Every animation answers "why does this animate?" with spatial consistency, state indication, feedback, explanation or preventing a jarring change. "It looks cool" on a frequently seen element is a block.
2. **Frequency-appropriate.** Keyboard-initiated and 100-plus-a-day actions get no animation, tens a day get reduced motion, occasional ones get standard motion and rare or first-time moments can carry delight.
3. **Responsive easing.** Entering and exiting elements ease out with a strong curve. `ease-in` on UI is a block, because it delays the moment the user watches most.
4. **Sub-300ms UI.** UI motion stays under `300ms`, and anything slower on a UI element needs a stated reason. Per-element budgets are under **Duration** below.
5. **Origin and physical correctness.** Popovers, dropdowns and tooltips scale from their trigger, not their center. Nothing animates from `scale(0)`; start from `scale(0.9)` to `scale(0.97)` with opacity. Modals stay centered.
6. **Interruptibility.** Rapidly triggered or gesture-driven motion (toasts, toggles, drags) retargets from its current state through a transition or a spring, never a keyframe that restarts from zero.
7. **Compositor-only properties.** Animate `transform` and `opacity`. Animating `width`, `height`, `margin`, `padding`, `top` or `left`, or `motion` shorthands under load, is a performance finding.
8. **Accessibility.** `prefers-reduced-motion` is honored, and hover-triggered motion is gated behind `@media (hover: hover) and (pointer: fine)`.
9. **Asymmetric enter and exit.** Deliberate actions (a press, a hold, a destructive confirm) animate slower and system responses snap. Symmetric timing on a press-and-release or hold interaction is a finding.
10. **Cohesion.** Motion matches the component's personality and the rest of the product. Novogent is calm, precise and alive: motion carries meaning (a Bot's face shows what it is doing, new text rises in) and never decorates, so a flourish on a frequent action is a finding; a jarring crossfade where a subtle blur would bridge two states is a finding.

## Escalation triggers

These are `High` on sight in a motion review:

- `transition: all`, or `transition-all`.
- `scale(0)`, or a pure-fade entrance with no initial transform.
- `ease-in` on any UI interaction, or a weak built-in easing on a deliberate animation.
- Animation on a keyboard shortcut, a command-palette toggle or a 100-plus-a-day action.
- UI duration over `300ms` with no stated reason.
- `transform-origin: center` on a trigger-anchored popover, dropdown or tooltip.
- Keyframes on toasts, toggles or anything added or triggered rapidly.
- Animated layout properties (`width`, `height`, `margin`, `padding`, `top`, `left`).
- `motion` `x`, `y` or `scale` props on motion that runs while the page is busy.
- A CSS variable updated on a parent to drive a child transform.
- Movement with no `prefers-reduced-motion` handling.
- Ungated `:hover` motion.
- Symmetric enter and exit timing on a press-and-release or hold interaction.
- An everything-at-once group entrance where a stagger belongs.

## Fix in this order

Prefer an earlier move over a later one:

1. **Delete the animation** when it is high-frequency, keyboard-triggered or has no purpose.
2. **Reduce it**: a shorter duration, a smaller transform, fewer animated properties.
3. **Fix the easing**: `ease-in` to the `--ease-out` token or another strong curve.
4. **Fix the origin and physicality**: the trigger's `transform-origin`, and `scale(0.95)` with opacity in place of `scale(0)`.
5. **Make it interruptible**: keyframes to transitions, or a spring for gesture-driven motion.
6. **Move it to the compositor**: layout properties to `transform` and `opacity`, shorthands to a full `transform` string, WAAPI for programmatic CSS.
7. **Make timing asymmetric**: slow the deliberate phase and snap the response.
8. **Polish**: a blur to mask a crossfade, a stagger for a group, `@starting-style` for entry.
9. **Accessibility and cohesion**: reduced-motion handling, hover and pointer gating, and tuning to the component's personality.

## Should it animate?

| Frequency                                                     | Decision                      |
| ------------------------------------------------------------- | ----------------------------- |
| 100+ times a day (keyboard shortcuts, command palette toggle) | No animation, ever            |
| Tens of times a day (hover effects, list navigation)          | Remove, or reduce drastically |
| Occasional (modals, drawers, toasts)                          | Standard animation            |
| Rare or first-time (onboarding, feedback, celebrations)       | Can add delight               |

Never animate keyboard-initiated actions. They repeat hundreds of times a day, and animation makes them feel slow and disconnected.

## Easing

- Entering or exiting: ease out, which starts fast and feels responsive.
- Moving or morphing on screen: ease in-out.
- Hover or color change: `ease`.
- Constant motion such as a marquee or progress bar: `linear`.
- Default: ease out.

Never `ease-in` on UI; `ease-out` at `200ms` feels faster than `ease-in` at `200ms`. Built-in CSS easings are too weak for deliberate motion. Novogent's curves are tokens in `packages/tokens`: `--ease-out` is `cubic-bezier(0.2, 0.9, 0.25, 1)` for entrances and reveals, `--ease-sheet` is `cubic-bezier(0.3, 0.7, 0, 1)` for sheets, page pushes and layout changes, and `--ease-spring` is `cubic-bezier(0.3, 1.35, 0.6, 1)` for small overshoots such as badges and face poses. Use them, and add a needed curve as a token there rather than as a literal in one component. Only `--ease-spring` overshoots, and only for the playful moments the [motion reference](../../ng-web-ui/references/motion.md) names.

## Duration

| Element                          | Duration                                                              |
| -------------------------------- | --------------------------------------------------------------------- |
| Button press feedback            | `100ms` or less to `160ms`; Novogent presses take `dur-press`, `90ms` |
| Tooltips, small popovers         | `125ms` to `200ms`                                                    |
| Dropdowns, selects               | `150ms` to `250ms`                                                    |
| Modals, drawers, sheets          | `200ms` to `500ms`; Novogent sheets take `260ms` to `320ms`           |
| Marketing and explanatory motion | Can be longer                                                         |

UI motion stays under `300ms`; a `180ms` dropdown feels more responsive than a `400ms` one. Novogent's content entrances (`rise`, `dur-enter` `400ms`) and staged entrances are for infrequent moments, which this budget allows, and exits run about 20 percent faster than entrances. Tooltips after the first open instantly, skipping delay and animation. Novogent's duration tokens are `dur-press` (`90ms`), `dur-fast` (`160ms`), `dur-base` (`280ms`) and `dur-enter` (`400ms`), assigned to interactions in the [motion reference](../../ng-web-ui/references/motion.md).

## Physicality

- Never `scale(0)`. Start from `scale(0.9)` to `scale(0.97)` with `opacity: 0`; nothing in the real world appears from nothing.
- Popovers and menus scale from their trigger. Novogent's shared overlays read the origin their primitive exposes, such as `origin-(--radix-popover-content-transform-origin)` or `--radix-dropdown-menu-content-transform-origin`. Sheets rise from the bottom edge and the user's own message pops from the bottom right; centred dialogs are exempt and stay centered.
- Press feedback scales the pressable element on `:active`. The rules fix the value at `0.97` over `90ms` with ease-out, inside the `0.95` to `0.98` range that reads as subtle.

## Springs

Springs simulate physics and settle on parameters rather than a duration. Use them for drag with momentum, interruptible gestures and decorative pointer tracking. They keep their velocity when interrupted, where keyframes restart from zero.

```js
// Apple-style parameters, easier to reason about
{ type: "spring", duration: 0.5, bounce: 0 }

// Physical parameters, more control
{ type: "spring", mass: 1, stiffness: 100, damping: 10 }
```

Novogent's default spring has a duration of `0.35s` and no bounce; playful moments (a Bot face, a new Bot, a success) bounce `0.15` to `0.25`, and nothing else does. Web CSS approximates a spring with `--ease-spring`; no motion library is installed on the web app, so a JavaScript spring is a dependency decision, not a polish detail. Native springs come from Reanimated. For pointer-driven decoration, interpolate instead of tying a value directly to the pointer position.

## Interruptibility

CSS transitions retarget mid-flight and keyframes restart from zero, so anything triggered rapidly, such as toasts being added or toggles, uses transitions.

```css
/* Interruptible, good for dynamic UI */
.toast {
  transition: transform 400ms ease;
}

/* Not interruptible, avoid for dynamic UI */
@keyframes slideIn {
  from {
    transform: translateY(100%);
  }
  to {
    transform: translateY(0);
  }
}
```

`@starting-style` gives entry without JavaScript:

```css
.toast {
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity 400ms ease,
    transform 400ms ease;
  @starting-style {
    opacity: 0;
    transform: translateY(100%);
  }
}
```

The legacy fallback is `useEffect(() => setMounted(true), [])` with a `data-mounted` attribute.

## Asymmetric timing

Slow where the user is deciding, fast where the system responds:

```css
.overlay {
  transition: clip-path 200ms ease-out; /* release: fast */
}
.button:active .overlay {
  transition: clip-path 2s linear; /* press: slow, deliberate */
}
```

## Performance

- Animate only `transform` and `opacity`. They skip layout and paint and run on the compositor, while `padding`, `margin`, `height`, `width`, `top` and `left` trigger all three rendering steps.
- Set a transform on the element itself rather than through a CSS variable on its parent, which recalculates styles for every child:

  ```js
  element.style.setProperty("--swipe-amount", `${d}px`); // recalc on all children
  element.style.transform = `translateY(${d}px)`; // only this element
  ```

- `motion` shorthands `x`, `y` and `scale` run on the main thread through `requestAnimationFrame` and drop frames under load. Pass a full transform string instead:

  ```jsx
  <motion.div animate={{ x: 100 }} />                          // drops frames under load
  <motion.div animate={{ transform: "translateX(100px)" }} />  // compositor
  ```

- CSS animations run off the main thread and beat JavaScript under load, so use CSS for predetermined motion and JavaScript for dynamic, interruptible motion.
- WAAPI gives JavaScript control with CSS performance and needs no library:

  ```js
  element.animate([{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0 0)" }], {
    duration: 1000,
    fill: "forwards",
    easing: "cubic-bezier(0.65, 0, 0.35, 1)",
  });
  ```

## Transforms and clip-path

- `translate` percentages are relative to the element's own size, so `translateY(100%)` moves it by its height whatever its dimensions. Prefer them over hardcoded pixels.
- `scale()` scales the children too, including text and icons, which suits press feedback.
- `rotateX` and `rotateY` with `transform-style: preserve-3d` give depth, orbit or flip without JavaScript.
- `clip-path: inset(t r b l)` eats in from each side. It drives reveal-on-scroll (`inset(0 0 100% 0)` to `inset(0 0 0 0)`), a hold-to-delete overlay, seamless tab color transitions by clipping a duplicate, and comparison sliders.

## Gestures and drag

- Dismiss on momentum, not only distance: compute velocity as `Math.abs(distance) / elapsedMs` and dismiss above about `0.11`, so a flick is enough.
- Damp movement past a natural edge, so dragging moves less the further it goes.
- Capture the pointer once dragging starts, so the drag continues outside the bounds.
- Ignore extra touch points after the drag begins (`if (isDragging) return`) to prevent jumps.
- Prefer rising resistance over an invisible hard stop.
- Every drag still needs a single-pointer alternative, which `ng-accessibility` owns.

## Masking imperfect crossfades

When a crossfade still shows two overlapping states after tuning easing and duration, add `filter: blur(2px)` during the transition so the two read as one transformation. Keep blur under `20px`, since heavy blur is expensive, especially in Safari.

## Stagger

A group of repeated items, such as list rows or tiles entering together, staggers `30ms` to `80ms` between items; longer delays feel slow. The rules' `100ms` stagger applies to the semantic chunks of one staged entrance, such as a title, a description and its actions. A stagger is decorative and never blocks interaction while it plays.

## Accessibility

Hover-triggered motion is gated behind `@media (hover: hover) and (pointer: fine)`, because touch fires false hovers on tap; Tailwind 4's `hover:` variant covers only the `hover` half. Reduced motion means fewer and gentler animations, not none: keep transitions that aid comprehension and drop movement and position changes. In Novogent, the global rule in `packages/tokens` shortens every CSS animation and transition to 1 ms under `prefers-reduced-motion: reduce` and turns `rise`, `pop` and `fade` into a 150 ms fade, so a CSS fallback renders nearly instantly; a script-driven animation reads the preference itself (`useReducedMotion()` in Motion, `AccessibilityInfo.isReduceMotionEnabled` or Reanimated's reduced-motion handling on native):

```jsx
const reduce = useReducedMotion();
const closedX = reduce ? 0 : "-100%";
```

## Checking feel

- Slow it down: raise the duration two to five times or use the browser's animation inspector. Check that colors crossfade cleanly, easing does not stop abruptly, `transform-origin` is right and coordinated properties stay in sync.
- Step frame by frame in the Animations panel to catch timing drift between coordinated properties.
- Check gestures on a real device or simulator; the smoke stack is isolated and does not replace a device pass, which stays a named gap when it cannot be run.
- Look again with fresh eyes later, since imperfections invisible during development surface then.
- When feel cannot be judged from code alone, say so instead of guessing.

## Report the review

Report in the rules' Reporting format, one row per root cause with `Before`, `After` and `Why`, citing `path:line`. Group the rows by impact, highest first, and omit empty groups:

1. **Feel-breaking regressions**: sluggish easing, motion from nowhere, motion on high-frequency or keyboard actions.
2. **Missed simplifications**: animations to remove or reduce drastically.
3. **Performance**: non-compositor properties, dropped-frame risks, style recalculation storms.
4. **Interruptibility and timing**: keyframes where transitions or springs belong, symmetric timing that should be asymmetric.
5. **Origin, physicality and cohesion**: wrong origin, mismatched personality, jarring crossfades.
6. **Accessibility**: reduced motion and hover and pointer gating.

End with `Block` while a feel-breaking regression, motion on a keyboard or high-frequency action, `scale(0)` or `ease-in` on UI, or a non-compositor animation with an easy fix remains. Otherwise `Approve`, with the remaining rows left as work to do.

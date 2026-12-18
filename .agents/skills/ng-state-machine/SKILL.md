---
name: ng-state-machine
description: "Use only when the user explicitly asks to see or work through every state of one Novogent web component: renders the real component on a throwaway scratch route in each state its code can reach (data, connection and Bot states), fed with product-shaped fixtures at the data boundary and flipped with a switcher, then keeps the page up while the user works and deletes it in one step on their word. A workbench, not a review. Stress scenarios are ng-break, design alternatives ng-variant, reviews ng-interface-review."
---

# Work through a component's states

## Scope

Inputs are one component, where it renders in production and where its data comes from. Output is a scratch route showing one instance of the real component, a switcher that flips a `__state` search param between every reachable state, and a hand-over with the URL, the state list and the switcher keys. The page stays up while the user works on the visuals and is removed in one step on their word.

It is a workbench, not a review: it owns no domain rules and issues no findings. Stacking hostile scenarios on one page for a single look is [ng-break](../ng-break/SKILL.md), exploring alternative designs is [ng-variant](../ng-variant/SKILL.md) and reviewing finished work is [ng-interface-review](../ng-interface-review/SKILL.md). It runs only on an explicit request.

## Procedure

1. Scope one component, such as the chat composer or a roster row. "The Bot page" spans several, so list them and ask which one. Restate what it shows, where it renders and where its data comes from.
2. Find the states in the code: the branches the component and its data hooks already have. Data states are loading, empty, error, one item, a typical set, a set long enough to scroll, partly resolved and stale while refetching. Bot states are the faces the shared reducer in `packages/core/src/chat.ts` and the token types produce (idle, listening, thinking, working, waiting, done, error, offline). Connection states are Hermes unreachable and a stream that drops. A state the code cannot reach is not a state: never add a branch to render one, and list a designed state the code lacks as missing.
3. Write the set down before building, named the way the product talks (`empty`, `waiting-for-you`) and grouped under headings by what changes. Combine kinds only where the code branches on the combination, and say which you dropped.
4. Build the page on a [scratch route](references/scratch-route.md) with one instance in a container as wide as production. The container, the fixtures and the switcher are everything it adds.
5. Feed each state at the data boundary without editing the component: props first, then the app's own seam. Web components read through TanStack Query hooks over `orpc`, so seed a `QueryClient` the scratch route owns, with refetching off, because refetches and event-stream updates otherwise replace the seed; drive chat states by dispatching events to the pure reducer. Where the only way in is editing the component, say so and ask before adding a seam. Hold loading and pending states still until the switcher moves.
6. Add the switcher from [the switcher spec](references/switcher.md): a grouped list beside the component, or a select above it where there is no room.
7. Confirm every state renders: load the page once in a browser already at hand on the maintainer's running dev server and flip through each one. A state showing real data or a blank region means broken plumbing; fix it before handing over. With no browser or no running server, say so and hand over the URL; never start the maintainer's servers unasked. Then hand over and stop.
8. After each visual change the user asks for, flip through every state again, since a fix for one state often breaks another, and check light and dark and both languages.
9. Remove the page and any seam the user approved only on their word, following "Removal" in the scratch route reference.

## References

- [Scratch route](references/scratch-route.md): where the route lives, fixture placement, the running-stack rules and removal. Read it before writing the page.
- [Switcher](references/switcher.md): behavior, structure, keys, placement and styling of the state switcher. Build it exactly.
- [Checks](references/checks.md): the detection table to run before handing over or removing the page.

## Failure handling

- If mock data never appears, look for a refetch, an event-stream update or a data boundary dropping the fixture, and fix the plumbing before handing over.
- If a state needs a session, a Hermes connection or a Bot the fixtures cannot express without editing the component, list it as unreachable from the page and ask before adding a seam.
- If the dev server is not running, do not start it; hand over the page, the state list and the URL with the confirmation step named as skipped.
- If the scoped validate hook refuses a harness file, follow the scratch route reference instead of suppressing the check.

## Completion

Every reachable state renders the real, untouched component with product-shaped fixture data, the switcher reaches each one by link and by key, missing and dropped states are named, and the hand-over says where the page runs and that neither it nor the regenerated route tree is to be committed. After removal, nothing of the page, its fixtures or its seams remains.

## Decisions

None owned.

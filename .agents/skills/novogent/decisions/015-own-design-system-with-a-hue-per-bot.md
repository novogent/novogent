# ADR-015: Novogent's own design system on tokens with one hue per Bot

> Status: Accepted
> Date: 2026-11-28
> Basis: The interface is plain and elegant: monochrome controls, a calm work tool with dense wide screens and the Bot faces unchanged, and every screen on the approved redesign of a grey ground, white cards and one lime highlight.
> Evidence: Source review

## Context

The product is Bot-centred: the home screen is a roster of Bots, each with its own chat and page, and a Bot's state shows in its face. Web, iOS, Android and desktop must look like one product, in light and dark, and agents write every screen, so the design rules must live in one place that code can enforce.

## Decision

- Novogent has its own design system, written in Novogent's words in the [design system](../references/web-ui/design-system.md) and [motion](../references/web-ui/motion.md) references. Component code is Novogent's own.
- `packages/tokens` is the single source of colour, surfaces, type sizes, spacing, radii, elevation and motion durations: CSS custom properties prefixed `--ng-*` for the web and the same values as TypeScript exports for React Native. Web and React Native use the same Tailwind theme (Uniwind on native).
- Screens are a cool grey ground with white cards on it, controls are the ink, white and greys in both themes, and the accent is the ink. One highlight, lime, marks where the person is and what waits for them: the current rail item, the counts of what waits, Give a task, today's work and the composer's microphone; it never fills a page or decorates. Other colour appears only where it means something: a Bot's face in its own colour, the company's tile at the head of the rail, the blue of keyboard focus and selection, and the status colours. A Bot's hue is stored or derived deterministically from its id from a palette of twelve; it colours the Bot's face and its swatch, never the screens around it.
- Two densities share one set of roles: a finger gets the phone's sizes and 44 px targets; a mouse on a window 900 px or wider gets the compact sizes of a work tool (32 px controls, 13 to 14 px text). From 900 px the frame around the page is black in both themes, drawn in the dark palette, and the page sits in a rounded island in its own theme; on the chat pages the list of Bots stands on the island's grey and the chat is a white panel beside it.
- Each Bot has a face drawn by Novogent: one head with two eyes, in its own colour, its hue or a skin, with a shape derived from its id until someone chooses, and state shown by its expression and its colour, with nothing drawn around it (idle, typing, listening, thinking, working, waiting, speaking, done, error, offline). `packages/avatar` owns the looks and the engine that animates them, and the engine loads after the page, which shows a still drawing until then. The state stays readable with reduced motion.
- Client code takes design values only from the tokens; the `design-token-bypass` validator refuses raw colour literals and palette classes outside the token owners.
- Phone first (375 to 430 px, 44 px targets), light and dark equal, Dynamic Type, VoiceOver and TalkBack supported, `prefers-reduced-motion` honored.

## Alternatives and consequences

| Option                                 | Benefit                                                           | Cost or reason not selected                                             |
| -------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Own design system on tokens (selected) | One look across platforms; enforceable; colour keeps its meaning. | Every primitive must be aligned and written by Novogent.                |
| Each Bot's hue tinting its screens     | Every chat looks like its Bot.                                    | With many Bots the product read as a toy and colour lost its meaning.   |
| Strict monochrome, white pages         | Nothing competes with the faces.                                  | Cards had no ground to stand on and the current place was hard to find. |
| A stock component kit's theme as is    | Fast start.                                                       | Generic look; no per-Bot colour; differs between web and native kits.   |
| Separate web and native design rules   | Platform freedom.                                                 | The platforms drift; two sets of rules for agents to follow.            |

## Implementation and evidence

[tokens.css](../../../../packages/tokens/src/tokens.css) and [index.ts](../../../../packages/tokens/src/index.ts) define the tokens, the two densities, the hue functions and the states, tested in `index.test.ts`; [globals.css](../../../../packages/ui/src/styles/globals.css) maps the shared primitives onto them; [bot-face.tsx](../../../../apps/web/src/components/bot-face.tsx) draws the face; [shell.tsx](../../../../apps/web/src/components/shell/shell.tsx) draws the black frame; the desktop shell paints its title bar in the frame's black. The native app does not use the tokens yet and `packages/ui-native` does not exist.

## Verification

A raw colour literal added to a client file fails `pnpm validate`. The `design-scale-bypass` validator refuses sizes, radii and shadows off the scales. `pnpm smoke --evidence` screenshots of the roster and chat in light and dark show grey grounds, white cards and lime only on the current place and the counts, with each Bot's face in its own colour and a readable face state, including with reduced motion. `pnpm --filter @novogent/tokens test` proves stable hues, and `pnpm --filter @novogent/avatar test` the looks.

## Revisit conditions

Revisit if the platform conventions (iOS Liquid Glass surfaces, Material 3 on Android) cannot be met from shared tokens, which would add platform tokens rather than replace this system.

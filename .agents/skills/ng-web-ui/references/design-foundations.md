# Design foundations

The [design system](design-system.md) says what each value means; this page names the utility or export that carries it. Every value below is defined once in [tokens.css](../../../../packages/tokens/src/tokens.css) or [tokens index.ts](../../../../packages/tokens/src/index.ts).

## Colour

| Need                                  | Web utility                                                                              | Token                                     |
| ------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------- |
| Page, raised and sunken surfaces      | `bg-bg`, `bg-elevated`, `bg-sunken`, `bg-elevated-hover`                                 | `--ng-bg`, `--ng-elevated`, `--ng-sunken` |
| A card (surface, `xl` corners, halo)  | `.card`                                                                                  | `--ng-elevated`, `--ng-shadow-card`       |
| The wide frame                        | `bg-frame`, `.scheme-dark`, `.scheme-page` for the open tab                              | `--ng-frame`                              |
| Text, secondary and tertiary text     | `text-ink`, `text-ink-2`, `text-ink-3`                                                   | `--ng-ink`, `--ng-ink-2`, `--ng-ink-3`    |
| Fills for rows, chips, pressed states | `bg-fill-1`, `bg-fill-2`, `bg-fill-3`                                                    | `--ng-fill-1..3`                          |
| Lines                                 | `border-line`, `border-line-strong`, `.hairline-b`, `.hairline-t`, `.separator-t`        | `--ng-line`, `--ng-line-strong`           |
| Glass bars and sheets, scrim          | `.glass`, `bg-scrim`                                                                     | `--ng-glass`, `--ng-scrim`                |
| A bar content scrolls under           | `.scroll-edge` with `data-scrolled`                                                      | `--ng-bg`                                 |
| Status                                | `text-danger`, `text-success`, `text-warning`, `text-info`                               | `--ng-{danger,success,warning,info}`      |
| Status washes (notices, danger hover) | `bg-danger-soft`, `bg-warning-soft`, `bg-success-soft`                                   | solid tints of the status hues            |
| The ink as a fill (primary, on state) | `bg-accent`, `hover:bg-accent-hover`, `text-accent-ink`, `bg-accent-soft`, `text-accent` | `--ng-accent*` (the ink)                  |
| Fields                                | `.field-surface`, `bg-field`, `border-field-line`                                        | `--ng-field*`, `--ng-shadow-field`        |
| Focus and selection                   | `outline-focus-ring`, `ring-focus-ring`, `bg-selection`                                  | `--ng-focus`, `--ng-selection`            |
| The person's message                  | `bg-bubble`                                                                              | `--ng-bubble`                             |

A Bot's or the company's colour never reaches a screen through a token: `BotFace` draws the face in it, `hueHex(hue)` paints a swatch and `CompanyLogoMark` the company's tile. A one-off mix is built from a token (`color-mix(in oklab, var(--ng-ink) 6%, transparent)`); a raw `oklch(...)`, hex value or palette class (`bg-neutral-500`) in client code fails the `design-token-bypass` validator, and a colour name of the replaced component scaffold (`bg-muted`, `text-muted-foreground`, `ring-ring`) fails the `design-scale-bypass` validator.

## Type

`text-caption`, `text-footnote`, `text-subhead`, `text-body`, `text-title` and `text-large`, each with its line height and tracking, at the touch sizes on phones and the compact sizes from 900 px with a mouse (the [design system](design-system.md) section 3 gives both); `compact:` styles a class for the compact density alone, and `h-control-sm|md|lg|field|row` with `size-control-sm|md` give the control heights of the density in force; `text-title` and `text-large` are also semibold. `tracking-code` spaces a code read letter by letter. `font-sans` is Inter Variable with system fallbacks; `font-mono` is the system monospace stack. JavaScript and React Native read the same scale from `type`.

## Radius and shadow

`rounded-sm` (6), `rounded-md` (8), `rounded-lg` (12), `rounded-xl` (16), `rounded-2xl` (20), `rounded-3xl` (24), `rounded-full` and `rounded-face` (the Bot face's 32 % squircle); JavaScript and React Native read the same steps from `radius`. `shadow-card` for cards (the `.card` utility carries it), `shadow-field` under fields and buttons, `shadow-float` for floating controls and `shadow-sheet` for sheets; `hairline-t` and `hairline-b` draw 1 px separators; `not-first:separator-t` separates a list card's rows, 16 px in from both edges. `scroll-fade-x` fades the edge of a sideways row where more lies beyond. Anything off these scales fails the `design-scale-bypass` validator.

## Motion

Curves: `ease-out`, `ease-sheet`, `ease-spring`. Animations: `animate-rise`, `animate-pop`, `animate-fade`, `animate-shimmer` and `.text-shimmer`. Press feedback: `pressable` (a 0.97 press and the colour transitions; the shared buttons carry it). Durations for JavaScript and React Native: `motion.duration` (press 90, fast 160, base 280, enter 400, sheet 300 ms) and `motion.ease`. `tokens.css` applies the reduced-motion rules globally; [motion](motion.md) defines the exceptions.

## Shared components

Controls come from `packages/ui`: `Button`, `IconButton` and their `buttonVariants` and `iconButtonVariants` for a link or a menu trigger that looks like one, `Switch`, `Segmented`, `Field` with `Input` and `Textarea`, `Spinner`, `Skeleton`, `Select`, `Popover` and the menus, which screens import through `apps/web/src/components/shell/menu.tsx`. Page parts live in `apps/web`: `Page` and `Section` (`components/page.tsx`), `ListGroup` and its rows (`components/settings/list.tsx`), and `ListSkeleton`, `LoadError`, `Notice` and `EmptyState` (`components/states.tsx`). The [design system](design-system.md) section 4.1 says what each is for.

## Icons

The web uses `lucide-react` from the catalog, decorative icons with `aria-hidden`, and icon-only controls with `aria-label` and `title`.

## React Native

Native screens use the same values through the `@novogent/tokens` exports and the shared Tailwind theme through Uniwind ([ng-mobile](../../ng-mobile/SKILL.md)). The native app does not depend on `@novogent/tokens` yet.

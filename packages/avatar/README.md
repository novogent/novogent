# @novogent/avatar

The Bot avatars, whole: what a look is made of, the still drawing every platform can show, and the
engine that brings a face to life in a browser. Novogent owns and develops this code; the part it
began from and its license are in [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md), and each
adapted file points there. The design, the states and where each way of drawing is used are in
[the Bot face](../../.agents/skills/novogent/references/web-ui/design-bot-face.md).

## Entries

| Import                     | Holds                                                                                         | Runs on                                     |
| -------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `@novogent/avatar`         | the look, its choices and defaults, the still drawing, Novogent's mark, the bitmap rasterizer | anything; it imports only `packages/tokens` |
| `@novogent/avatar/element` | the live face `<ng-avatar>`, the skins' painters, `pictureOf`                                 | a browser; load it with `import()`          |
| `@novogent/avatar/png`     | `rasterize`'s bitmap as a PNG                                                                 | Node                                        |

## The look

- `src/look.ts`: `AvatarLook`, everything a person chooses for a Bot, with its defaults
  (`plainLook`, `defaultAvatar` from a Bot's id) and the editor's helpers (`withShape`,
  `withSetting`, `randomLook`, `sameLook`). `wornLook` fills in the colours the Bot's hue decides.
  The API's `botAvatarSchema` takes its enums and defaults from this package.
- `src/shapes.ts`, `src/geometry.ts`: the 17 head shapes and the settings each one takes, with
  their ranges. The engine and the still drawing compute a head from the same functions.
- `src/skins.ts`: the 268 skin ids in their 22 series.
- `src/expressions.ts`: the 42 expressions in the editor's groups, what each of a Bot's states
  plays, and the voice looks, whose colours are in `src/voice-colors.ts`.
- `src/still.ts`: `stillFace(look, eyes)` gives a head, two eyes and an antenna as path data in a
  box of `AVATAR_BOX`, which web and native can both draw.
- `src/mark.ts`: Novogent's mark is a Bot: `NOVOGENT_FACE` (the plain head with the eyes of a
  finished task) and `MARK_PATHS`, its still face in a 64 box in absolute M, L, C and Z, which every
  SVG of the mark and the rasterizer draw. Its colours are `NOVOGENT_MARK` in `packages/tokens`.
- `src/raster.ts`: `rasterize` draws shapes and paths into a premultiplied BGRA bitmap;
  `markShapes` places the mark in it. The desktop shell draws its icons with it, and the icon
  scripts of the desktop and phone apps write theirs.

## The engine

`src/engine/` is plain JavaScript on SVG, typed by `index.d.ts`, with no dependency. `index.js`
joins the parts and registers the element. A caller needs five methods:

- `wear(look)` puts a whole look on; a part that did not change costs nothing.
- `enter(state)` moves to a state of the Bot's work (`moments.js`).
- `express(expression)` plays one expression over that state and goes back to it.
- `setVoiceLevel(level)` follows a voice while the face listens or speaks.
- `pictureOf(look)` paints one still picture, for small faces that would not be worth a live one.

The skins' painters, 3D and the voice colours are chunks of their own that load on first use.

## Eyes on a device

[embedded/](embedded/README.md) is a C++ library that plays the same expressions, eyes only, on a
microcontroller's display. No product screen uses it. Its movements are sampled from the engine
above by `pnpm --filter @novogent/avatar motion:embedded`.

## Adding to it

- A shape: its id and settings in `src/shapes.ts`, and its words under `shapes` and `settings`.
- A skin: its painter in `src/engine/skins/`, its id in `src/skins.ts`, and its name under `skins`.
- An expression: its drawing in `src/engine/`, its id in `src/expressions.ts`, and its name under
  `plays`.

The words are in `packages/i18n/src/locales/<language>/avatar.ts`, in Turkish and English.
`pnpm --filter @novogent/avatar test` checks the looks, the shapes' settings and the still drawing;
`tooling/e2e/specs/smoke/avatar.spec.ts` runs every shape, skin and expression in a browser.

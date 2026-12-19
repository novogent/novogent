# @novogent/avatar

The Bot avatars: a soft body with two eyes and what the Bot wears for its trade. The design and
the states are in section 6 of the
[design system](../../.agents/skills/ng-web-ui/references/design-system.md).

- `src/parts.ts`: the part ids (`AVATAR_BODIES`, `AVATAR_EYES`, `AVATAR_HEADWEAR`,
  `AVATAR_FACEWEAR`, `AVATAR_NECKWEAR`), the look a Bot gets from its id (`defaultAvatar`), the
  editor's helpers (`withPart`, `randomLook`, `sameLook`). The API's `botAvatarSchema` takes its
  enums from here.
- `src/bodies.ts`: the 12 body silhouettes. Each body names the height of its hat band, eyes, sides
  and collar line; `bodyOf` measures the body's width there from its outline (`src/outline.ts`), so
  a body path is written with absolute `M`, `L`, `C`, `Q` and `Z` only.
- `src/eyes.ts`, `src/wear.ts`: the eye styles and the worn parts. A part is placed and scaled from
  the body's anchors, so every part fits every body; hats are drawn around their band and shrink to
  stay inside the state ring.
- `src/draw.ts`: `drawAvatar(parts, expression)` gives the drawing back to front as path data in a
  100 by 100 box, with the paints named (`body`, `eye`, `ink`, `gold`, …). `avatarPaints` in
  `packages/tokens` colours them; a renderer only draws paths, which web and native both can.

- `src/raster.ts`: `rasterize` draws shapes and paths into a premultiplied BGRA bitmap, for the
  places that need pixels rather than an SVG; `markShapes` places Novogent's mark (`NOVOGENT_MARK`
  in `packages/tokens`) in it. The desktop shell draws its icons with it at runtime, and the desktop
  and phone apps' icon scripts write their icon files with it through `@novogent/avatar/png`
  (`src/png.ts`), which encodes a bitmap as a PNG on Node.

The main entry imports no platform code; only `@novogent/avatar/png` uses Node.
`pnpm --filter @novogent/avatar test` checks that every part
draws on every body in plain numbers and that each body's anchors lie inside it.

To add a part, add its id to the list in `src/parts.ts`, its drawing in `src/eyes.ts` or
`src/wear.ts`, and its Turkish and English name under `botEditor.parts` in `packages/i18n`.

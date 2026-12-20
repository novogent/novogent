# Design: the Bot face

How a Bot is drawn and what each state looks like. Section numbers are those of the [design system](design-system.md), whose colour, type and layout rules apply here.

## 6. The Bot face

Each Bot has a face: a soft body with two eyes, dressed for its trade (a chef's hat, a headset, round glasses, a bow tie). [packages/avatar](../../../../../packages/avatar/README.md) draws it from parts: one of 12 bodies, one of 10 eye styles, and up to three worn parts, one on the head (18), one on the face (5) and one at the neck (7). Each body measures where its eyes, hat band, sides and collar line sit, and every part places and scales itself on those anchors, so any part fits any body. The drawing is path data in a 100 by 100 box that web and native draw alike.

**Colour:** a Bot wears a colour of its own, any `#rrggbb`, or else its hue: `oklch(0.68 0.16 hue)`, yellows lifted toward 0.78 so they read gold. `avatarPaints` in `packages/tokens` colours every part from it. The eyes turn light on a body darker than L 0.52; a worn part that would vanish into the body takes its second colour (a gold hard hat turns copper on a yellow body); the accent (`pop`) is the body's opposite hue. A light part gets a hairline in the light theme and a dark part in the dark theme (`--ng-face-edge-light`, `--ng-face-edge-dark`). `error` halves the chroma; `offline` is grey. A colour of its own also moves the Bot's hue to the nearest one, so a swatch shows it checked; a grey keeps the hue it had.

**What a person chooses** (Bot editor): the body, the eyes, what it wears on its head, face and neck, and its colour, or a picture of its own instead of the drawing. A Bot made without a look gets a body and one of the six calm eye styles from its id, with nothing worn, and Novogent saves that look with it; a template starts dressed for its trade. The same Bot looks the same everywhere.

**Picture:** a picture is the Hermes profile's own avatar, so every Hermes app shows the same one. The editor cuts it square from the middle and sends it 256 px on a side (`BOT_PICTURE`), which also drops whatever the file carried besides its pixels. The face shows it as a circle inside the state ring (88% of the face, a `--ng-line` hairline, `--ng-fill-2` while it loads). A picture has no eyes to pose: the ring carries `working` and `waiting`, `error` halves its saturation and `offline` turns it grey, and the other states leave it still. While a Bot wears a picture the editor hides the parts; removing the picture brings the drawn look back unchanged. A picture that does not load falls back to the drawing.

**States**

| State | Face | Ring | Words (tr / en) |
| --- | --- | --- | --- |
| `idle` | breathes and blinks | none | Boşta / Idle |
| `listening` | eyes look down toward the composer | none | Dinliyor / Listening |
| `thinking` | eyes look up and aside, the body sways | none | Düşünüyor / Thinking |
| `working` | intent brows; see below | none (a picture: accent ring sweeps, 1.2 s) | Çalışıyor / Working |
| `waiting` | eyes glance from side to side | amber (`warning`) ring pulses (2.4 s) | Seni bekliyor / Waiting |
| `done` | happy eyes, a hop | none | Bitti / Done |
| `error` | worried brows, one shake, colour muted | none | Bir sorun var / Something's wrong |
| `offline` | eyes closed, still, grey | none | Çevrimdışı / Offline |

**Working** has no ring on a drawn face: the face shows the work itself, on one 7.2 s loop. Its brows sit low, their inner ends dipped a little (`intent`), and its eyes rest down and aside on the work while the body nods. Then it glances right and leans that way, looks up and aside with its brows raised, blinks on the way back, narrows its eyes on the work with its brows lowered, and glances left. The eyes travel at most 3.4 units of the 100 box, which keeps them inside the narrowest body. A picture has no eyes, so it keeps the accent ring.

State is never only motion: the eyes, the brows, the colour and the ring keep it readable with reduced motion, where the face holds still and its eyes stop following the pointer. A working face then rests with its eyes on the work under its intent brows.

**Sizes:** 18 (live work line), 24 (speaker names in a chat and a group), 28 (cards), 40 (sidebar rows), 48 (phone roster rows), 34 (chat header), 96 (empty chat), 104 (Bot page). Never under 18. Under 24 px the face holds one pose and the ring drops; from 96 px its eyes follow the pointer. Pickers that show many faces at once hold one pose at any size.

**Drawing:** a drawn face is inline SVG in the first paint; only a picture loads later. Worn parts that wrap the body (a headband, a scarf, a strap) are clipped to its silhouette.

**Accessibility:** `aria-hidden` next to a printed name; `role="img"` with "{name}, {state}" when it is the only name on screen.

**Where state comes from** (shared reducer in `packages/core`):

| Event | State |
| --- | --- |
| user sends | `thinking` |
| turn starts, thinking text streams | `thinking` |
| reply text streams, a tool runs | `working` |
| an approval or question is pending | `waiting` |
| a routine run, a task, its turn in a group, a chat in another app | `working` (never `waiting`: only the Bot Chat's questions are the person's) |
| turn completes | `done` for 1.6 s, then idle |
| turn fails, session error | `error` |
| the server cannot reach Hermes | `offline` |

While the user types, the chat header face shows `listening` (only when otherwise idle).

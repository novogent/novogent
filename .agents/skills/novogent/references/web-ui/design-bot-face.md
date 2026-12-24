# Design: the Bot face

How a Bot is drawn and what each state looks like. Section numbers are those of the [design system](design-system.md), whose colour, type and layout rules apply here.

## 6. The Bot face

Each Bot has a face: one head with two eyes that moves as it works. [packages/avatar](../../../../../packages/avatar/README.md) owns the whole of it: the look, the words for its parts and the engine that animates it.

**A look** is what a person chooses for a Bot, and everything in it is saved with the Bot (`botAvatarSchema`):

| Part | Choices |
| --- | --- |
| Head | 17 shapes, each with its own settings (petals, sides, roundness, ears, horns and so on), in 3D or flat; a new Bot's is in 3D unless someone chooses flat |
| Cover | one colour (the Bot's hue, or any `#rrggbb` of its own), or one of 268 skins in 22 series |
| Eyes | their colour (automatic, see-through or its own), round or sharp lids, height and size; some skins are drawn with their own eyes and take no eye colour |
| Antenna | on every shape: shown or not, its size and its bounce; a head that reaches higher than the plain one comes down a little to make room for the ball |
| Expressions | 42 expressions; each of the ten states can play another one than its usual |
| Habits | looking around, following the pointer, how it takes a touch (petting, a squeeze, a tug on the antenna), when it falls asleep and what wakes it |
| Voice | the colours that flow around it in a call: one of 8, or none |

**Colour:** a plain head is the Bot's own colour or its hue: `oklch(0.68 0.16 hue)`, yellows lifted toward 0.78 so they read gold. `headPaint` picks white eyes on a head darker than L 0.75 and near-black ones on a lighter head. A light head gets a hairline in the light theme and a dark one in the dark theme (`--ng-face-edge-light`, `--ng-face-edge-dark`). `error` halves the saturation and `offline` is grey. A colour of its own or a skin also moves the Bot's hue to the nearest one, for the places that show only the hue; a grey keeps the hue it had.

**A Bot nobody dressed** gets a shape from its id, in its hue, and Novogent saves that look with it. A template brings a look of its own. The same Bot looks the same everywhere.

**Picture:** a picture is the Hermes profile's own avatar, so every Hermes app shows the same one. The editor cuts it square from the middle and sends it 256 px on a side (`BOT_PICTURE`), which also drops whatever the file carried besides its pixels. The face shows it as a circle as large as the face (`--ng-fill-2` while it loads). A picture has no eyes to pose: `error` halves its saturation, `offline` turns it grey, and the words or the presence dot beside it say the other states. While a Bot wears a picture its drawn look is kept, can still be edited and comes back when the picture is removed. A picture that does not load falls back to the drawing.

**Nothing around it:** a face has no ring, border, disc or shadow of its own, and no screen adds one, so a Bot looks the same everywhere. The hairline above is the one exception, for a head the page's ground would swallow. Faces in a row overlap without a cut-out between them (`FaceRow`), and a mark about the Bot (the presence dot, the unread mark, a platform's badge) sits on a corner of the face.

**States**

| State       | Usual expression                              | Words (tr / en)                   |
| ----------- | --------------------------------------------- | --------------------------------- |
| `idle`      | rests: breathes, blinks, looks around         | Boşta / Idle                      |
| `typing`    | reads along while the person writes (`input`) | Yazdığını okuyor / Reading along  |
| `listening` | one eye that moves with the voice, in a call  | Dinliyor / Listening              |
| `thinking`  | looks up one way, then the other (`think`)    | Düşünüyor / Thinking              |
| `working`   | the eyes run as a wave (`waiting-wave`)       | Çalışıyor / Working               |
| `waiting`   | asks with pleading eyes (`puppy-eyes`)        | Seni bekliyor / Waiting           |
| `speaking`  | moves with its own voice, in a call           | Konuşuyor / Speaking              |
| `done`      | success, once, to its end                     | Bitti / Done                      |
| `error`     | failure, once, to its end; colour muted       | Bir sorun var / Something's wrong |
| `offline`   | asleep, grey                                  | Çevrimdışı / Offline              |

A loop is left only where its motion is back at its start, an expression that ends while its state goes on comes back after six seconds, and thinking between listening and speaking grows out of the listening eye. In the chat header the face also answers a reaction the person gives a message: each of the quick ones has an expression, any other gets a wink (`reactionExpression` in `packages/core`).

State is never only motion. With reduced motion the engine holds one pose per expression, and the eyes, the colour and the printed words keep the state readable.

**How it is drawn:** [bot-face.tsx](../../../../../apps/web/src/components/bot-face.tsx) draws a face three ways and changes between them without a jump.

| Way | When | What it needs |
| --- | --- | --- |
| Inline SVG from `stillFace` | first paint, and at rest under 64 px | nothing to load |
| One painted picture | a skin at rest under 64 px | the engine paints each look once, and every face of that look shares it |
| The live engine (`<ng-avatar>`) | from 64 px and on the one face a screen is about (`featured`: a chat's header), and from 24 px while there is a state or an expression to show, then 4 s more | the engine, and main-thread time for as long as it moves |

3D shows from 40 px, and a 3D head is drawn again only when something on it moves by a quarter of a CSS pixel. From 96 px the face follows the pointer and can be touched. The engine is a chunk of its own that no page waits for: without it the drawing stays, in the Bot's plain colour. Forty live faces at 40 px took 10 % of the main thread plain and flat, 34 % in a skin and 3D, so a list never keeps its resting rows live. On an M4 Pro one working face at 44 px costs at most 1.3 times as much main-thread time in 3D as flat, and twenty at once at most 2.3 times.

**Sizes:** 18 (live work line), 24 (speaker names in a chat and a group), 28 (cards), 40 (sidebar rows), 48 (phone roster rows), 44 and 40 (chat header, wide and phone), 96 (empty chat), 104 (Bot page), 128 (call), 132 (editor). Never under 18. Under 24 px the face holds one pose. Pickers that show many faces at once hold one pose at any size (`still`).

**Editing:** the editor's face and its "Edit the look" button open one drawer ([avatar-editor](../../../../../apps/web/src/components/avatar-editor/drawer.tsx)): a sheet from the bottom on a phone, a panel 448 px wide at the end edge from 900 px. The live face stays at the top and shows every change. Under it five tabs, one open at a time: Shape, Skin, Face, Expressions and Behaviour, each a few white cards. Undo goes back to the look the drawer opened with and Shuffle draws another one that keeps the Bot's colour, its depth (3D or flat), expressions and habits. On a Bot that exists the button at the foot saves; on a new one it only closes, because the form makes the Bot. The drawer, its words (a catalogue of their own, `packages/i18n/src/locales/<language>/avatar.ts`) and the engine load when it first opens.

**On the phone:** the engine draws with the DOM, so the phone runs it in a web view: one for each live face, from 64 px or `featured`. A smaller face is the still drawing whatever its state. One hidden web view at the app's root paints each skin once, and every small face of that look shows the picture.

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

Two states belong to one screen: the chat header shows `typing` while the person writes (only when otherwise idle), and a call shows `listening` and `speaking` with the voice's loudness.

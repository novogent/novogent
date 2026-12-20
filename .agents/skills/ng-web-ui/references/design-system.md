# Novogent design

The design system every Novogent client follows: web, iOS, Android and desktop. Tokens live in
`packages/tokens`; this file says what they mean and how screens use them. Motion has its own file:
[motion](motion.md).

## 1. Stance

- **Calm, precise, alive.** If something can be removed, remove it.
- **One thing per screen.** Each screen has one obvious action. Secondary actions live in sheets.
- **Alive, not busy.** Motion carries meaning: a Bot's face shows what it is doing; new text rises in.
- **Human words.** No backend vocabulary on main screens (see 8).
- **Phone first, desktop great.** Design at 375–430 px first, at the phone's sizes. From 900 px with
  a mouse the app gets the wide frame (section 5) and the dense sizes of a work tool: 32 px controls
  and 13 to 14 px text, so a wide window holds a working day's worth of rows.
- **Light and dark are equal.** Semantic tokens only; never a hard-coded grey.
- **Grey ground, white cards, one lime highlight.** Pages are a cool grey ground with white cards
  on it; controls are the ink, white and greys. One highlight, lime (`highlight`), marks where the
  person is and what is theirs: the current rail item, a count of what waits for them, Give a
  task, today's work and the composer's microphone; it is never a page fill or a
  decoration. Other colour appears only where it carries
  meaning: a Bot's face in its own colour, a mention's name in its Bot's, the company's tile, the
  blue of keyboard focus and selection, and the status colours (`danger`, `success`, `warning`,
  `info`). A screen never takes a Bot's colour: no tinted buttons, washes or glows. The Novogent mark's ball takes the lime and
  the mark appears at the head of the rail, in the header and on sign-in.
- **What a Bot sends takes every colour.** The rules above are the app's own: its frame, pages and
  controls. Inside a message, the content a Bot made (a chart, a diagram, a widget, a picture) is
  coloured as its data needs, with as many hues as it has series, shares or states; the data
  palette (`data-1` to `data-8`) gives it hues that read in both themes, and a widget may bring its
  own. The bubble, cards and controls around that content stay the app's.
- **The Novogent mark** is a Bot with an antenna: a soft body with two eyes cut out, in the ink of
  the ground it stands on, and the antenna's ball in the highlight's lime (`--ng-mark`): the lime
  itself on a dark ground, and on a light one the lime darkened to 3:1 on white
  (`oklch(0.64 0.17 126)`), where the lime itself fades. The app icon is the whole mark, ball
  included, in `highlight-ink` on a rounded `highlight` tile. One drawing, `NOVOGENT_MARK` in
  `packages/tokens` (with `APP_ICON` for the tile), serves every place: `NovogentMark` on the web,
  the desktop shell's icons and address page, the icons in `apps/web/public` (`logo.svg`, and
  `app-icon.svg`, from which the PWA icons and the tab icon are generated) and the phone app's
  icons in `apps/native/assets/images`, which `pnpm --filter native icon` writes.

## 2. Colour

### 2.1 Neutrals

Dark follows the system unless the user picks a theme (`html[data-theme=light|dark]`). The dark block
is declared twice with the same values: under `prefers-color-scheme: dark` scoped to
`:root:not([data-theme=light])`, and under `[data-theme=dark]`. The neutrals lean a hair toward
violet (hue 286, chroma under 0.01), so the grey reads cool beside the lime.

| Token                 | Light                           | Dark                                 | Use                                                                   |
| --------------------- | ------------------------------- | ------------------------------------ | --------------------------------------------------------------------- |
| `bg`                  | `oklch(0.951 0.004 301)`        | `oklch(0.155 0.004 286)`             | the grey ground of a page, `theme-color`                              |
| `elevated`            | `oklch(1 0 0)`                  | `oklch(0.224 0.008 286)`             | cards, sheets, menus                                                  |
| `elevated-hover`      | `elevated` 5 % to `ink`         | the same                             | a pressable card under the pointer                                    |
| `sunken`              | `oklch(0.968 0.003 286)`        | `oklch(0.18 0.005 286)`              | wells: code, command previews                                         |
| `panel`, `panel-card` | white, `oklch(0.968 0.003 286)` | `elevated`, `oklch(0.271 0.009 286)` | a white panel inside the ground (`.scheme-panel`) and the cards on it |
| `frame`               | `oklch(0.179 0.006 286)`        | the same                             | the wide frame around the page                                        |
| `plate`               | `frame`                         | `oklch(0.296 0.011 286)`             | the ink plate a summary or waiting decision leads with                |
| `highlight`           | `oklch(0.913 0.185 118)`        | the same                             | lime: the current rail item, counts, Give a task                      |
| `highlight-ink`       | `oklch(0.179 0.006 286)`        | the same                             | words and icons on `highlight`                                        |
| `ink`                 | `oklch(0.179 0.006 286)`        | `oklch(0.965 0.003 286)`             | primary text                                                          |
| `ink-2`               | `ink` at 70 %                   | `ink` at 68 %                        | secondary text (≥ 4.5:1 on bg)                                        |
| `ink-3`               | `ink` at 62 %                   | `ink` at 56 %                        | tertiary text, placeholders, times                                    |
| `fill-1`              | `ink` at 4 %                    | `ink` at 5 %                         | a reply card, quiet chips, hovered rows                               |
| `fill-2`              | `ink` at 7 %                    | `ink` at 9 %                         | pressed rows, a segmented track                                       |
| `fill-3`              | `ink` at 11 %                   | `ink` at 14 %                        | the current rail item, a switch that is off                           |
| `line`                | `ink` at 10 %                   | `ink` at 12 %                        | hairlines                                                             |
| `line-strong`         | `ink` at 15 %                   | `ink` at 18 %                        | separators and strong edges                                           |
| `field`               | `oklch(1 0 0)`                  | `oklch(0.18 0 0)`                    | a field's ground                                                      |
| `field-line`          | `oklch(0.885 0 0)`              | `oklch(0.5 0 0)`                     | a field's edge (3:1 on its ground)                                    |
| `bubble`              | `ink`                           | `ink`                                | the person's own message, `accent-ink` words                          |
| `glass`               | `bg` at 76 %                    | `bg` at 76 %                         | floating bars (blur 20 px, sat 170%)                                  |
| `scrim`               | `ink` at 34 %                   | black at 55 %                        | behind sheets                                                         |
| `focus-ring`          | `oklch(0.504 0.199 259)`        | `oklch(0.7 0.158 259)`               | keyboard focus, a focused field's edge                                |
| `selection`           | `oklch(0.9 0.05 255)`           | `oklch(0.35 0.07 255)`               | selected text, a selection box                                        |
| `danger`              | `oklch(0.53 0.21 25)`           | `oklch(0.68 0.18 25)`                | errors, destructive actions                                           |
| `danger-ink`          | white                           | `bg` dark                            | words on a solid `danger` fill                                        |
| `success`             | `oklch(0.5 0.13 150)`           | `oklch(0.72 0.14 150)`               | live dots, done marks                                                 |
| `warning`             | `oklch(0.54 0.15 65)`           | `oklch(0.81 0.14 75)`                | warnings, "waiting for you"                                           |
| `info`                | `oklch(0.504 0.199 259)`        | `oklch(0.7 0.158 259)`               | an update waiting to install                                          |
| `*-soft`              | solid tints at L 0.955          | solid tints at L 0.27                | a status notice or pill's ground                                      |
| `code-keyword`        | `oklch(0.5 0.17 300)`           | `oklch(0.78 0.13 300)`               | code in replies: keywords                                             |
| `code-string`         | `oklch(0.5 0.13 150)`           | `oklch(0.8 0.13 150)`                | code: strings                                                         |
| `code-number`         | `oklch(0.52 0.13 55)`           | `oklch(0.8 0.12 65)`                 | code: numbers and literals                                            |
| `code-name`           | `oklch(0.5 0.12 250)`           | `oklch(0.78 0.1 250)`                | code: function and section names                                      |
| `code-type`           | `oklch(0.5 0.085 200)`          | `oklch(0.8 0.1 200)`                 | code: types and built-ins                                             |
| `data-1` to `data-8`  | eight hues, L 0.56 to 0.64      | the same hues, L 0.7 to 0.82         | a Bot's content: chart series and slices, widget data                 |

The `code-*` colours are only for highlighted code on `sunken`, where each measures at least 4.7:1 (light) and 9.6:1 (dark); comments use `ink-2`, a diff's added and removed lines `success` and `danger`.

The `data-*` colours are for the content of a Bot's message, never the app's own controls: Mermaid charts draw their slices and series in them, in order, and a live widget's frame hands them to the page as `--chart-1` to `--chart-8`. Each measures at least 3:1 on `sunken` and `elevated` in both themes, the contrast a chart's marks need; a label on a filled slice takes the ink that reads on it (`inkOn`).

The accent tokens are the ink: `accent` fills a primary button, a switch that is on, a checked
box, the current phone tab and a chosen filter pill, with `accent-ink` (white in light, the dark
ink in dark) on it; `accent-hover` is the accent mixed
14 % toward `bg`; `accent-soft` is `ink` at 7 % (12 % dark), a quiet selected ground. Text on a
`*-soft` status tint is `ink`; the status colour there is for the icon.

Base rules: selection uses `selection`; `:focus-visible` is a 2 px `focus-ring` outline offset
2 px; `touch-action: manipulation`; no tap highlight; `overscroll-behavior: none`; thin `fill-3`
scrollbars. The app's own words (the rail, rows, buttons, labels, titles, menus) take no text
selection, as in a native app; what a person may copy does: text fields, `code`, `pre`, `kbd`,
`samp` and `output`, and what its owner marks `select-text`: a reply's Markdown, a person's
message, a file's content, and the long words a person or a Bot wrote on a page (a card's
instructions and comments, a routine's instruction and runs, an ask's question, a decision's
reasons, a skill, a template, a memory) and the values a person pastes elsewhere (an address, a
folder, a profile's facts, a commit). A new block of such words is marked the same way.

**Schemes.** `.scheme-dark` gives a subtree the dark palette in either theme; the wide frame wears
it, because it is black in both. `.scheme-light` gives it the light one, for the drawing of a Bot's
page that is measured in both themes whichever the person uses. `.scheme-page` gives a subtree
inside the frame the page's own palette back, for the open tab that joins the page.
`.scheme-panel` turns a subtree into a white
panel inside the grey ground: its `bg` becomes `panel` and its cards `panel-card`, so a Bot chat
beside the list reads as white with grey bubbles while a phone's chat stays grey with white ones. `.on-light` and `.on-dark` set the ink for a
surface of a colour of its own (the company tile).

### 2.2 Bot and company colours

Every Bot owns a hue angle (0–360) or a colour of the owner's own, and so does the company. The
colour is the Bot's identity and shows only in its face (section 6), in the swatches that pick
it and in a mention of it; the company's shows only in its tile at the head of the rail and in the desktop company
switcher, with its logo on it once there is one. `hueHex(hue)` gives the swatch colour of a palette
hue, the same colour the face's body takes.

**Palette** (`packages/tokens`): `265, 240, 215, 190, 165, 140, 95, 65, 40, 15, 345, 300`. The main
Bot defaults to 265. A Bot without a stored hue gets `palette[fnv1a(id) % 12]`, so the same Bot has
the same colour on every device.

### 2.3 Surfaces

Back to front: `frame` (wide only) → `bg` (the page's grey ground) → `card` → `elevated` (sheets,
menus) → `glass` (the tab bar, floating controls, toasts) → `scrim` + sheet. A card is white `elevated` on the grey
ground with `3xl` corners and a 4 % edge that keeps it on a white sheet (the `card` utility;
forced-colours mode gives it a border). Inside a card, tiles and wells are `fill-1` or `fill-2`
with `xl` corners. The person's own message is the `bubble` utility: the ink as its ground and the
accent's words, a mention in it taking the other theme's lightness. Grouped lists, empty states,
failures and the panels of settings and company pages are cards. A pressable card turns
`elevated-hover` under the pointer. Separators inside a card are 1 px `line` hairlines. A bar
content scrolls under (a page's, the phone chat's) is transparent at rest and, once content is under
it, takes its scheme's ground and fades 24 px into the content below, as the composer's dock does
over the chat's end: no plate edge and no hairline (`scroll-edge` with `data-scrolled`, 300 ms).
Write `-webkit-backdrop-filter` before `backdrop-filter`. A row that scrolls sideways with
its scrollbar hidden (the Files places, the chat's chips) fades 24 px at the edge where more lies beyond,
and not at all when it fits (`scroll-fade-x`).

### 2.4 Controls that open

Every list, menu, panel, date and time a person opens is a Novogent component on `elevated`: 12 px
radius (`rounded-lg`), `shadow-float` (which draws its edge), 4 px padding and `control-row` rows
(44 px by touch, 32 px with a mouse) with 8 px corners that turn `fill-2` when highlighted, with a
check on the chosen one. The browser's `<select>` list and
its date and time pickers never appear: they draw in the system's colours, outside both themes, and
differ in every browser (the `native-picker` validator).

| Job                            | Component                                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| One value from a list          | `Select` (`@novogent/ui/components/select`)                                                    |
| An action from a list          | `DropdownMenu` with `MenuContent` and `MenuItem` from `apps/web/src/components/shell/menu.tsx` |
| A right click or a held finger | The same `DropdownMenu` the item's "…" button opens, opened by the click or the hold           |
| A panel beside its trigger     | `Popover` (`@novogent/ui/components/popover`)                                                  |
| A day                          | `DateField` (`apps/web/src/components/date-field.tsx`)                                         |
| A time of day, to any minute   | `TimeField` (`apps/web/src/components/time-field.tsx`)                                         |

A `Select` of eight or more choices opens with a search field over its list that narrows it by
label and detail, ignoring case and accents; a shorter list jumps to the letters typed. A choice
may carry a 24 px picture and a quieter second line: a Bot is chosen by its face, its name and what
it is for (`useBotOptions` in `apps/web/src/components/bot-options.tsx`), and the trigger shows the
chosen face. A `bare` trigger drops the field's look for a choice drawn as a pill or a name in a
line, such as the card's assignee. A control never rounds or narrows what a person can pick to stay
simple: a time is any minute, not every 15 minutes. When no component fits, build one in `packages/ui` on its Base UI part, styled
from the tokens. A popup that can open inside a sheet takes the `container` from
`useDialogContainer` (`@novogent/ui/hooks/use-dialog-container`), because a modal `<dialog>` makes a
popup portaled to `body` inert. The file chooser and the colour picker open system dialogs with no
in-page counterpart and stay.

## 3. Type

- **Font:** Inter Variable; fallback `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui,
  sans-serif`. Page and sheet titles are Roundo Variable (`font-heading`), set once by `Page` and
  `Sheet`; Roundo has no ₺, which Inter draws. Mono: `ui-monospace, "SF Mono", "JetBrains Mono",
  Menlo, monospace`.
- **Two weights:** 400 and 500. `font-semibold` resolves to 500, so a screen never draws heavier.
- Antialiased; body tracking −0.011em; features `cv11, ss01`.

Each role has two sizes. Touch is the phone's scale; compact applies from 900 px with a fine
pointer (`@media (min-width: 900px) and (pointer: fine)`, the `compact:` variant in classes).

| Token      | Touch size / line | Compact size / line | Use                                 |
| ---------- | ----------------- | ------------------- | ----------------------------------- |
| `caption`  | 12 / 16           | 11 / 14             | times, chips, footers               |
| `footnote` | 13 / 18           | 12 / 16             | compact subtitles, section titles   |
| `subhead`  | 15 / 20           | 13 / 20             | row subtitles, labels, buttons      |
| `body`     | 16 / 24           | 14 / 20             | rows, messages, inputs              |
| `title`    | 18 / 24           | 15 / 22             | card titles                         |
| `headline` | 22 / 28           | 22 / 28             | sheet, dialog and detail titles     |
| `large`    | 28 / 34           | 28 / 34             | page titles                         |
| `figure`   | 40 / 44           | 40 / 44             | the one figure a summary leads with |
| `tab`      | 10 / 14           | 10 / 14             | the phone's tab names               |

Each role carries its tracking, so a screen never sets letter spacing: −0.003em for `footnote`,
−0.009em for `subhead`, −0.011em for `body`, −0.015em for `title` and −0.02em for `headline` and `large`;
`title`, `headline` and `large` are medium; `figure` is regular at −0.03em. A code read letter by letter (a pairing code) takes `tracking-code`.
Buttons are medium. Assistant prose is `body` with line height 1.6. A field's text stays at least 16 px under a finger, which stops iOS zooming. A
text-size setting scales the root font size (0.9, 1, 1.1, 1.2, 1.3); everything is in rem. Only
these eight roles exist in client code: the `design-scale-bypass` validator refuses `text-sm`,
`text-[13px]` and arbitrary tracking.

## 4. Space, radius, shadow

- **Spacing:** 4 px scale. On a phone the cards stand 16 px from the screen's edges and the words
  over them (the title, a section heading, a list's label) 20 px. Reading column `max-width: 46rem` with 16 px
  padding on phones and 24 px from 640 px.
- **Control heights** (`h-control-*`, `size-control-*`): touch `sm` 32, `md` 44, `lg` 50, a field
  44 and a menu row 44 px; compact `sm` 28, `md` 32, `lg` 36, a field 32 and a menu row 32 px.
- **Thread rhythm:** 24 px between exchanges, 16 px between a message and its reply, 12 px between
  blocks of one reply.
- **Radii:** `sm` 6, `md` 8, `lg` 12, `xl` 16, `2xl` 20, `3xl` 24, `full`, and `face` (32 %, the
  Bot face's squircle). A chip, a key cap or a menu row is `sm` or `md`, a field, a menu and a
  popover `lg`, a tile inside a card `xl`, the composer and a white panel inside the ground `2xl`,
  a card, a list group, the page's island and a sheet `3xl`; buttons, pills, rail items and tabs are
  `full`. The person's bubble is `2xl` with an `sm` corner at the bottom end. A surface
  inside another is concentric: outer radius = inner radius + the padding between them (a `p-1`
  menu of `lg` holds `md` rows).
- **Shadows:** `card` (a card's faint edge), `field` (a 1 px drop under a field or a button),
  `float` (menus, popovers, the composer, a switch's thumb) and `sheet`. Each draws its own edge, so
  a shadowed surface takes no ring. A separator is a hairline (`hairline-t`, `hairline-b`); between a
  list card's rows it is `separator-t`, 16 px in from both edges. An outline is a `line-strong` ring,
  keyboard focus a 2 px `focus-ring` outline.
- **Off the scale:** an arbitrary radius, text size, tracking or shadow fails the
  `design-scale-bypass` validator; add a step to `packages/tokens` with its meaning here instead.

### 4.1 Shared controls and page parts

Every screen draws these from one owner, so a button or a page header looks the same everywhere.

| Part                            | Owner                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------ |
| A button with words             | `Button` / `buttonVariants` (`@novogent/ui/components/button`)                             |
| A round button holding one icon | `IconButton` / `iconButtonVariants` (same file), with `label` as name and tooltip          |
| A page's main action            | `MainAction`, or `mainActionClass` and `MainActionIcon` on a link (same file)              |
| A count of what waits           | `CountPill` and `CountBadge` (`apps/web/src/components/shell/chats-badge.tsx`)             |
| A message's bubble              | `PersonBubble` and `botBubble` (`apps/web/src/components/chat/bubbles.tsx`)                |
| On or off                       | `Switch` (`@novogent/ui/components/switch`)                                                |
| One of two to four choices      | `Segmented` (`@novogent/ui/components/segmented`), the ink pill; `look="view"` raised      |
| Filters over a list             | `FilterPills` (`@novogent/ui/components/filter-pills`), ink when chosen; `surface="card"`  |
| A labelled field                | `Field`, `Input`, `Textarea` (`@novogent/ui/components/field`)                             |
| A search over a list            | `SearchField` (`@novogent/ui/components/search-field`), the white pill; Escape clears it   |
| A page: bar, large title, intro | `Page` and `Section` (`apps/web/src/components/page.tsx`)                                  |
| A grouped list                  | `ListGroup`, its rows and `Tile` (`apps/web/src/components/settings/list.tsx`)             |
| Loading, failure, notice, empty | `ListSkeleton`, `LoadError`, `Notice`, `EmptyState` (`apps/web/src/components/states.tsx`) |

- **Buttons** are pills. `primary` is the ink with `accent-ink` words and a `field` shadow, for the
  screen's one main action; `secondary` is a faint `fill-1` grey with no edge, `fill-2` under the pointer; `quiet` and
  `accent` are text actions. A destructive end takes two presses: `quietDanger` (`danger` text, a
  `danger-soft` wash on hover) opens the confirmation, and `danger` (a solid `danger` pill with
  `danger-ink` words) is the press that destroys, its sheet's last button. Sizes follow the control
  heights: `sm` inside rows (its target reaches 44 px by touch), `md`, and `lg` full width for the
  main action at a screen's foot. `busy` puts a spinner in place of the icon and keeps the button
  unpressable. Icon buttons are `sm` in dense bars, `md`, and `lg` (44 px, 36 px compact), in
  `quiet`, `accent`, `filled` (a `fill-2` grey), `soft` (the faint `fill-1` close disc on a card), `primary` or `raised`, a white disc on the grey
  ground that Back and every action of a page's bar take.
- **Filter pills** go back to their first option (All) when the chosen pill is pressed again;
  `reset` names another option or none, for pills that pick one view among several. A pill's dot
  breathes with `pulse` for what waits for the person, and holds still under reduced motion.
- **A page's main action** beside its large title (New goal, New task, Upload) is `MainAction`: the
  ink pill, 44 px, its words in 15 px, and a 34 px lime disc holding the icon at its end.
- **Counts** of what waits for the person are a `CountPill` in `highlight` with `highlight-ink`
  digits, beside a name or on an icon's corner (`CountBadge`); a count that only informs takes the
  pill's `quiet` grey.
- **Fields** (`field-surface`) are `field` grounds with a 1 px `field-line` edge, `lg` corners and
  a `field` shadow; hover lifts the ground to `field-hover`; focus turns the edge `focus-ring` with a
  3 px halo of it; an invalid field has a `danger` edge and its error under it, announced. The
  label is `subhead` medium in `ink` above the field, flush with its edge, with hint and error
  under it in `footnote` `ink-2`.
- **Page:** on a phone, a 52 px bar 16 px in (Back, the small title that fades in once the large
  title scrolls under, the page's icon actions as white discs), then the large title in Roundo 8 px
  under it with an optional 13 px intro and a labelled action beside it, then the sections, 16 px
  apart (24 px in the wide frame). In the wide
  frame a page the rail opens (its pages and Settings) has no bar, since the rail lights its place
  and holds back and forward: the title row stands 36 px down and 32 px in from the island's sides,
  its actions at the row's end; a page under one keeps the bar for Back. Columns are 640 px
  (`column`), 1120 px (`wide`, a page drawn across the island) or the island's width (`full`).
  A `fill` page holds the island's height and never scrolls as a page; its parts scroll on their
  own, as the wide board's columns each do under their heading.
- **Heading levels:** the page's `large` title, then a `Section` heading in Roundo `title` at the column's
  edge with an optional count or link at its end, then a list's medium `footnote` label in `ink-2`
  just inside the card's edge. A grouped list is titled by its `ListGroup` label, never by a
  hand-made heading. Its rows (48 px, 15 px words, a 13 px value) lead with a `Tile`, a faint `fill-1` square holding
  the icon in the ink (32 px), and the separator between rows starts where the words do; a
  section's pages (the Company's) are a `size="lg"` group, 64 px rows with a 44 px tile and the name
  in Roundo.

## 5. Layout

| Width                         | Layout                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------- |
| < 900 px                      | stacked pages, bottom sheets, large titles, bottom tabs                         |
| ≥ 900 px                      | black frame: rail + list (chats) + chat panel, the page island, centred dialogs |
| `(pointer: coarse)`           | 44 px hit areas; Enter adds a newline, ⌘/Ctrl+Enter sends                       |
| `(hover) and (pointer: fine)` | hover styles and quiet hover actions                                            |

Crossing 900 px never remounts anything: open sheets and half-typed text survive a rotation. Screens
use `100dvh` minus the on-screen keyboard and respect safe areas.

**Phone tabs.** Below 900 px the top-level pages carry a 64 px white pill floating 16 px above the
safe area, 16 px from the sides, with `shadow-float` and 6 px inside it: Bots (`/`), For you
(`/waiting`, with the count of what waits for the person), Work (`/board`, current on the board,
the routines and the files, which a segmented switch under the large title moves between) and
Company. Each tab is a 20 px icon over its `tab`-size name; the current one is a pill of the
`accent` with `accent-ink` words. Beside the pill, 8 px apart, a 64 px round `highlight` button
opens Give a task. Under them the list fades into the ground, a 128 px gradient from transparent
to `bg` at 70 %. All three step away while the on-screen keyboard is open. Give a task's sheet
takes files: under its words a paperclip (a 44 px white disc) and one white pill per file (its
icon, name, size and a remove cross); wide, "or drop a file here" ends the row, and a file dropped
anywhere on the sheet attaches. On send each file uploads to the working folder's `attachments/`
and the task names its path for the Bot. A tab page's bar starts
with the menu, the company's 44 px round tile with the menu's mark in the ink at its corner, in
place of Back, and ends with search (the palette, a magnifier on a white disc under a finger); the
large title follows in Roundo. The menu is the wide frame's rail in an 18rem drawer from the start
edge on the frame's black, its end corners `3xl`: the company row (56 px, a 40 px tile), the
pages as 40 px rows, then under a hairline Work paused while the company is paused (its icon in
`warning`), the spend, Settings and the account (52 px); search is
the bar's. It is a modal dialog that a link, Esc or a press on the scrim closes. Popups opened in it
render inside it (`PopupLayer`).

**Wide frame.** From 900 px the frame is `frame` black in both themes and wears `.scheme-dark`: the
page rail, open at 232 px or folded to its icons at 68 px, and beside it an island 8 px from the
frame's edges with `3xl` corners in the page's own theme. On the chat pages the island holds the list of Bots on its grey
and the routed page in a white `.scheme-panel` 8 px inside it with `2xl` corners; elsewhere it holds
the page alone, 32 px inside it at most 640 px wide (`Page width="column"`), 1120 px (`wide`) or
across the whole island (`full`: the board and files). Rail rows are 38 px pills in 14 px words at
78 % of the ink with an 18 px icon at 60 %; the current one is `highlight` with `highlight-ink`
medium words, and a count at a row's end is a 20 px `highlight` pill that turns to the ink with
lime figures on the current row.

**Touch targets:** 44 px minimum under a finger. Buttons follow the control heights (section 4);
a compact control keeps its 44 px target only by touch. List rows are at least 52 px by touch and
44 px compact.

**Back:** every page that has one shows the same control at the left of its bar: a chevron on a
44 px white disc named "Geri / Back" (`BackButton` in `apps/web/src/components/back-button.tsx`). It returns
to the page the person was on. On a page the app opened first (a notification, a link from outside,
a new tab) it goes to the page this one sits under, in place of this one: a file to its folder, a
Bot's subpage to the Bot page, a settings screen to Settings. Moving between siblings in place (the
next file) replaces the page, so Back leaves them for where they were opened. A step inside a
sheet, a panel or the welcome flow keeps its own control; the tab pages on phones have none.

## 6. The Bot face

Each Bot has a face: a soft body with two eyes, dressed for its trade (a chef's hat, a headset,
round glasses, a bow tie). [packages/avatar](../../../../packages/avatar/README.md) draws it from
parts: one of 12 bodies, one of 10 eye styles, and up to three worn parts, one on the head (18), one
on the face (5) and one at the neck (7). Each body measures where its eyes, hat band, sides and
collar line sit, and every part places and scales itself on those anchors, so any part fits any
body. The drawing is path data in a 100 by 100 box that web and native draw alike.

**Colour:** a Bot wears a colour of its own, any `#rrggbb`, or else its hue: `oklch(0.68 0.16 hue)`,
yellows lifted toward 0.78 so they read gold. `avatarPaints` in `packages/tokens` colours every part
from it. The eyes turn light on a body darker than L 0.52; a worn part that would vanish into the
body takes its second colour (a gold hard hat turns copper on a yellow body); the accent (`pop`) is
the body's opposite hue. A light part gets a hairline in the light theme and a dark part in the dark
theme (`--ng-face-edge-light`, `--ng-face-edge-dark`). `error` halves the chroma; `offline` is grey.
A colour of its own also moves the Bot's hue to the nearest one, so a swatch shows it checked; a
grey keeps the hue it had.

**What a person chooses** (Bot editor): the body, the eyes, what it wears on its head, face and
neck, and its colour, or a picture of its own instead of the drawing. A Bot made without a look gets
a body and one of the six calm eye styles from its id, with nothing worn, and Novogent saves that look
with it; a template starts dressed for its trade. The same Bot looks the same everywhere.

**Picture:** a picture is the Hermes profile's own avatar, so every Hermes app shows the same one.
The editor cuts it square from the middle and sends it 256 px on a side (`BOT_PICTURE`), which also
drops whatever the file carried besides its pixels. The face shows it as a circle inside the state
ring (88% of the face, a `--ng-line` hairline, `--ng-fill-2` while it loads). A picture has no eyes
to pose: the ring carries `working` and `waiting`, `error` halves its saturation and `offline`
turns it grey, and the other states leave it still. While a Bot wears a picture the editor hides the
parts; removing the picture brings the drawn look back unchanged. A picture that does not load falls
back to the drawing.

**States**

| State       | Face                                   | Ring                                        | Words (tr / en)                   |
| ----------- | -------------------------------------- | ------------------------------------------- | --------------------------------- |
| `idle`      | breathes and blinks                    | none                                        | Boşta / Idle                      |
| `listening` | eyes look down toward the composer     | none                                        | Dinliyor / Listening              |
| `thinking`  | eyes look up and aside, the body sways | none                                        | Düşünüyor / Thinking              |
| `working`   | intent brows; see below                | none (a picture: accent ring sweeps, 1.2 s) | Çalışıyor / Working               |
| `waiting`   | eyes glance from side to side          | amber (`warning`) ring pulses (2.4 s)       | Seni bekliyor / Waiting           |
| `done`      | happy eyes, a hop                      | none                                        | Bitti / Done                      |
| `error`     | worried brows, one shake, colour muted | none                                        | Bir sorun var / Something's wrong |
| `offline`   | eyes closed, still, grey               | none                                        | Çevrimdışı / Offline              |

**Working** has no ring on a drawn face: the face shows the work itself, on one 7.2 s loop. Its
brows sit low, their inner ends dipped a little (`intent`), and its eyes rest down and aside on the work while the body nods.
Then it glances right and leans that way, looks up and aside with its brows raised, blinks on the
way back, narrows its eyes on the work with its brows lowered, and glances left. The eyes travel at
most 3.4 units of the 100 box, which keeps them inside the narrowest body. A picture has no eyes, so
it keeps the accent ring.

State is never only motion: the eyes, the brows, the colour and the ring keep it readable with
reduced motion, where the face holds still and its eyes stop following the pointer. A working face
then rests with its eyes on the work under its intent brows.

**Sizes:** 18 (live work line), 24 (speaker names in a chat and a group), 28 (cards), 40 (sidebar rows), 48 (phone
roster rows), 34 (chat header), 96 (empty chat), 104 (Bot page). Never under 18. Under 24 px the
face holds one pose and the ring drops; from 96 px its eyes follow the pointer. Pickers that show
many faces at once hold one pose at any size.

**Drawing:** a drawn face is inline SVG in the first paint; only a picture loads later. Worn parts
that wrap the body (a headband, a scarf, a strap) are clipped to its silhouette.

**Accessibility:** `aria-hidden` next to a printed name; `role="img"` with "{name}, {state}" when it is
the only name on screen.

**Where state comes from** (shared reducer in `packages/core`):

| Event                                                             | State                                                                       |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------- |
| user sends                                                        | `thinking`                                                                  |
| turn starts, thinking text streams                                | `thinking`                                                                  |
| reply text streams, a tool runs                                   | `working`                                                                   |
| an approval or question is pending                                | `waiting`                                                                   |
| a routine run, a task, its turn in a group, a chat in another app | `working` (never `waiting`: only the Bot Chat's questions are the person's) |
| turn completes                                                    | `done` for 1.6 s, then idle                                                 |
| turn fails, session error                                         | `error`                                                                     |
| the server cannot reach Hermes                                    | `offline`                                                                   |

While the user types, the chat header face shows `listening` (only when otherwise idle).

## 7. Screens

### 7.1 Bots (home)

- **Bar** (52 px): the menu on the left; search on a white disc and "+" (new Bot) on an ink disc on
  the right, 8 px apart. Transparent until the title scrolls under it.
- **Large title** "Bot'lar / Bots", under today's weekday and date in `footnote` `ink-2`, 8 px
  under the bar and 16 px over what follows.
- **Order:** the bar, the date and title, today's work, the filters, the roster's card and the
  suggestion. The phone home has no search field and no waiting strip: search is the bar's button
  (7.6), a Bot that waits says so on its row, and For you lists everything that waits.
- **Ask cards:** what a Bot waits on the person for is one card wherever it shows (For you, the
  Hub, the chat and a group room), answered where it shows: the white card with the Bot's 40 px
  face, its name, its roster section and the lime tag, then what it asks. A lone question with one
  answer to pick lists its choices as 52 px rows (`fill-2`, the picked one white inside an ink
  ring with an ink check disc), the Bot's suggestion tagged in lime ("{Bot} öneriyor / {Bot}
  suggests"), and a tap is the answer; "Başka bir cevap yaz / Write another answer" opens a field
  with Send. Answered, the card closes in its place to one line (the face, what was done, what was
  asked) with "Geri al / Undo" while the answer can be taken back: a question's answer and a
  refusal tell the Bot, an "always" approval leaves the Bot's allowlist; an approval that ran
  says it cannot. For you's "Bugün cevapladıkların / Answered today" lists the decisions and the
  answers of the day, newest first, each answer with its Undo.
- **Today's work:** a white card under the title while the board holds open tasks or ones done
  today: a 44 px `highlight` tile with a calendar check, "Bugünün işleri / Today's work" in Roundo
  `title`, the open tasks by name (the ones worked on first), and the count done since midnight out
  of all of today's over a 4 px bar in the ink. It opens the board (`TodayWork`, counted by
  `todaysWork` in `packages/core`).
- **Filters:** All, Working and Waiting as `FilterPills` over the rows, 16 px under today's work
  and 12 px over the card, each with its count. Working keeps the Bots and group chats at work (a
  `thinking` or `working` face), Waiting those waiting for the person, in the roster's order
  without sections and with folded ones included (`filteredLines` and `filterCounts` in
  `packages/core`); a filter that keeps nothing says so in one line. A pill is 36 px (34 px
  compact) in 13 px medium words, white when off and the ink when on, with an 8 px `success` dot
  before Working, a `warning` one before Waiting and its count at 62 % opacity; pills stand 8 px
  apart (6 px compact). The phone says "Seni bekliyor / Waiting for you", the sidebar "Bekliyor /
  Waiting".
- **Roster:** one row per Bot and per group in one white card (`card`, 4 px inside), most recent
  activity first, but the main Bot first in its block. A row is 64 px with a 44 px face, its words 16 px from
  the card's edges, and a `line` hairline under it from the words' start to 16 px from the card's
  end. Line 1 is the name in Roundo medium 16 px and the time in `caption` `ink-3` at its end.
  Line 2 (22 px, `footnote`) is the live activity in `text-shimmer` while the Bot works; while it
  waits, a lime tag (a 22 px pill in `caption` medium, `highlight` with `highlight-ink`) naming
  what it waits for, "Onay / Approval" for an approval, "Soru / Question" for a question and
  "İzin / Permission" for a secret, password, code or sign-in, then the request in `ink-2`;
  otherwise the last message or the Bot's role in `ink-2`. A 10 px ink dot ends line 2 while the
  chat holds something new (the roster knows that it does, not how much). The face carries a
  presence dot on its bottom-end corner, 12 px (11 px in the sidebar), ringed 2.5 px in
  `elevated`: `success` while the Bot works, `warning` while it waits, pulsing with the face's
  waiting ring (2.4 s) and holding still under reduced motion. A group row keeps its own words in
  the same box.
- **Tap a row → that Bot's chat.** A Bot has one chat; there is no per-Bot chat list.
- **Press the face → what it is doing now.** The face is its own button over the row and opens a
  panel (`elevated`, 288 px): the name, the state word with a dot, then one 44 px item per thing
  the Bot is doing (a 28 px `accent-soft` icon chip, a present-tense line, a footnote): its chat's
  request or live step, a routine run by name ("See routines"), its turn in a group ("Open group"),
  a task, a chat in another app, each with "Waiting for an answer there" when held. At rest it says
  so; it always offers the chat. Work elsewhere also names itself on the row's line.
- **Row menu** (a held finger, a right click or the "…" that shows on hover): Edit, Move to
  section, Delete (on the Bot page). A Bot at work keeps its place until it replies.
- **Search:** the phone bar's search button and the rail's "Ara ve komutlar / Search and
  run" open the palette (7.6), which finds Bots by name and role and passages of their chats.
- **Sections:** named groups under a footnote header that folds (folded, it shows up to five
  22 px faces and an unread dot). Bots in no section are a block of their own, first and under no
  header until the person puts a section above them; then they sit under "Other chats". Each person
  orders the blocks for themselves: a pointer drags a header, and the header's menu moves it up or
  down. A pointer drags a Bot's row onto a block to file it there, the block lit while it would
  take the Bot; touch starts no drag, since a held finger opens the row's menu.
  The order and the folds are kept with the person's account. A new section or a rename is named
  in place; deleting never asks and the toast offers Undo.
- **Suggestion:** one card under the roster: another Bot while there is one, sorting
  into sections from seven Bots. Its cross puts it away on this device.
- **Wide (≥ 900 px):** the frame is the rail and the island on the `frame` black. On the chat pages
  (the home, a Bot's chat and pages, a group's chat) the island holds the list of Bots on its grey
  and the routed page in a white panel beside it; on every other page the island holds the page
  alone. The island stands 8 px from the window's edges; in the desktop app where the window's
  buttons sit at the end (Windows, Linux), a title-bar row over the island holds them and the
  menu button, and the island starts under it; where they sit at the start (a Mac), the island
  reaches the window's top, and the 8 px of frame over it and the top row of each of its columns
  move the window and zoom it on a double click, their controls keeping their clicks.
- **Page rail:** 232 px on the frame, 10 px inside, drawn in the dark scheme. Its top row is 52 px
  with the fold button (a 30 px round panel icon, "Menüyü daralt / Collapse the menu") at its start
  and back and forward as 30 px round chevrons at its end, each disabled when there is nowhere to
  go (Forward knows it only where the Navigation API exists); in the desktop app the row is the
  window's title bar (52 px, `TITLE_BAR_HEIGHT`) with a Mac's window buttons at its start, the fold
  button after them.
  Under it the company: a 52 px row with its 36 px tile (`lg` corners, its logo on its colour, else
  its initial in the app and Novogent's mark in a browser), its name in Roundo 15 px and who works
  there ("7 Bot · 3 kişi", 12 px at 60 %). In the desktop app the row is the company switcher, with
  up-down chevrons and what waits in the other companies on the tile's corner; its menu opens
  beside the rail and lists each company with its tile, its name and what waits there, a check on
  the open one and the Window menu's key on the others, then "Open in a new window" with the
  other companies in a submenu and "Add company…". The row names the company by the name its owner
  gave it in Settings > Company, else in the app by its host and in a browser "Şirket / Company";
  in a browser it switches nothing. A hairline (8 px around it) parts it from Chats
  (back to the chat open last, with a 10 px accent dot while replies are unread) and the pages in
  order, 1 px apart: For you with its count, All Bots, Board, Routines, Files, Company, Decisions,
  Goals, Organization, Reports, Budget and Policy. The rail shows as many as the window's height
  holds and puts More in the last slot that fits, its menu holding the rest in the same order; More
  lights while the open page is one of its rows. At its foot stand, in the desktop app while an
  update waits, a download row in `info` blue that opens the update sheet ("Update now" or "Later";
  the phone home's header carries the same button), then this month's spend (a 46 px row: a 24 px
  ring in `highlight`, amber past the warning and red at the limit, the amount in Roundo 14 px over
  "bu ay · sınır ₺3.000 / this month · limit $3,000"), "Ara ve komutlar / Search and run" with
  its keys, Settings (lit on the people page too, since people and help live in Settings) and the
  person's account (48 px: their picture or initials in 30 px on `fill-3`, their name in 14 px
  medium over their title on the organization chart, else "Sahip / Owner" for an owner). The
  account opens a card beside the rail: Profile, Sign-in and security, the theme and text size as
  segmented tracks, the language as a select, and Sign out.
- **Folded rail:** the fold button or ⌘/Ctrl+Shift+B folds the rail to its icons, 68 px wide (in
  the desktop app on a Mac at least as wide as the window's buttons reach), and opens it again; the
  fold is kept with the person's account, apart from the list's. The top row holds the fold button
  alone, centred (on a Mac under the window's buttons, in a 38 px row of its own), with back and
  forward under it as a pair of 24 px chevrons, one over the other under a finger. Every row keeps
  its place and shows its icon centred in a 38 px circle, 4 px apart, so the current place's lime is
  a disc that never touches a count: the company's tile, Chats with its unread dot, the pages and
  More, the spend ring alone, search, Settings and the account's picture. For you's count moves
  onto its icon's corner, lime, and on the lit disc the rail's white with dark figures, which reads
  on the lime and on the black around it. On any lit row Chats' unread dot turns dark. Each row says its name to
  assistive technology and as its tooltip, the spend ring the amount. The width changes at once,
  with no animation, so the island beside it lays out once.
- **List of Bots** (the chat pages): 340 px unless the person drags its end edge between 240 and
  440 px (arrow keys step it 16 px, a double-click gives back 340, dragging it under 120 px folds
  it to faces, as its fold button and ⌘/Ctrl+B do; the width is kept with the person's account;
  the edge's line runs down the gap before the panel), on the island's grey in the page's theme:
  today's date over "Bots" in Roundo `large` with, at the end, the fold button (a quiet 32 px
  double chevron, "Bot listesini daralt / Collapse the Bot list") before the round "+"; folded, the
  fold button stands over the "+". Then today's work, the All, Working and Waiting
  filter pills and compact rows in one white card 16 px from the column's edges (6 px inside, 60 px
  rows 2 px apart with `2xl` corners, the open chat's row on `fill-1` and a hovered one at half of
  it, no hairlines): the phone row's parts with a 40 px face, the name in Roundo 15 px, the time 12 px and line 2 in 13 px. The
  open Bot's row lists its pinned and latest three topics below it, each with a "…" menu (rename in
  place, pin, archive with Undo) that shows on hover. Off the chat pages the list leaves at once,
  under the pane's crossfade, and comes back with its width and folds.
- **Island:** the routed page sits in it (`bg` in the page's theme, `3xl` radius); the island is
  the page's scroll container and its height is `--ng-pane-h` (`h-pane`, `min-h-pane`). The tile is
  the one place the company's colour shows, which the owner picks in Settings, so a person in
  several companies sees which one a window is: a palette hue, or a colour of the owner's own,
  typed as hex or rgb, exactly, with the tile's ink set by `.on-light` or `.on-dark` (`inkOn` in
  `packages/tokens`) so its mark keeps 3:1 on any colour. The wide home pane is the white panel
  with a centred column (48 px top, 40 px sides, 28 px gaps): the main Bot's 88 px face, "{name}
  her şeyi takip ediyor" in `large`, one `ink-2` line under it, the main Bot's composer (600 px
  at most; what is sent there opens its chat) and "Seni bekleyenler": a row of up to three `xl`
  grey tiles, each a 28 px face, the name, the need's lime tag, two lines of the request and
  "Yanıtla", with "Sende'de aç" opening For you. Without a Bot, or while Hermes is out of reach,
  the pane shows an 88 px face, the state's title and text, and "Yeni Bot" or Retry.
- **All Bots** (`/bots`): the large title over "{count} Bots, each with its own job · {spent} this
  month", the spend against the company's budget in the wide frame ("{spent} of {limit}"). On a
  phone the bar holds Back and a white 44 px `SearchField` in the page's `field`, which fills the rest
  of it; in the wide frame the title row ends with the 220 px search pill and New Bot, both 40 px,
  New Bot the ink pill with its "+" first. The search narrows the cards by name, role or section. In the wide frame
  `FilterPills` follow the title: All, Working, Waiting and Idle (with a `success`, `warning` and
  `quiet` dot), then after a 20 px hairline one pill per section that holds a Bot, each with its
  count; pressing the chosen pill again goes back to All. The cards stand 12 px apart, two to a row,
  three once their column holds 34rem and four from 45rem, 16 px from a phone's edges: a white `card` (14 px
  inside, 16 px in the wide frame) with the live face (44 px, 52 px wide) and a 24 px `fill-1`
  pill naming its state with a 7 px dot (`success` at work, `warning` pulsing while it waits,
  `ink-3` at rest), the name in Roundo 16 px, the role in 13 px `ink-2`, then this month's spend
  in Roundo `title` with "this month" and, when the Bot has a budget of its own, a 4 px bar in the
  ink against it, amber past its warning and red at its limit. In the wide frame the card adds the
  live line (the shimmer while it works, the lime need tag while it waits, else when its chat moved
  and what was last said) and sets the spend under a hairline with "/ {limit}" and a full-width
  bar. On a phone a card opens the Bot's page. In the wide frame pressing a card chooses the Bot,
  its card edged in the ink (2 px inset), and opens its 380 px summary beside the cards in the
  island: a white `rounded-2xl` panel 8 px from the island's edges that stays in view while the
  cards scroll, 20 px inside with 18 px between its parts. It holds the 64 px face, the name in
  `headline`, role and section, the state with its dot and when the chat last moved, and the `soft`
  40 px close disc; a `fill-1` card "Now" (the need tag and what the Bot waits for with "Reply in
  For you", the shimmer of its running step, its work elsewhere (a board task as "Board · {title} ·
  {done}/{total} steps" over a 4 px ink bar of the share done), or its last words and when);
  "Routines" with their count, 52 px rows of a 32 px clock tile, the name, when it runs and when
  it runs next, the line between rows starting at the words; "What it can do", 28 px `fill-1`
  chips of the tool families it has on; "This month", the spend in `large` with "/ {limit} limit"
  and its share and bar when it has a budget, and its share of the company's spend; and at the
  foot Chat (the 52 px ink pill with its lime disc) and Details (52 px `fill-1`, the Bot's page).
  Pressing the chosen card again, the close disc or Escape puts it away and the focus returns to
  the card; a search or pill that hides the card hides the summary with it. The main Bot comes
  first, then the roster's order; while
  nothing narrows the cards a last card makes a new Bot, a dashed outline in the ink at 22 %
  around a lime "+" disc. A search or filter that keeps nothing says so in one line.
- **Empty:** a 96 px face, "Henüz Bot yok", and a primary "Bot oluştur".
- **Loading:** skeleton rows (circle + two bars) after 120 ms. **Unreachable:** an `offline` face,
  what happened and what to do, and "Tekrar dene".

### 7.2 Bot chat

- Full height on the page's ground.
- **Header** (52 px + safe area on a phone, the ground and its fade once scrolled): the name and face open the Bot
  page; the status line says the state words or the current activity.
- **Wide header** (≥ 900 px, one chat): the header heads the chat's white panel, with a hairline
  under it: the 44 px live face, the name in Roundo 16 px over a 7 px status dot (`success` while
  it works, `warning` while it waits, `danger` on an error, `ink-3` at rest) and the status in
  13 px (`text-shimmer` while it works); then at the row's end the call as a round 40 px
  `fill-2` button, Topics as a 40 px `fill-2` pill ("Konular 3 / Topics 3", or the open topic's
  name with a hash) whose menu holds a new topic, the open topic's rename, pin and archive, the main
  chat, every topic, the Archived submenu and the Bot's page, the details button (round, the ink
  while the side panel is open) and the chat menu (thinking level, the Bot's computer, info, a chat
  beside this one, find, copy, export, share). On a phone the header keeps a white 44 px back disc,
  a 40 px face, the name over a 12 px status, and Topics as a white disc with an ink count badge.
  Only the chips stay above the thread.
- **Side panel** (wide, one chat): 320 px beside the thread from 1200 px, over it with
  `shadow-float` below that; segmented Info, Work, Files, Topics and Pinned, each an icon with its
  name beside it on the open tab, and on every tab once the row is 34rem wide. A pointer or the
  arrow keys size it at its start edge from 280 to 1200 px (16 px a step, Shift for 64, Home and
  End for the ends, a double-click gives back the usual width), never past what leaves the thread
  22.5rem docked or 3rem when it lies over it; dragged under 140 px it folds away and closes when
  the pointer lets go. Its width is kept with the person's account. Info is the chat info, Work
  what the Bot works on (its computer's screen while on, the last web page its browser opened, the
  files it changed or handed over in this chat), Files the Bot's own folder of the working folder
  (`bots/<profile>/`, newest first; a folder opens in place with a back button, and a button opens
  the folder on the Files page), Topics the main chat, every topic, a new one and the archived ones
  to bring back, Pinned the pinned messages. Any file the chat shows (a card a reply hands over, a
  file the person sent) and any file a tab lists opens in the panel over its tab, except a
  picture, which opens in the lightbox. It is fitted to the panel's width, which does not change: a back
  button to the tab (Escape too, focus back on what opened it), the name, a download and, for a
  working-folder file, a link to the Files page for edit and history. A modified click on a
  working-folder file still opens the Files page.
  The chat menu's Info and Pinned open it there. It stays open per device.
- **Panel drawer** (phones, and a chat beside another): the same tabs and reader in a drawer that
  rises from the bottom (`drawer`, 300 ms `ease-sheet`), `elevated`, 28 px top corners, 85 % of the
  window's height under a grabber, over a `scrim`; from 900 px, beside a second chat, a centred
  dialog. The chat menu's Info and Pinned open it at theirs,
  and any file but a picture over Work. Escape closes an open file first and then the drawer, as
  a press on the scrim does; on a phone its top drags down and closes past a third of its height
  or on a fast flick, else springs back. It is not kept: a chat opens without it.
- **Thread** (`role="log"`, label "Mesajlar / Messages"): each run of one speaker opens as in a
  group, the Bot's with its 24 px face and its name (Roundo subhead medium, a heading, the face working
  while a reply of the run is written), then beside the heading the clock the run began in caption
  `ink-3`, or "Çalışıyor / Working" in the shimmer while it is written, a person's at the right
  edge with their name and their picture or initial at 24 px, the reader's own messages too; a time
  header, a teammate's message or a line of what woke the Bot starts a new run. User messages
  right-aligned in the ink's bubble (`PersonBubble`, `3xl` with an `sm` bottom-end corner, max 80 % width; outlined in `ink-3` while
  it waits its turn), each with a row under it holding its time, Edit (newest message only), Pin and Copy. A mouse shows the row on hover and keeps its room, so nothing moves; a phone
  shows it after a tap on the bubble and hides it on a tap elsewhere. The log scrolls only
  vertically, and a long word or address wraps instead of widening it. Each of the Bot's replies
  sits in a bubble as wide as its words (`botBubble`: `elevated`, `3xl` with an `sm` top-start
  corner, 10 by 14 px padding), white on a phone's grey ground and grey in the wide frame's white
  panel. Under a finished reply a row holds its actions (Copy,
  Quote, React). A mouse keeps that row shown under the newest reply and shows it under
  an earlier one on hover or keyboard focus, keeping its room so nothing moves; a phone shows it
  under every reply. A reaction already given stays visible.
- **Reactions:** React opens a popover with six quick emoji (the ones this device used last, then
  thumbs up, red heart, tears of joy, party popper, thinking face, thumbs down) and a "+" that turns
  it into every emoji: search, groups under sticky headers, a skin tone this device keeps and, for a
  mouse, the hovered emoji's name under the list (9 columns of 36 px; a finger gets 7 of 44 px).
  A person has one reaction per message, as Hermes keeps it: another emoji replaces it, the same
  one takes it off. Under the message each emoji is one mark with its count, the person's own in
  `accent-soft`; pressing a mark takes theirs off or puts the same emoji on as theirs. A reaction
  shows the moment it is given, on every app that has the chat open: the person's own before the
  server answers (a refusal puts the old one back), the Bot's while its reply is still being
  written, on a message the history does not hold yet too. The emoji are
  data a person chose and draw in the system's emoji font; Novogent's own copy stays emoji-free.
  Time headers after a gap of an hour or on a new day. A table in a reply has "Copy as Markdown" and
  "Copy as CSV" under it; the Markdown keeps the formatting and the column alignment.
- **Mentions:** a Bot named with "@" (by its name or its handle) in a reply, a note, a person's
  message or any page that shows a Bot's words is its 18 px face and its name, medium, in its own
  hue (the `mention` utility, 4.5:1 on the grounds it sits on), never wrapping. It underlines under
  the pointer and opens the panel a roster face opens (`BotPeek`): the Bot's state, what it is doing
  now and the way to its chat; the page stays where it is. In a group the group's members and handles count, elsewhere
  the company's Bots; "@everyone" and "@all" are medium words, and a link's words hold no mention.
  The group composer colours the name the same way, without the face, so the field keeps its metrics.
- **Reply forms:** a GitHub alert (`> [!NOTE]`, TIP, IMPORTANT, WARNING, CAUTION) is the shared
  `Notice` (`fill-1`, `warning-soft` for a warning, `danger-soft` for caution, `role="note"` so a
  reply read again never announces it): the kind's 18 px icon in its colour (`info`, `success`,
  `accent`, `warning`, `danger`), the kind's name in semibold ("Uyarı / Warning"), then its words.
  A `<details>` block is a `fill-1` `xl` fold: a 44 px summary row with a chevron that turns a
  quarter (still under reduced motion) and a hairline under it while open, its body below. A
  footnote citation is a raised accent number that moves focus to its note; the notes sit under a
  hairline at the reply's end, footnote size in `ink-2`, numbered as first cited.
- **Widget cards:** a widget line (`::metric`, `::progress`, `::breakdown`, `::ranking`,
  `::goal`, `::budget`; `packages/core/src/chat/widgets.ts` reads them) is a `3xl` card with
  `p-4`, composed from the company summary's figure: the label in footnote `ink-2`, an optional
  note in caption `ink-3`, the figure in Roundo `large` with its unit in subhead `ink-2`, a change
  as a pill (`success-soft` or `danger-soft` by whether the move is good news, with its arrow in
  `success` or `danger` and its sign in words). Lines in a row make one grid, 40 rem wide (20 rem
  for one card) and never wider than the bubble: one column, two from 28 rem (a container query).
  The card takes the ground's colour, so it stands apart from the bubble (grey in a phone's white
  bubble, white in the wide panel's grey one), the ink plate for `tone="dark"`, or that ground
  tinted 14 % with its tone's data hue, which also draws its sparkline, bar and ring; shares and
  bars take `data-1` to `data-8` in order, each with its value and share in words beside it. A
  goal's and a budget's card read the company's own figures live and end in a link to their page;
  the budget's meter is the Budget page's. A breakdown's ring sits beside its list when the card
  has 20 rem inside, above it when it has less, so no name is cut short. A line the chat cannot
  read is a dashed card that says so, under its label if it has one, never the line's own markup.
  Two or more plain figures in a run (a `::metric` with a value and a label, no line, change or
  note) sit side by side as tiles across the grid, three to a row and never one alone: each a
  `2xl` tile with `px-3 py-2.5`, the figure in Roundo `title` over its label in caption `ink-2`,
  on the same ground a card takes.
- **Team traffic:** a message another Bot sent this Bot (Novogent's `ask_teammate`, Hermes's `message_agent`) is never the person's bubble: the sender's 24 px face, its name and "Ekip arkadaşı / Teammate" above its words in an `accent-soft` card, and the reply that answers it carries an 18 px face of that Bot and "Yanıt: {name} / To {name}" so the person tells team traffic from their own conversation. The board telling the Bot about its cards (done, blocked, could not start, stopped, out of time, moved) is one quiet line per card, the card's Bot face and a sentence, opening the card on the Board.
- **Live work line** while the Bot works, in its bubble: an 18 px face and one line with the
  latest step, present tense in the shimmer while it runs ("Web'de arıyor"), rolling on each step.
  With more than one step the line ends in the count ("4 adım") and a chevron, and a tap lists the
  steps before it under the line; folded is the default, and Settings, Account, "Bot çalışırken
  adımları göster / Show steps while a Bot works" (`stepsOpen` in the person's appearance) lists
  them from the start. After the reply it folds into a bubble with a `success` check (a `warning`
  cross when a step failed), a quiet past-tense summary and a chevron that opens the steps.
- **Composer** (`composer-parts.tsx`, shared by a Bot's chat, a group and the home): in a wide
  panel a grey `elevated` box (`3xl`, 14 px over 18 px of padding) with the textarea (1–8 lines,
  `body` at 16/24) over one row: "+" (a 40 px white disc), a paperclip for files, the chips worth
  seeing at once, then at the right the context ring, the lime 44 px microphone and the ink Send
  pill ("Gönder", a 1 px divider and a chevron). On a phone a white 60 px pill floats 16 px from the
  sides and 24 px over the bottom with `shadow-float`: "+" on `fill-1`, the field, and the lime
  microphone while the box is empty or an ink arrow disc once it has text; it rounds to `3xl`
  when the text wraps or files sit above it. "+" opens a menu of files (on a phone), the commands
  ("/" opens them too), the Bot's apps (a `warning` dot on "+" while a sign-in waits) and whether
  the Bot asks before a risky step in this chat (switched for this chat only; when the company
  turned asking off for every Bot the menu says so instead). While the Bot goes ahead without
  asking, a wide box shows a `warning` shield chip and a phone's "+" carries the dot. The call and
  the model live in the chat's header, not here. While the Bot works and the box is empty, Send
  becomes Stop (an ink pill with a square and "Durdur", an ink disc on a phone). A slow accent
  light travels around the rim while the Bot works. While the Bot works and the box has text, Send
  and Enter do what the Bot's setting says (change course now, add at the next step, or send after
  this reply; the Bot page's Details set it), and the chevron opens a menu of all three with their
  shortcuts (⌘/Ctrl+Enter, ⌘/Ctrl+Shift+Enter, Alt+Enter); at any time it also sends the text as a
  request the Bot does in the background. A message with files only waits. From 900 px a 16 px
  ring before the microphone shows how full the chat is (`ink-3` under half, `ink-2` from half,
  `warning` from 85 %); it opens the
  share, the tokens used of the window, "Summarize now" and "New topic". Above the composer a `fill-2` tray (inset 12 px, 18 px top corners) tucked 10 px
  under the composer's top edge holds one row of chips (a 16 px icon and a footnote, 44 px high on
  a phone), each a disclosure, one part open at a time: the Bot's team in the organization chart (a
  `Users` icon), as its lead's name ("Ekip lideri / Team lead" before it from 640 px) for a Bot that
  reports to someone, or as "{count} üyeli ekibi yönetiyor / Leads a team of {count}" for a lead,
  opening a list above the row of the lead and its other members with their titles, then, under
  "Bu Bot’a bağlı / Reports to this Bot", those who report to the Bot, each Bot opening its chat and
  each person the chart, and "Organizasyona git / Open the organization"; the Bot's board tasks
  not done ("3 görev / 3 tasks"), opening a list above the row of each task with its column, the
  one it works on first at the top, and "Open the board"; and the company's goals the Bot was handed
  or handed over work for ("2 hedef / 2 goals"), opening a list above the row of each goal with this
  week's value against its target and "Open the goals". Every part starts closed. The main Bot,
  where people bring the work nobody keeps, and a Bot outside every team show no team chip. The
  tray follows the board and the goals live and shows nothing while it has no chip.
- **Files and events:** a picture a reply hands over (a chart, for one) shows in place under its paragraph; any other file is a `fill-1` card (a 40 px icon chip in `accent-soft`, the name, the type and size). A card has a download button beside it; a video the browser plays also has a play button before it, which opens the player under the card (read only then) and turns into a close button. A picture opens in the lightbox on every device. In a Bot's chat every card opens in the panel: beside the thread in the wide frame, in the drawer on a phone. Where there is no panel (a group room, the Files page's handed-over list), a card for a file in the company's working folder opens it on the Files page and any other card downloads on press. A file the person sent is a `fill-1` chip in their message that opens the same way, and a picture they sent opens in the lightbox. A routine the Bot set up or a task it opened is one quiet `fill-1` line right after the step that made it; the routine line ends in "Rutinlere bak / See routines". A change it made through a Novogent action to the goals, the board, the routines, the Bots, the operating rules, a budget or the organization is the same line ("Hedefler güncellendi / Goals updated") ending in "Aç / Open", which opens that page. When Hermes's background review saved a memory or changed know-how after a reply, a quiet centred line follows it: a `bot` brain icon, "Öğrendi / Learned" and Hermes's own summary, opening the Bot's memory page. Hermes stores no record of it, so the line lasts while the chat is open.
- **A page a Bot wrote** (a live page or a view) is a card in the reply with 24 px corners, as wide as
  the column up to 960 px or the width the page asks for, with 20 px of padding inside unless the
  page runs to its edges or lays out cards of its own. Its caption and Full screen stand under it.
  What such a page looks like inside is taught by `references/live-pages.md` of the plugin's guide
  and its widgets.
- **Lightbox:** a picture pressed anywhere, and a page's Full screen, cover the app
  window inside the app: a modal dialog on `bg` with the name, a download for a picture and a 44 px
  close button in a top row clear of the window's buttons, the content fitted below. Escape, the close button or a press on
  the empty ground closes it, and focus goes back to what opened it. Nothing a chat shows opens in a
  new window or the system's full screen, which the desktop app and an installed web app have no
  browser controls to leave.
- **Empty chat:** a 96 px face, "Merhaba, ben {name}", the Bot's role, and up to three starter chips.

### 7.3 Bot page

- One page for everything about the Bot, nothing behind an Edit button or a fold. A 640 px column on the page's ground. **Bar:** back on the left only; the small title fades in once the name scrolls under.
- **Hero:** a 104 px live face, the name as the large title, then its purpose (or the live activity while it works, `text-shimmer`), and a 32 px model pill (`fill-2`) that opens the model sheet.
- **Chat:** one primary `lg` button back to the Bot Chat; there is no "new chat".
- **Quick actions:** tiles of the features that have a screen (three to a row on phones, one row when wide): a 32 px icon chip in `accent-soft`, the label, a status note in `ink-3`, a green light when on.
- **This week:** the person's messages this week, a 7-day bar chart with today in the accent, the month's cost (≈ when Hermes estimated it) and the three kinds of work used most. Nothing while the week is empty.
- **Look and instructions:** a section (Roundo title) holding the editor (section 7.4) in a white card, edited in place. Once anything differs from what Hermes keeps, a bar rises at the foot of the screen on the page's ground: "Discard" (secondary) beside "Save changes" (primary), with a failure notice over them that keeps the edit. The bar leaves when the edit is saved or discarded.
- **Details:** a section of its own, always open: profile name, model id, provider and skills as rows of a white card, then what a message sent mid-reply does. Technical words live only here.
- **Manage:** the last section, grouped rows as in Settings (the drawn "31 · Ayarlar"): Export, Share as template and Duplicate, each with a tile icon; Delete alone in a second group in `danger` text. The main Bot has no Delete and says why under the group.
- **Model sheet:** the thinking level (Otomatik, Hızlı, Derin, En fazla) with a one-line hint, a search past 12 models, "Pinned" then one group per connected service (never a login Hermes found from another program), a tick on the model in use and a pin per row. Each row names the model and, in a footnote line, its price per million tokens in and out ("Free" at nothing) and, in `warning`, when a model at its limit is back; a service at its limit says so beside its name. A service of many makers' models shows Hermes's shortlist with "Show N more models" under it, and a search looks through all of them. The arrow keys move between models, and a costly model asks once inline. The Settings pickers (default, helper and backup model) use the same list, with Automatic first for a helper. With nothing connected, the owner gets "Connect a service" to Settings and anyone else is told to ask the owner.

### 7.4 New Bot and the editor

- **Pick:** "Start with a ready Bot or make your own." Template cards two to a row (three from 640 px), cards, a 56 px face, the title and a promise; then "Start from scratch" and a quiet "Import a Bot".
- **Editor:** a preview face (96 px, 72 px on short screens) that cycles the hue on tap; name with a rotating suggestion; a 6-column colour grid of named hues with a colour of its own under it: a swatch that opens the system's colour picker beside a field that takes hex or rgb on Enter or blur, and says how to write one it cannot read; "Look": the slots (Body, Eyes, Head, Face, Neck) as pills over a 6-column grid of the slot's options, each drawn on the Bot itself, with "Nothing" first for what it wears, and "Shuffle", which dresses it at random in its colour; "What is it for?"; "Instructions", the whole SOUL.md in a field that is always there, whatever is chosen under it; "How it answers": a grid of tones with a sample bubble, a segmented length and a field for the person's own rules, which hold together with them. The whole editor wears the chosen hue.
- **Create:** "{name} adlı Bot'u oluştur / Create {name}". Pressed, or "Tell it what to do" on the pick, the page gives way to the making screen (`MakingBot`): the new Bot's 96 px face at work, "{name} hazırlanıyor / Setting up {name}" (it takes focus), a line that a Bot can take up to a minute and that the person may leave, and the steps the server streams on a card, each row an empty `ink-3` circle until it runs, then a spinner with its words in the shimmer, then a `success` check. Past 20 s a footnote says the wait is normal. Done: every row checked, the face plays `done` over a bloom, the title says it is ready, and after a second the Bot's chat opens. A failure brings the editor back with the draft kept and the failure under the button, or the pick with a toast.
- **Delete** (from the Bot page's Manage, never the main Bot): one confirmation naming what goes with it, because it cannot be undone.

### 7.5 Company and Work pages

Every one of them is the shared `Page` (large title, intro, the page's actions beside the title in
the wide frame and in the bar on a phone) with grouped lists and cards on the grey ground. A wide
page that keeps an open item (a decision, a routine, a file, a budget, an organization member)
shows it in a pane beside its list; a phone opens it as its own page or a sheet.

- **Company:** on a phone, `CompanySummary` (the month's spend in `figure` over the budget's meter
  and warning share, then the decisions waiting and the open goals) and the company's pages as a
  `size="lg"` group whose rows say where each area stands; under them the Bots' cards, what waits
  and who works now show only while they hold something, and the goals with the first goal's
  button while there are none. The intro names the company and who works there. In the wide frame a row of four figures
  (spend, decisions waiting, open goals, Bots at work), the areas as cards two to a row, each with
  its own state, and a side card of the Bots at work now and what was decided or reported last.
  While one of Novogent's reviews runs, the Reports row says in the shimmer that its Bot is
  writing it, and the wide Reports card leads with that Bot's face and the same line.
- **Decisions:** `FilterPills` for All, Waiting and Decided, the list, and in the wide frame the
  open decision beside it (the first opens with the page). The detail leads with the ink plate
  (`bg-plate`), then the reason, the options as rows with the recommended one in the ink, and the
  outcome or reversal. A waiting decision in a chat or on the Hub is the same plate inside a
  dashed ink edge.
  A decision that spends money carries its sum in its own currency: at the end of its row's title
  (at the start of the line on a Bot's own decision, whose row ends in its Undo), on the plate in
  Roundo's `figure` size with the few words its Bot gave on what it covers, and on the For you
  card in the figure size beside the title. The plate's second line names the Bot's roster
  section before when it asked, and a decision on a task a Bot handed over names that task and
  the goal it serves among its facts.
- **For you:** everything only the person can settle, newest first, as rows in one card under
  "Seni bekleyenler / Waiting for you": a decision, a Bot's ask and a person asking to message a
  Bot alike, each with its face (the platform's badge at the start corner of a request), the
  pulsing `warning` dot while it is still the person's, its title (a decision's sum at its end)
  and a line with who brought it, what it asks (Onay, Soru, İzin) and when it is due or came.
  Today's answers follow as a second group. A row opens the item (`?open=`): beside the list from
  900 px (the first item still waiting until another is chosen, the open row in `fill-1`, the
  filters by what each asks in the bar), as a page of its own on a phone with Back to the list.
  A decision opens as the Decisions page draws it; a Bot's ask and a request open under the same
  ink plate (the asker, where it sits and when, "Seni bekliyor / Waiting for you" in lime, the
  chat) with their own answers under it, and close to the answered card with Undo once answered.
  Nothing waiting, the Bots look back happy in the list's place, or beside it while today's
  answers stand.
- **Goals:** the goals are rows in one card: the name with its percent in Roundo, a lime meter,
  this week's value against the target with the week's trend arrow, and how many of its cards are
  stuck. A row opens the goal (`?goal=`): beside the list from 900 px (the first goal until another
  is chosen, the open row marked in `fill-1`), as a page of its own on a phone with Edit in its bar.
  The open goal leads with one card of figures: this week's value in Roundo's `figure` size against
  the target, a 10 px lime meter, the percent reached and the week's change as a neutral `fill-1`
  pill (a goal's good direction is not known), and its recent readings as an ink line over a
  `fill-1` area under the target's dashed line, beside the figures in a wide card and under them
  in a narrow one. Under it "Projects" with a tally of the goal's cards by board status, a card
  per project (a folder disc, its count of cards, its "…" menu, a row per handed-over card with the
  Bot's face, who handed it and its status pill), a card of the goal's own work and a dashed row
  that adds a project.
- **Organization:** a phone draws the chart as a tree of cards whose teams fold; the wide frame as
  member cards by line on a canvas the width of the page (`ChartCanvas`): a dotted ground that
  scrolls, drags and zooms (Ctrl or ⌘ with the wheel, and its zoom and fit buttons at the bottom
  start), opening at full size or down to 75% to fit. Both open on a spine down the middle: the
  owner when no one is above them (members with no line hang from the owner), then each member
  that alone heads the level below; the teams under it are the columns, side by side however many
  there are. Cards keep their width at every depth, so a deep team widens its column. A pressed
  member opens in a panel floating over the canvas's end from 1280 px (Escape or its close button
  closes it) and in a sheet below. Under the chart in the wide frame, the chart's recent changes
  (`RecentChanges`): who changed what, when, with Undo on the newest change a superadmin can undo.
- **Operating policy:** a phone shows each part as a card with sheets for its long fields; the wide
  frame lists the four parts beside the open one and saves from beside the title. Beside them a
  `RecentChanges` card of the policy's changes leads with how far the newest change reached (a
  green dot when every Bot has it, an amber one while some have not) and offers its Undo.
- **Views:** the views Bots registered are rows in one card, the title over its use in `ink-2`. A
  row opens the view (`?view=`): beside the list from 900 px (the first until another is chosen),
  with the views' `RecentChanges` under the list, and as a page of its own on a phone with Remove
  in its bar. The open view leads with a card that draws it on its sample data as a reply would,
  then a card of facts: the name a reply writes, in mono, the fields of its data as `fill-1` pills,
  and who registered it when. Remove asks nothing, since the change log undoes it.
- **Budget:** the month's spend on the ink plate; in the wide frame the month's days as bars beside
  it and every budget in one table (`FilterPills surface="card"` for Bots and Teams) with the open
  budget in a panel; on a phone each budget opens in a sheet. A team's row is marked by its lead's
  face, or the person's picture or initial, and names its Bots. A segmented track over the page
  (`surface="ground"`) switches between this month and last month; last month is read only: the
  plate says "{Month}, tamamı / All of {Month}", whether the limit was reached and how many Bots a
  budget stopped, and each Bot's row its spend against the budget as it stood when the month ended.
  A month the server kept nothing of says so in an empty state.
  A Bot whose model no budget counts (a plan, or no price) says so on its row in `ink-2`; where
  the model's service reports a plan, the row and the sheet's model list show the settings'
  `PlanLine` instead ("ChatGPT planı:" and its gauge with what is left and when it resets).
  Pause all sits beside Usage (a white pill in the wide frame, a raised disc on a phone) and pauses
  every Bot at once with no confirmation, since Resume undoes it; while the company is paused a
  `warning` notice with Resume (the ink pill) leads the Budget page, the routines, and a Bot's chat
  and a group above the composer, and the rail shows Work paused over the spend.
- **Reports:** on a phone each report's row adds its first paragraph in one `footnote` `ink-2`
  line. Reading aloud has one look per place: the lime disc and "Dinle / Listen" under a phone's
  scorecard, a white pill naming the voice on the wide scorecard, and the main action (ink pill,
  lime disc) on a report; a reply in a chat keeps the quiet icon among its actions.
- **Work** (a phone's tab): the large title is Work and a raised switch of links under it moves
  between the board, the routines and the files (`WorkSection`, `WorkSwitch`, `useWorkTitle`). The
  **board** takes the island's whole width in the wide frame: `FilterPills` of the Bots, then
  the columns, those holding cards sharing the width at 228 px or more, the empty ones slim strips,
  scrolling sideways once they no longer fit; a phone picks one column with pills and lists its
  cards. **Routines** group by when each runs next (today, this week, next week, later, done); a
  paused routine keeps its place by when its schedule would next fire, its face faded and its line
  saying Paused, and a paused one-off whose time has passed sits with the done. **Files** open on an overview of folders, handed-over and recently changed files; the
  wide frame adds a places column and, from 1280 px, a 380 px preview pane. A folder's tile and its
  Size column say how many items it holds; Handed over in the places column carries its count in
  the lime; the preview's facts end with Made by, the author of the file's last change when the
  working folder is kept in git.

Detailed specs live in the work records (`docs/work/`).

### 7.6 Search and commands

- **Opens from anywhere:** ⌘K on Apple devices, Ctrl+K elsewhere, and the ⌘ mark on the rail
  (wide) or the home's bar (phones). The roster's own search field stays the roster's filter.
- **Phones:** a full-screen sheet on `bg`: the field (`fill-1`, 40 px, 16 px text) with Cancel in
  the accent. **Wide:** a 640 px `elevated` dialog 12 % from the top, `xl` radius, `shadow-float`,
  a 56 px field without a well, Esc caps on the right, and a footer of key hints under a hairline.
  It fades in (220 ms; opened by a shortcut it does not move).
- **Rows** (44 px, 52 px on touch): a 28 px Bot face or a 28 px icon chip (`fill-2`, or
  `accent-soft`), the title in subhead medium with
  the matched letters semibold, one footnote line in `ink-2`; a passage names its chat after the
  Bot in `ink-2` regular and takes two lines with the searched words in `ink` semibold. A tick marks the choice in use; key caps show a command's
  shortcut on a fine pointer. The highlighted row is `fill-2`.
- **Sections** under footnote headers (caption from 900 px): Recent or the first Bots, and
  Suggested, before anything is typed; then Bots, Pages, Commands, Routines and Messages. A section
  still loading shows a quiet row with its words; one that failed shows a row that retries.
- **Nothing found:** "No results for “q”" with one line of what to try, centred.
- **Landing on a passage:** the chat scrolls the message to the middle and washes the searched
  words in `selection` until the next key or tap.
- **Shortcut sheet** (⌘/Ctrl+/, fine pointers only): one grouped list per place (Anywhere, In a
  chat, In search), each row the action and its key caps (24 px, `sm` radius, `fill-2`).

## 8. Words

- Short, warm, plain, sentence case. No exclamation marks except real celebrations. No emoji in UI.
- Errors say what happened and what to do: "Hermes'e ulaşılamıyor. Çalıştığından emin ol, sonra
  tekrar dene."
- **Use:** Bot, Sohbet, Grup, Rutin, Görev, Karar, Hedef, Model, Sunucu.
- **Never on main screens:** profile, session, toolset, skill, cron, MCP, token, provider, gateway,
  approval mode. These appear only on detail pages.
- Tool activity is present tense while running and past tense when done ("Web'de arıyor" → "Web'de
  aradı").
- Times read like a messaging app: "şimdi", "4 dk", "Dün", "Salı", "12 Eki".
- Typographic quotes and apostrophes (’ “ ”) and a single-character ellipsis (…).

## 9. Accessibility

- 44 px targets; inputs at least 16 px; text contrast as in 2.1 and 2.2.
- Visible 2 px focus ring on `:focus-visible`; everything keyboard reachable; Esc closes the top layer
  before it stops a reply.
- The ring follows the keyboard: after a press (`data-input="pointer"` on html, set by
  `apps/web/src/lib/last-input.ts`) only a text field keeps one, and a key brings every ring back.
  `apps/web/src/index.css` redefines the `focus-visible` variant for this, so a focus style uses
  `focus-visible:` or `has-focus-visible:`; an arbitrary `has-[:focus-visible]:` skips the rule.
- Every screen has an `sr-only` `<h1>`. The thread is `role="log"`; the live work line is
  `aria-live="polite"`; errors are `role="alert"`; skeletons carry sr-only "Yükleniyor" text.
- Icon-only buttons have `aria-label` and `title`.
- Dynamic Type, VoiceOver and TalkBack are fully supported on mobile.

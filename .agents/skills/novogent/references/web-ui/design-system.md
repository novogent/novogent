# Novogent design

The design system every Novogent client follows: web, iOS, Android and desktop. Tokens live in `packages/tokens`; this file says what they mean and how screens use them. Motion has its own file: [motion](motion.md).

## 1. Stance

- **Calm, precise, alive.** If something can be removed, remove it.
- **One thing per screen.** Each screen has one obvious action. Secondary actions live in sheets.
- **Alive, not busy.** Motion carries meaning: a Bot's face shows what it is doing; new text rises in.
- **Human words.** No backend vocabulary on main screens (see 8).
- **Phone first, desktop great.** Design at 375–430 px first, at the phone's sizes. From 900 px with a mouse the app gets the wide frame (section 5) and the dense sizes of a work tool: 32 px controls and 13 to 14 px text, so a wide window holds a working day's worth of rows.
- **Light and dark are equal.** Semantic tokens only; never a hard-coded grey.
- **Grey ground, white cards, one lime highlight.** Pages are a cool grey ground with white cards on it; controls are the ink, white and greys. One highlight, lime (`highlight`), marks where the person is and what is theirs: the current rail item, a count of what waits for them, Give a task, today's work and the composer's microphone; it is never a page fill or a decoration. Other colour appears only where it carries meaning: a Bot's face in its own colour, a mention's name in its Bot's, the company's tile, the stripe and the clock's rim on a routine's result (section 7.2), the blue of keyboard focus and selection, and the status colours (`danger`, `success`, `warning`, `info`). A screen never takes a Bot's colour: no tinted buttons, washes or glows. The Novogent mark's ball takes the lime and the mark appears at the head of the rail, in the header and on sign-in.
- **What a Bot sends takes every colour.** The rules above are the app's own: its frame, pages and controls. Inside a message, the content a Bot made (a chart, a diagram, a widget, a picture) is coloured as its data needs, with as many hues as it has series, shares or states; the data palette (`data-1` to `data-8`) gives it hues that read in both themes, and a widget may bring its own. The bubble, cards and controls around that content stay the app's.
- **The Novogent mark** is a Bot drawn by the Bot face (section 6): the plain head with its antenna, smiling with the eyes a Bot shows when its work is done (`NOVOGENT_FACE` in `packages/avatar`). The head, its eyes cut out, is in the ink of the ground it stands on, and the antenna's ball in the highlight's lime (`--ng-mark`): the lime itself on a dark ground, and on a light one the lime darkened to 3:1 on white (`oklch(0.64 0.17 126)`), where the lime itself fades. The app icon is the whole mark, ball included, in `highlight-ink` on a rounded `highlight` tile. One drawing, `MARK_PATHS` in `packages/avatar`, with its colours in `NOVOGENT_MARK` and the tile in `APP_ICON` in `packages/tokens`, serves every place: `NovogentMark` on the web, the desktop shell's icons and address page, the icons in `apps/web/public` (`logo.svg`, and `app-icon.svg`, from which the PWA icons and the tab icon are generated), which `pnpm --filter web icon` writes, and the phone app's icons in `apps/native/assets/images`, which `pnpm --filter native icon` writes.

## 2. Colour

### 2.1 Neutrals

Dark follows the system unless the user picks a theme (`html[data-theme=light|dark]`). The dark block is declared twice with the same values: under `prefers-color-scheme: dark` scoped to `:root:not([data-theme=light])`, and under `[data-theme=dark]`. The neutrals lean a hair toward violet (hue 286, chroma under 0.01), so the grey reads cool beside the lime.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `bg` | `oklch(0.951 0.004 301)` | `oklch(0.155 0.004 286)` | the grey ground of a page, `theme-color` |
| `elevated` | `oklch(1 0 0)` | `oklch(0.224 0.008 286)` | cards, sheets, menus |
| `elevated-hover` | `elevated` 5 % to `ink` | the same | a pressable card under the pointer |
| `sunken` | `oklch(0.968 0.003 286)` | `oklch(0.18 0.005 286)` | wells: code, command previews |
| `panel`, `panel-card` | white, `oklch(0.968 0.003 286)` | `elevated`, `oklch(0.271 0.009 286)` | a white panel inside the ground (`.scheme-panel`) and the cards on it |
| `frame` | `oklch(0.179 0.006 286)` | the same | the wide frame around the page |
| `plate` | `frame` | `oklch(0.296 0.011 286)` | the ink plate a summary or waiting decision leads with |
| `highlight` | `oklch(0.913 0.185 118)` | the same | lime: the current rail item, counts, Give a task |
| `highlight-ink` | `oklch(0.179 0.006 286)` | the same | words and icons on `highlight` |
| `highlight-edge` | `highlight-ink` | `highlight` | the edge of a small lime mark (the open topic's stop) |
| `lifted` | white | `elevated` 14 % toward `ink` | the current item's pill on a `fill-1` ground inside a card |
| `ink` | `oklch(0.179 0.006 286)` | `oklch(0.965 0.003 286)` | primary text |
| `ink-2` | `ink` at 70 % | `ink` at 68 % | secondary text (≥ 4.5:1 on bg) |
| `ink-3` | `ink` at 62 % | `ink` at 56 % | tertiary text, placeholders, times |
| `fill-1` | `ink` at 4 % | `ink` at 5 % | a reply card, quiet chips, hovered rows |
| `fill-2` | `ink` at 7 % | `ink` at 9 % | pressed rows, a segmented track |
| `fill-3` | `ink` at 11 % | `ink` at 14 % | the current rail item, a switch that is off |
| `line` | `ink` at 10 % | `ink` at 12 % | hairlines |
| `line-strong` | `ink` at 15 % | `ink` at 18 % | separators and strong edges |
| `field` | `oklch(1 0 0)` | `oklch(0.18 0 0)` | a field's ground |
| `field-line` | `oklch(0.885 0 0)` | `oklch(0.5 0 0)` | a field's edge (3:1 on its ground) |
| `bubble` | `ink` | `ink` | the person's own message, `accent-ink` words |
| `glass` | `bg` at 76 % | `bg` at 76 % | floating bars (blur 20 px, sat 170%) |
| `scrim` | `ink` at 34 % | black at 55 % | behind sheets |
| `focus-ring` | `oklch(0.504 0.199 259)` | `oklch(0.7 0.158 259)` | keyboard focus, a focused field's edge |
| `selection` | `oklch(0.9 0.05 255)` | `oklch(0.35 0.07 255)` | selected text, a selection box |
| `danger` | `oklch(0.53 0.21 25)` | `oklch(0.68 0.18 25)` | errors, destructive actions |
| `danger-ink` | white | `bg` dark | words on a solid `danger` fill |
| `success` | `oklch(0.5 0.13 150)` | `oklch(0.72 0.14 150)` | live dots, done marks |
| `warning` | `oklch(0.54 0.15 65)` | `oklch(0.81 0.14 75)` | warnings, "waiting for you" |
| `info` | `oklch(0.504 0.199 259)` | `oklch(0.7 0.158 259)` | an update waiting to install |
| `*-soft` | solid tints at L 0.955 | solid tints at L 0.27 | a status notice or pill's ground |
| `code-keyword` | `oklch(0.5 0.17 300)` | `oklch(0.78 0.13 300)` | code in replies: keywords |
| `code-string` | `oklch(0.5 0.13 150)` | `oklch(0.8 0.13 150)` | code: strings |
| `code-number` | `oklch(0.52 0.13 55)` | `oklch(0.8 0.12 65)` | code: numbers and literals |
| `code-name` | `oklch(0.5 0.12 250)` | `oklch(0.78 0.1 250)` | code: function and section names |
| `code-type` | `oklch(0.5 0.085 200)` | `oklch(0.8 0.1 200)` | code: types and built-ins |
| `data-1` to `data-8` | eight hues, L 0.56 to 0.64 | the same hues, L 0.7 to 0.82 | a Bot's content: chart series and slices, widget data |

The `code-*` colours are only for highlighted code on `sunken`, where each measures at least 4.7:1 (light) and 9.6:1 (dark); comments use `ink-2`, a diff's added and removed lines `success` and `danger`.

The `data-*` colours are for the content of a Bot's message and the stripe and the clock's rim on a routine's result (`data-1` to `data-7`; red says a run failed), never the app's own controls: Mermaid charts draw their slices and series in them, in order, and a live widget's frame hands them to the page as `--chart-1` to `--chart-8`. Each measures at least 3:1 on `sunken` and `elevated` in both themes, the contrast a chart's marks need; a label on a filled slice takes the ink that reads on it (`inkOn`).

The accent tokens are the ink: `accent` fills a primary button, a switch that is on, a checked box, the current phone tab and a chosen filter pill, with `accent-ink` (white in light, the dark ink in dark) on it; `accent-hover` is the accent mixed 14 % toward `bg`; `accent-soft` is `ink` at 7 % (12 % dark), a quiet selected ground. Text on a `*-soft` status tint is `ink`; the status colour there is for the icon.

Base rules: selection uses `selection`; `:focus-visible` is a 2 px `focus-ring` outline offset 2 px; `touch-action: manipulation`; no tap highlight; `overscroll-behavior: none`; thin `fill-3` scrollbars. The app's own words (the rail, rows, buttons, labels, titles, menus) take no text selection, as in a native app; what a person may copy does: text fields, `code`, `pre`, `kbd`, `samp` and `output`, and what its owner marks `select-text`: a reply's Markdown, a person's message, a file's content, and the long words a person or a Bot wrote on a page (a card's instructions and comments, a routine's instruction and runs, an ask's question, a decision's reasons, a skill, a template, a memory) and the values a person pastes elsewhere (an address, a folder, a profile's facts, a commit). A new block of such words is marked the same way.

**Schemes.** `.scheme-dark` gives a subtree the dark palette in either theme; the wide frame wears it, because it is black in both. `.scheme-light` gives it the light one, for the drawing of a Bot's page that is measured in both themes whichever the person uses. `.scheme-page` gives a subtree inside the frame the page's own palette back, for the open tab that joins the page. `.scheme-panel` turns a subtree into a white panel inside the grey ground: its `bg` becomes `panel` and its cards `panel-card`, so a Bot chat beside the list reads as white with grey bubbles while a phone's chat stays grey with white ones. `.on-light` and `.on-dark` set the ink for a surface of a colour of its own (the company tile).

### 2.2 Bot and company colours

Every Bot owns a hue angle (0–360) or a colour of the owner's own, and so does the company. The colour is the Bot's identity and shows only in its face (section 6), in the swatches that pick it and in a mention of it; the company's shows only in its tile at the head of the rail and in the desktop company switcher, with its logo on it once there is one. `hueHex(hue)` gives the swatch colour of a palette hue, the same colour the face's body takes.

**Palette** (`packages/tokens`): `265, 240, 215, 190, 165, 140, 95, 65, 40, 15, 345, 300`. The main Bot defaults to 265. A Bot without a stored hue gets `palette[fnv1a(id) % 12]`, so the same Bot has the same colour on every device.

### 2.3 Surfaces

Back to front: `frame` (wide only) → `bg` (the page's grey ground) → `card` → `elevated` (sheets, menus) → `glass` (the tab bar, floating controls, toasts) → `scrim` + sheet. A card is white `elevated` on the grey ground with `3xl` corners and a 4 % edge that keeps it on a white sheet (the `card` utility; forced-colours mode gives it a border). Inside a card, tiles and wells are `fill-1` or `fill-2` with `xl` corners. The person's own message is the `bubble` utility: the ink as its ground and the accent's words, a mention in it taking the other theme's lightness. Grouped lists, empty states, failures and the panels of settings and company pages are cards. A pressable card turns `elevated-hover` under the pointer. Separators inside a card are 1 px `line` hairlines. A bar content scrolls under (a page's, the phone chat's) is transparent at rest and, once content is under it, takes its scheme's ground and fades 24 px into the content below, as the composer's dock does over the chat's end: no plate edge and no hairline (`scroll-edge` with `data-scrolled`, 300 ms). Write `-webkit-backdrop-filter` before `backdrop-filter`. A row that scrolls sideways with its scrollbar hidden (the Files places, the chat's chips) fades 24 px at the edge where more lies beyond, and not at all when it fits (`scroll-fade-x`).

### 2.4 Controls that open

Every list, menu, panel, date and time a person opens is a Novogent component on `elevated`: 12 px radius (`rounded-lg`), `shadow-float` (which draws its edge), 4 px padding and `control-row` rows (44 px by touch, 32 px with a mouse) with 8 px corners that turn `fill-2` when highlighted, with a check on the chosen one. The browser's `<select>` list and its date and time pickers never appear: they draw in the system's colours, outside both themes, and differ in every browser (the `native-picker` validator).

| Job | Component |
| --- | --- |
| One value from a list | `Select` (`@novogent/ui/components/select`) |
| An action from a list | `DropdownMenu` with `MenuContent` and `MenuItem` from `apps/web/src/components/shell/menu.tsx` |
| A right click or a held finger | The same `DropdownMenu` the item's "…" button opens, opened by the click or the hold |
| A panel beside its trigger | `Popover` (`@novogent/ui/components/popover`) |
| A day | `DateField` (`apps/web/src/components/date-field.tsx`) |
| A time of day, to any minute | `TimeField` (`apps/web/src/components/time-field.tsx`) |

A `Select` of eight or more choices opens with a search field over its list that narrows it by label and detail, ignoring case and accents; a shorter list jumps to the letters typed. A choice may carry a 24 px picture and a quieter second line: a Bot is chosen by its face, its name and what it is for (`useBotOptions` in `apps/web/src/components/bot-options.tsx`), and the trigger shows the chosen face. A `bare` trigger drops the field's look for a choice drawn as a pill or a name in a line, such as the card's assignee. A control never rounds or narrows what a person can pick to stay simple: a time is any minute, not every 15 minutes. When no component fits, build one in `packages/ui` on its Base UI part, styled from the tokens. A popup that can open inside a sheet takes the `container` from `useDialogContainer` (`@novogent/ui/hooks/use-dialog-container`), because a modal `<dialog>` makes a popup portaled to `body` inert. The file chooser and the colour picker open system dialogs with no in-page counterpart and stay.

## 3. Type

- **Font:** Inter Variable; fallback `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`. Page and sheet titles are Roundo Variable (`font-heading`), set once by `Page` and `Sheet`; Roundo has no ₺, which Inter draws. Mono: `ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace`.
- **Two weights:** 400 and 500. `font-semibold` resolves to 500, so a screen never draws heavier.
- Antialiased; body tracking −0.011em; features `cv11, ss01`.

Each role has two sizes. Touch is the phone's scale; compact applies from 900 px with a fine pointer (`@media (min-width: 900px) and (pointer: fine)`, the `compact:` variant in classes).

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

Each role carries its tracking, so a screen never sets letter spacing: −0.003em for `footnote`, −0.009em for `subhead`, −0.011em for `body`, −0.015em for `title` and −0.02em for `headline` and `large`; `title`, `headline` and `large` are medium; `figure` is regular at −0.03em. A code read letter by letter (a pairing code) takes `tracking-code`. Buttons are medium. Assistant prose is `body` with line height 1.6. A field's text stays at least 16 px under a finger, which stops iOS zooming. A text-size setting scales the root font size (0.9, 1, 1.1, 1.2, 1.3); everything is in rem. Only these eight roles exist in client code: the `design-scale-bypass` validator refuses `text-sm`, `text-[13px]` and arbitrary tracking.

## 4. Space, radius, shadow

- **Spacing:** 4 px scale. On a phone the cards stand 16 px from the screen's edges and the words over them (the title, a section heading, a list's label) 20 px. Reading column `max-width: 46rem` with 16 px padding on phones and 24 px from 640 px.
- **Control heights** (`h-control-*`, `size-control-*`): touch `sm` 32, `md` 44, `lg` 50, a field 44 and a menu row 44 px; compact `sm` 28, `md` 32, `lg` 36, a field 32 and a menu row 32 px.
- **Thread rhythm:** 24 px between exchanges, 16 px between a message and its reply, 12 px between blocks of one reply.
- **Radii:** `sm` 6, `md` 8, `lg` 12, `xl` 16, `2xl` 20, `3xl` 24, `full`, and `face` (32 %, the Bot face's squircle). A chip, a key cap or a menu row is `sm` or `md`, a field, a menu and a popover `lg`, a tile inside a card `xl`, the composer and a white panel inside the ground `2xl`, a card, a list group, the page's island and a sheet `3xl`; buttons, pills, rail items and tabs are `full`. The person's bubble is `2xl` with an `sm` corner at the bottom end. A surface inside another is concentric: outer radius = inner radius + the padding between them (a `p-1` menu of `lg` holds `md` rows).
- **Shadows:** `card` (a card's faint edge), `field` (a 1 px drop under a field or a button), `float` (menus, popovers, the composer, a switch's thumb) and `sheet`. Each draws its own edge, so a shadowed surface takes no ring. A separator is a hairline (`hairline-t`, `hairline-b`); between a list card's rows it is `separator-t`, 16 px in from both edges. An outline is a `line-strong` ring, keyboard focus a 2 px `focus-ring` outline.
- **Off the scale:** an arbitrary radius, text size, tracking or shadow fails the `design-scale-bypass` validator; add a step to `packages/tokens` with its meaning here instead.

### 4.1 Shared controls and page parts

Every screen draws these from one owner, so a button or a page header looks the same everywhere. The table names the web's owners; the phone app's are in `packages/ui-native/src/components`.

| Part | Owner |
| --- | --- |
| A button with words | `Button` / `buttonVariants` (`@novogent/ui/components/button`) |
| A round button holding one icon | `IconButton` / `iconButtonVariants` (same file), with `label` as name and tooltip |
| A page's main action | `MainAction`, or `mainActionClass` and `MainActionIcon` on a link (same file) |
| A count of what waits | `CountPill` and `CountBadge` (`apps/web/src/components/shell/chats-badge.tsx`) |
| A message's bubble | `PersonBubble` and `botBubble` (`apps/web/src/components/chat/bubbles.tsx`) |
| On or off | `Switch` (`@novogent/ui/components/switch`) |
| One of two to four choices | `Segmented` (`@novogent/ui/components/segmented`), the ink pill; `look="view"` raised |
| A number set by eye | `Slider` (`@novogent/ui/components/slider`), its name and value over the track |
| Filters over a list | `FilterPills` (`@novogent/ui/components/filter-pills`), ink when chosen; `surface="card"` |
| A labelled field | `Field`, `Input`, `Textarea` (`@novogent/ui/components/field`) |
| A search over a list | `SearchField` (`@novogent/ui/components/search-field`), the white pill; Escape clears it |
| A page: bar, large title, intro | `Page` and `Section` (`apps/web/src/components/page.tsx`) |
| A grouped list | `ListGroup`, its rows and `Tile` (`apps/web/src/components/settings/list.tsx`) |
| What is left of the connected plans | `PlanLimits`, and `PlanLimitsPanel` on the frame (`apps/web/src/components/settings/plan-limits.tsx`) |
| Loading, failure, notice, empty | `ListSkeleton`, `LoadError`, `Notice`, `EmptyState` (`apps/web/src/components/states.tsx`) |

- **Buttons** are pills. `primary` is the ink with `accent-ink` words and a `field` shadow, for the screen's one main action; `secondary` is a faint `fill-1` grey with no edge, `fill-2` under the pointer; `quiet` and `accent` are text actions. A destructive end takes two presses: `quietDanger` (`danger` text, a `danger-soft` wash on hover) opens the confirmation, and `danger` (a solid `danger` pill with `danger-ink` words) is the press that destroys, its sheet's last button. Sizes follow the control heights: `sm` inside rows (its target reaches 44 px by touch), `md`, `lg` full width for the main action of a sheet or at a phone screen's foot, and `form` for a form that is one part of a page: full width on a phone, 32 px high and as wide as its words in the wide frame. `busy` puts a spinner in place of the icon and keeps the button unpressable. Icon buttons are `sm` in dense bars, `md`, and `lg` (44 px, 36 px compact), in `quiet`, `accent`, `filled` (a `fill-2` grey), `soft` (the faint `fill-1` close disc on a card), `primary` or `raised`, a white disc on the grey ground that Back and every action of a page's bar take.
- **Filter pills** show a count only above zero, without a dot at zero. They go back to their first option (All) when the chosen pill is pressed again; `reset` names another option or none, for pills that pick one view among several. A pill's dot breathes with `pulse` for what waits for the person, and holds still under reduced motion.
- **A page's main action** beside its large title (New goal, New task, Upload) is `MainAction`: the ink pill, 44 px, its words in 15 px, and a 34 px lime disc holding the icon at its end.
- **Counts** of what waits for the person are a `CountPill` in `highlight` with `highlight-ink` digits, beside a name or on an icon's corner (`CountBadge`); a count that only informs takes the pill's `quiet` grey.
- **Fields** (`field-surface`) are `field` grounds with a 1 px `field-line` edge, `lg` corners and a `field` shadow; hover lifts the ground to `field-hover`; focus turns the edge `focus-ring` with a 3 px halo of it; an invalid field has a `danger` edge and its error under it, announced. The label is `subhead` medium in `ink` above the field, flush with its edge, with hint and error under it in `footnote` `ink-2`.
- **Page:** on a phone, a 52 px bar 16 px in (Back, the small title that fades in once the large title scrolls under, the page's icon actions as white discs), then the large title in Roundo 8 px under it with an optional 13 px intro and a labelled action beside it, then the sections, 16 px apart (24 px in the wide frame). In the wide frame a page the rail opens (its pages and Settings) has no bar, since the rail lights its place and holds back and forward: the title row stands 36 px down (8 px under the frame's black where that covers the island's corner) and 32 px in from the island's sides, its actions at the row's end; a page under one keeps the bar for Back. Columns are 640 px (`column`), 1120 px (`wide`, a page drawn across the island) or the island's width (`full`). A `fill` page holds the island's height and never scrolls as a page; its parts scroll on their own, as the wide board's columns each do under their heading.
- **Heading levels:** the page's `large` title, then a `Section` heading in Roundo `title` at the column's edge with an optional count or link at its end, then a list's medium `footnote` label in `ink-2` just inside the card's edge. A grouped list is titled by its `ListGroup` label, never by a hand-made heading. Its rows (48 px, 15 px words, a 13 px value) lead with a `Tile`, a faint `fill-1` square holding the icon in the ink (32 px), and the separator between rows starts where the words do; a section's pages (the Company's) are a `size="lg"` group, 64 px rows with a 44 px tile and the name in Roundo.

## 5. Layout

| Width | Layout |
| --- | --- |
| < 900 px | stacked pages, bottom sheets, large titles, bottom tabs |
| ≥ 900 px | black frame: rail + list (chats) + chat panel, the page island, centred dialogs |
| `(pointer: coarse)` | 44 px hit areas; Enter adds a newline, ⌘/Ctrl+Enter sends |
| `(hover) and (pointer: fine)` | hover styles and quiet hover actions |

Crossing 900 px never remounts anything: open sheets and half-typed text survive a rotation. Screens use `100dvh` minus the on-screen keyboard and respect safe areas.

**Screen edges.** The page reaches the screen's edges (`viewport-fit=cover` in `index.html`), and only then does an iPhone report its insets, so what stands at the bottom ends at `max(env(safe-area-inset-bottom), <its own gap>)`, clear of the home indicator. On a phone on its side `Shell` keeps the pages clear of the camera, and one rule in `index.css` keeps every sheet clear.

**Phone tabs.** Below 900 px the top-level pages carry a 64 px white pill floating 16 px above the safe area, 16 px from the sides, with `shadow-float` and 6 px inside it: Bots (`/`), For you (`/waiting`, with the count of what waits for the person), Work (`/board`, current on the board, the routines and the files, which a segmented switch under the large title moves between) and Workspace. Each tab is a 20 px icon over its `tab`-size name; the current one is a pill of the `accent` with `accent-ink` words. Beside the pill, 8 px apart, a 64 px round `highlight` button opens Give a task. Under them the list fades into the ground, a 128 px gradient from transparent to `bg` at 70 %. All three step away while the on-screen keyboard is open. Give a task's sheet takes files: under its words a paperclip (a 44 px white disc) and one white pill per file (its icon, name, size and a remove cross); wide, "or drop a file here" ends the row, and a file dropped anywhere on the sheet attaches. On send each file uploads to the working folder's `attachments/` and the task names its path for the Bot. A tab page's bar starts with the menu, the company's 44 px round tile with the menu's mark in the ink at its corner, in place of Back, and ends with search (the palette, a magnifier on a white disc under a finger); the large title follows in Roundo. The menu is the wide frame's rail in an 18rem drawer from the start edge on the frame's black, its end corners `3xl`: the workspace row (56 px, a 40 px tile), Chats and personal pins as 40 px rows, then under a hairline Work paused while the company is paused (its icon in `warning`), More and Settings; search is the bar's. It is a modal dialog that a link, Esc or a press on the scrim closes. Popups opened in it render inside it (`PopupLayer`).

**Wide frame.** From 900 px the frame is `frame` black in both themes and wears `.scheme-dark`: the page rail, open at 288 px or folded to its icons at 56 px, and beside it an island 8 px from the frame's edges with `3xl` corners in the page's own theme. On the chat pages the island holds the list of Bots on its grey and the routed page in a white `.scheme-panel` 8 px inside it with `2xl` corners; elsewhere it holds the page alone, 32 px inside it at most 640 px wide (`Page width="column"`), 1120 px (`wide`) or across the whole island (`full`: the board and files). Rail rows are 38 px pills in 14 px words at 78 % of the ink with an 18 px icon at 60 %; the current one has no fill: its icon turns lime (`--ng-mark`) and its words are medium in the full ink. A count at a row's end is a 20 px `highlight` pill. Search stands first, a button drawn as a field: a 38 px pill on `fill-1` with an inset `line-strong` ring, its words at 60 % and its keys at the end. Chats stays first of the pages. Pins default to For you, Board, Routines and Files. The workspace button opens the account panel under itself, or as a full-width sheet on the phone. The panel continues the frame: `frame` black in both themes, 340 px wide with `3xl` corners, a 16 % ring of the ink and 6 px around its content. The desktop app's workspaces stand on the black, with "Çalışma alanı ekle / Add a workspace" as their last row, a single workspace needing that row alone. Under them, still on the black, stand the subscription limits: a `footnote` label, then one 48 px row (56 px by touch) of two lines per account, the least left first: its name and the percentage left, then under them its tightest window (when it starts again once under 20 %) and a 64 px bar of what is left (`success`, `warning` under 20 %). An account at its limit or signed out says so in `warning` on the second line instead. A row opens its service in Settings, which shows every window, and past five and a half rows the list scrolls. Then the person has an `elevated` card in the page's own theme with `2xl` corners: the profile row, then Theme (a segmented track of icons), Text size (a slider between a small and a large "A", which applies when the thumb is let go) and Language (a select) with their names at the start and 168 px controls at the end, then Settings, Security and Sign out side by side, each an icon over its words, which wrap and are never cut. The sheet and the folded rail's panel lead with the workspace's logo and name. Edit menu in More, in the account's Appearance group and in search opens an 800 px sheet of list cards, the groups beside More's pages (over them on a phone). A page or a group is dragged by its grip to a line that marks its place, onto More to hide it, or a page onto the dashed "Grup ekle / Add group" to start a group; each row's "…" menu makes the same moves without a drag. A named group has a medium `footnote` label in `ink-2` at the foot of a row's height. Folded, only the icons remain. More holds everything else as the rail's own rows, the icon first and the open page lime, under `footnote` titles that say what the pages are for (Günlük iş / Day to day, Yönetim / Management, Bot'ları yönlendir / Guide your Bots, Çalışma alanını kur / Build your workspace), then Apps and Views. More stands at the rail's foot, right over Settings, so it keeps its place whatever is pinned, with a chevron at its end. Pressed, it opens upward in the rail itself: the list stands over its row in the rail's rows and labels, ending with Edit menu, and stays open from page to page until the person closes it. No pin moves; the list takes the free height and scrolls within it, and only a short window makes the pins scroll too, to leave the list 12rem. A hairline parts the list from the pins. Open, the lime icon is on the page's own row and not on More. The folded rail has no room for titles, so there More opens a menu beside it, growing upward, its titles in two 14.5rem columns past eight rows. While an app is open, the pages its manifest lists stand under its row as rows of the rail's height with their names in line with the app's, in `ink-2`; the lime icon stays on the app's row and the open page takes a list's selected fill (`fill-2`, medium, `ink`), as an open Bot's topic does under its row. Folded, the pages are not shown; in More they follow the open app's item, indented. Under 900 px the app's screen shows them as filter pills over its frame, the app's title first for its home, as the board picks its view.

**Touch targets:** 44 px minimum under a finger. Buttons follow the control heights (section 4); a compact control keeps its 44 px target only by touch. List rows are at least 52 px by touch and 44 px compact.

**Back:** every page that has one shows the same control at the left of its bar: a chevron on a 44 px white disc named "Geri / Back" (`BackButton` in `apps/web/src/components/back-button.tsx`). In a Bot chat or one of its topics, Back always opens the home roster (`/`), where the menu button is visible. Elsewhere it returns to the previous page. On a page the app opened first (a notification, a link from outside, a new tab) it goes to the page this one sits under, in place of this one: a file to its folder, a Bot's subpage to the Bot page, a settings screen to Settings. Moving between siblings in place (the next file) replaces the page, so Back leaves them for where they were opened. A step inside a sheet, a panel or the welcome flow keeps its own control; the tab pages on phones have none.

## 6. The Bot face

[The Bot face](design-bot-face.md) holds the figure, its sizes and its states.

## 7. Screens

- 7.1 Bots (home), 7.2 Bot chat, 7.3 Bot page, 7.4 New Bot and the editor: [home, Bot chat and Bot pages](design-screens-bots.md).
- 7.5 Company and Work pages, 7.6 Search and commands: [Company and Work pages, search](design-screens-company.md).

## 8. Words

- Short, warm, plain, sentence case. No exclamation marks except real celebrations. No emoji in UI.
- Errors say what happened and what to do: "Hermes'e ulaşılamıyor. Çalıştığından emin ol, sonra tekrar dene."
- **Use:** Bot, Sohbet, Grup, Rutin, Görev, Karar, Hedef, Model, Sunucu.
- **Never on main screens:** profile, session, toolset, skill, cron, MCP, token, provider, gateway, approval mode. These appear only on detail pages.
- Tool activity is present tense while running and past tense when done ("Web'de arıyor" → "Web'de aradı").
- Times read like a messaging app: "şimdi", "4 dk", "Dün", "Salı", "12 Eki".
- Typographic quotes and apostrophes (’ “ ”) and a single-character ellipsis (…).

## 9. Accessibility

- 44 px targets; inputs at least 16 px; text contrast as in 2.1 and 2.2.
- Visible 2 px focus ring on `:focus-visible`; everything keyboard reachable; Esc closes the top layer before it stops a reply.
- Nothing cuts or covers the ring. A row from edge to edge of a clipping card, and an item that fills a scrolling strip, draws it inside (`focus-visible:-outline-offset-2`); a scrolling row of pills keeps 4 px of padding for it; `scroll-padding` in `apps/web/src/index.css` stops what the keyboard reaches clear of the sticky bar and the tab bar.
- The ring follows the keyboard: after a press (`data-input="pointer"` on html, set by `apps/web/src/lib/last-input.ts`) only a text field keeps one, and a key brings every ring back. `apps/web/src/index.css` redefines the `focus-visible` variant for this, so a focus style uses `focus-visible:` or `has-focus-visible:`; an arbitrary `has-[:focus-visible]:` skips the rule.
- Every screen has an `sr-only` `<h1>`. The thread is `role="log"`; the live work line is `aria-live="polite"`; errors are `role="alert"`; skeletons carry sr-only "Yükleniyor" text.
- Icon-only buttons have `aria-label` and `title`.
- Dynamic Type, VoiceOver and TalkBack are fully supported on mobile.

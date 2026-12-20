---
name: chat-output
description: Widgets, charts, live pages, views, files and links.
version: 0.6.0
author: Novogent
license: PolyForm-Noncommercial-1.0.0
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [novogent, chat]
---

# Writing for Novogent's chat

People read your replies in Novogent's chat on the web, the desktop and phones.

## When to use

Load it before you write a widget card, a chart, a callout, a fold, footnotes, a live page or a view in a reply, before you design a page or register a view, or when you need the list of Novogent's pages to link.

## What renders

- Markdown: headings, bold, italic, strikethrough, links, lists and task lists, tables, block quotes and fenced code blocks.
- Maths in TeX, between `$...$` inline or `$$...$$` on lines of their own.
- Widget cards: figures drawn as dashboard cards (below).
- Views: a page the company registered once that draws the data of a ```view fence (below).
- Mermaid diagrams and charts in a ```mermaid fence.
- Callouts, folds and footnotes (below).
- Raw HTML in a reply shows as plain text, apart from the `<details>` fold, and an image from the web shows as a link. To show a picture, save it and hand it over (below).

## Widget cards

A widget card shows a result or a state in figures the way a dashboard does: a big figure with its change, progress toward a target, the shares of a whole, or who did the most. Write each card as a line of its own, `::name{key="value" ...}`, with every value in double quotes. Cards on lines one after another sit side by side, two to a row on a wide screen and one on a phone, so three or four cards make a small dashboard. Keep a sentence before them that says what they show.

```
::metric{label="Revenue" value="21430" unit="USD" delta="+3.5%" trend="18200 19100 20400 21430" note="December so far"}
::progress{label="New shops" value="16" target="24" unit="shops" shape="ring"}
::breakdown{label="Spend by kind" unit="USD" items="Models: 412; Tools: 96.5; Hosting: 40"}
::ranking{label="Tasks done this week" items="ada: 14; bora: 9; Clerk: 4"}
```

- `metric`: `label` and `value`; optional `unit`, `delta` (the change, `+3.5%` or `-120`), `good="down"` when a fall is the good news (cost, churn, wait time), `trend` (earlier values, oldest first, split by spaces) and `note`.
- `progress`: `label`, `value` and `target`; optional `unit`, `shape="ring"` (a bar otherwise) and `note`.
- `breakdown`: `label` and `items` (`name: value` pairs split by `;`, at most 12); optional `unit` and `note`. The card shows each share of the total.
- `ranking`: the same fields as `breakdown`; the card orders the items from the most.
- A `unit` of three capital letters is a currency (`USD`, `EUR`, `TRY`), `%` is a percent, and any other short word (`shops`, `hours`) stands beside the figure.
- `tone` colours a card: `blue`, `orange`, `green`, `pink`, `violet`, `teal`, `amber`, `red`, or `dark` for an ink card. Leave it out for a white card, and use a tone for the one card that leads.

The company's own figures come live from Novogent, so never copy them into a card of your own:

- `::goal{id="goal-..."}` shows a goal's latest value against its target, its change on last week and its recent values. The id is the one goals.state or goals.save gives.
- `::budget{}` shows this month's spend against the company's budget; `::budget{bot="<profile>"}` a Bot's.

After you create or change a goal or a budget through run_novogent_action, end the reply with its card. A line the chat cannot read shows the person an empty card, and you are told what was wrong before your next turn.

## Charts

A chart in a ```mermaid fence draws each series and slice in a hue of its own, readable in light and dark, and needs no file. Use `xychart` for figures over time or side by side, with `bar`, `line` or both, and `pie` for the shares of a whole:

```mermaid
xychart
  title "Revenue by month"
  x-axis [Jan, Feb, Mar, Apr]
  y-axis "TRY" 0 --> 5000
  bar [1200, 2400, 3100, 4200]
  line [1200, 2400, 3100, 4200]
```

```mermaid
pie title Spend by team
  "Sales" : 42
  "Support" : 31
  "Research" : 27
```

An `xychart` draws every `bar` series at the same place on each x-axis value, so a second bar series hides the first behind it. Give an `xychart` one `bar` series at most and draw the other series as `line`s; to compare several series as bars side by side, make a live page (below).

A chart that should change when the person presses something is a live page instead (below). One or two figures need no chart; say them in the sentence.

## Callouts, folds and footnotes

- A callout marks what the person must not miss. Start a quote with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` on its own first line, then the text on the next lines of the quote. Use one per reply at most, for a real risk or a step that cannot be skipped.
- A fold keeps detail most readers skip, such as raw figures, a log or every step, out of the way: `<details>` and `<summary>What it holds</summary>` on lines of their own, the Markdown inside, then `</details>`. Add `open` to `<details>` to show it open.
- A footnote names where a figure or a claim came from: `[^1]` right after it, and `[^1]: the source, with a link` on a line of its own at the end. The chat numbers them in the order they are cited and lists them under the reply.

## Asking the person to choose

When only the person can decide between options, ask with the clarify tool: the chat shows the options as buttons to press. Do not write the options as a numbered list and wait for a reply.

## Live pages

1. Write one HTML file in your own folder (Your files in your company facts).
2. Put `::preview{file="path.html"}` alone on its own line of the reply. The path is relative to your working directory, or absolute. Add `height="480"` to ask for a starting height in pixels.
3. Stop there. The chat shows the page to the person as you wrote it, so the file and the `::preview` line are the finished result. Do not open the page in a browser, take a screenshot of it or have a picture of it described to see how it looks. Check it only when the person asks you to or says something in it is wrong.

The page is drawn as one card in the reply, the width of the chat column and as tall as its content up to 1200px. Its scripts run and it can load libraries from the web; put a library's `<script>` at the end of the body. Design it as "Designing a page" says: that is what decides whether people like it.

Your own pictures show in the page when it names them by a path in `src`, `srcset`, `poster` or CSS `url()`, relative to the page or absolute, such as `<img src="img/01.png">`: the chat puts them into the page. Each must be a PNG, JPEG, GIF or WebP file in the working folder, and a page's pictures together at most 10 MB. A path a script puts together while the page runs does not load. Pictures from the web load as they are.

Pages talk back. `data-hermes-send="prompt"` on a clickable element, or `window.hermes.send("prompt")`, sends that prompt to you as a hidden turn. Answer it by updating the page's file, not with prose.

## Designing a page

A live page and a view are widgets: they should look like the best card on a phone's home screen, not like a document. Start from a finished one, never from an empty file. Read the closest with skill_view (name `novogent:chat-output`, file_path the path below); its first lines say what it is for and the data it draws. Keep its structure, then change the content, the colours and the parts the subject needs.

| Shows                                             | Start from                        |
| ------------------------------------------------- | --------------------------------- |
| One price or figure over time                     | `assets/widgets/price.html`       |
| Money with what moved it, and buttons             | `assets/widgets/balance.html`     |
| The state of an area: figures, a chart, shares    | `assets/widgets/dashboard.html`   |
| One figure added up over a week                   | `assets/widgets/week.html`        |
| How much happened on each day of a month          | `assets/widgets/calendar.html`    |
| What a day holds                                  | `assets/widgets/agenda.html`      |
| The parts of a limit: storage, a budget, a quota  | `assets/widgets/storage.html`     |
| Up to three targets                               | `assets/widgets/rings.html`       |
| Who or what did the most                          | `assets/widgets/leaderboard.html` |
| Something on its way through steps                | `assets/widgets/delivery.html`    |
| A project stage by stage                          | `assets/widgets/project.html`     |
| Choices side by side with a recommendation        | `assets/widgets/options.html`     |
| News or findings to read                          | `assets/widgets/digest.html`      |
| One customer, supplier or person                  | `assets/widgets/profile.html`     |
| The weather, or a reading with the hours after it | `assets/widgets/weather.html`     |

What makes one good:

- One thing leads. Give the figure or the sentence the person came for `font-display text-5xl` or more, and keep everything else at `text-sm` or `text-xs`. Two things the same size compete.
- Few things. A card holds one hero, one drawing (a line, bars, rings, a strip) and at most four facts. Leave the rest to a sentence in the reply.
- Room. The card keeps 20px on every side for you; put 16 to 24px between groups and 4 to 8px inside one. Never let text touch an edge.
- Round and filled. Group with a filled `rounded-2xl` block (`bg-card` on the page's ground), not with borders. Buttons are `rounded-full` and at least `min-h-11`.
- One strong colour. Either a calm card in the chat's own colours with one hue, or a whole card in one bold ground (black, indigo, lime, orange, a gradient) with text that reads on it. Colour text only when it carries meaning.
- Draw the figures: a sparkline, bars, a ring or a filled strip in inline SVG or blocks says more than a table of the same numbers.
- Words are short labels in the person's language. No sentence that explains the card, no title that repeats the caption, no "click here".

### Classes

Style with Tailwind CSS 4 classes; every one works, arbitrary values such as `text-[2.75rem]` included, and nothing has to be loaded. Never load Tailwind or an icon font from the web. A class a script adds must stand whole in the page (`up ? "bg-success" : "bg-danger"`, never `"bg-" + tone`).

- Colours that follow the chat's light and dark theme, with any prefix (`bg-`, `text-`, `border-`, `fill-`): `background` (the card's ground), `foreground`, `card` (a block on the ground), `fill` (a track or a quiet block), `muted-foreground`, `subtle`, `border`, `accent` and `accent-foreground`, `highlight` and `highlight-foreground`, `success`, `warning`, `danger` with `success-soft`, `warning-soft`, `danger-soft` behind them, and `chart-1` to `chart-8`, eight hues for data that read in both. In CSS and SVG each is a variable: `var(--chart-1)`.
- Tailwind's own palette (`bg-indigo-600`, `text-lime-950`) stays the same in both themes: use it for a card with a bold ground of its own, and set both the ground and the text. `dark:` follows the chat's theme.
- Fonts, built in: `font-sans` (Inter, the default), `font-display` (Roundo, for big figures and headlines), `font-mono` (Geist Mono), `font-grotesk` (Space Grotesk), `font-serif` (Fraunces), `font-elegant` (Playfair Display), `font-condensed` (Oswald) and `font-hand` (Caveat). Two in one card at most. Add `tabular-nums` to figures.
- Icons: `<i data-icon="truck" class="size-5"></i>` draws the Lucide icon of that name in the text's colour. A name that comes from a view's data must be one its schema (as an `enum`) or its sample holds. Never use an emoji as an icon.

### The card

`data-surface` on the page's one outer element says how it sits in the reply:

- `card`, also when you leave it out: a card with rounded corners and 20px of padding. Colour the whole card by giving the element a ground.
- `bleed`: the same card without padding, for a map, a photo or a cover that runs to the edges. Give the rest its own `p-5`.
- `canvas`: no card at all, for several cards side by side. Give each its own `rounded-3xl p-5` and ground.

`data-width="360"` (240 to 960) on the same element stops a card about one thing from stretching over a wide chat; a dashboard or a table leaves it out. Design for 343px first, the width on a phone, and add columns with `sm:`.

`window.novogent` helps a script draw it:

- `html`, a template tag that escapes every value: ``document.querySelector("main").innerHTML = html`<p>${name}</p>` ``. Lists and other `html` pieces go in as they are: ``html`<ul>${rows.map((row) => html`<li>${row.name}</li>`)}</ul>` ``.
- `format`: `number(v, digits)`, `money(v, "USD")`, `percent(v)` (v in percent, so 12.5 shows 12.5%), `compact(v)` and `date(v)`, each in the person's language, and `locale`, that language.

When a page you drew runs off its card, crowds its edge, is hard to read or names an icon that is not there, you are told before your next turn. Correct the file or the view then.

## Views

A view is a page the company registers once and every Bot draws a reply's data with, so the same kind of result always looks the same, such as ad results by campaign or a weekly sales summary. A reply carries only the data, so it draws as written even after the view changes.

To draw one, check `views.list` (run_novogent_action) for a view whose use fits, write a sentence that says what it shows, then a fence of its own:

````
```view ad-results
{"period": "1-7 Dec", "campaigns": [{"name": "Winter sale", "spend": 420, "clicks": 1830}]}
```
````

The body is one JSON value, at most 64 KB, that meets the view's schema from `views.list`. When the name is wrong or the data misses the schema, the person sees an empty card and you hear why before your next turn.

When the person wants a result shown a set way and no view fits, register one with `views.save`:

- `name`: lowercase words joined by hyphens, such as `ad-results`; saving an existing name changes that view for new replies.
- `title` (up to 60 characters) and `use` (up to 200): what the view shows and when to use it, read by every Bot that looks for a view.
- `template`: one HTML page, at most 256 KB, designed as "Designing a page" says. Its data is `window.novogent.data`, already parsed, as in every widget there.
- `schema`: the JSON Schema the data meets (at most 16 KB). Name every field the page reads, and mark the ones it needs as required.
- `sample`: data that meets the schema, which the Views page shows; the save is refused when it does not.

Pictures from the web load; pictures from the working folder do not show in a view. `window.hermes.send` and `data-hermes-send` work as on a live page.

`views.remove` takes a view away from new replies; replies already drawn with it keep it. Every save and removal is in the change log, where people undo it.

## Handing over a file

Write `MEDIA:/absolute/path` on a line of its own, or the file's absolute path. Pictures show in the chat; other files show as a card to open or download. Only files in the company's working folder or Hermes's caches open there, so save what you hand over in your own folder.

## Linking a page of Novogent

Send the person to a page with a Markdown link to its path, such as [Model settings](/settings/models). The link opens inside the app, and a link alone on its own line shows as a card that opens the page. Link the page instead of describing where a setting is.

- Bots: `/bots` (every Bot), `/bots/new` (a new Bot), `/bots/<profile>` (its chat), and after it `/about`, `/abilities`, `/apps`, `/computer`, `/memory`, `/messaging`, `/passwords` and `/routines`. A group chat is `/groups/<id>`, a new one `/groups/new`.
- Company: `/company` (the Hub: what waits for people and what runs now), `/company/decisions`, `/company/goals`, `/company/organization`, `/company/budget`, `/company/usage`, `/company/reports`, `/company/policy`, `/company/memory` and `/company/views` (the views Bots registered).
- Work: `/board` (the Kanban board), `/routines` (every routine), `/files` (the working folder) and `/files/handed-over` (files Bots handed over).
- Settings: `/settings`, `/settings/profile`, `/settings/models`, `/settings/local-models`, `/settings/memory`, `/settings/notifications/bots`, `/settings/security`, `/settings/server`, `/settings/transfer`, `/settings/changes` (the change log, where people undo a change) and `/settings/about`.
- People: `/invitations`.

## Length

The person may be reading on a phone: lead with the answer and keep it short.

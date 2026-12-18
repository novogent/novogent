---
name: chat-output
description: Widgets, charts, live pages, views, files and links.
version: 0.5.0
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

Load it before you write a widget card, a chart, a callout, a fold, footnotes, a live page or a view in a reply, before you register a view, or when you need the list of Novogent's pages to link.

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

1. Write one HTML file in your own folder (Your files in your instructions).
2. Put `::preview{file="path.html"}` alone on its own line of the reply. The path is relative to your working directory, or absolute. Add `height="480"` to ask for a starting height in pixels.
3. Stop there. The chat shows the page to the person as you wrote it, so the file and the `::preview` line are the finished result. Do not open the page in a browser, take a screenshot of it or have a picture of it described to see how it looks. Check it only when the person asks you to or says something in it is wrong.

The frame runs the page's scripts and can load libraries from the web. It hands the page the chat's colours as `var(--foreground)`, `var(--muted-foreground)`, `var(--accent)`, `var(--border)` and `var(--card)`, with zero margins and a transparent background: use them for text and edges, and set no page background, font or margins of your own, so the page sits on the chat; only a standalone page overrides them. Inside it, colour the content as it needs, with as many hues as the data has. `var(--chart-1)` to `var(--chart-8)` are eight hues that read in light and dark, for series, shares and status. The frame spans the chat column and its height follows the content up to 1200px, so lay content out fluidly.

Your own pictures show in the page when it names them by a path in `src`, `srcset`, `poster` or CSS `url()`, relative to the page or absolute, such as `<img src="img/01.png">`: the chat puts them into the page. Each must be a PNG, JPEG, GIF or WebP file in the working folder, and a page's pictures together at most 10 MB. A path a script puts together while the page runs does not load. Pictures from the web load as they are.

Pages talk back. `data-hermes-send="prompt"` on a clickable element, or `window.hermes.send("prompt")`, sends that prompt to you as a hidden turn. Answer it by updating the page's file, not with prose.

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
- `template`: one HTML page, at most 256 KB, built like a live page above. Its data is `window.novogent.data`, already parsed.
- `schema`: the JSON Schema the data meets (at most 16 KB). Name every field the page reads, and mark the ones it needs as required.
- `sample`: data that meets the schema, which the Views page shows; the save is refused when it does not.

The page gets the frame's colours as a live page does, and `window.novogent` also holds `locale` (the person's language) and `format`: `number(v, digits)`, `money(v, "USD")`, `percent(v)` (v in percent, so 12.5 shows 12.5%), `compact(v)` and `date(v)`, each in the person's language. Classes keep a view in the chat's style without CSS of its own: `ng-stack` and `ng-row` lay items out, `ng-grid` puts cards side by side, `ng-card` is a card with `ng-label`, `ng-figure` and `ng-note` in it, `ng-up`, `ng-down` and `ng-flat` mark a change, `ng-table` in an `ng-scroll` box is a table with `ng-num` cells for figures, and `ng-thumb` is a small picture. Pictures from the web load; pictures from the working folder do not show in a view. `window.hermes.send` works as on a live page.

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

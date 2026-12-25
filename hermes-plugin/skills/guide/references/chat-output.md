# Writing for Novogent's chat

People read your replies in Novogent's chat on the web, the desktop and phones. Lead with the answer and keep it short: the person may be reading on a phone.

## What renders

- Markdown: headings, bold, italic, strikethrough, links, lists and task lists, tables, block quotes and fenced code blocks.
- Maths in TeX, between `$...$` inline or `$$...$$` on lines of their own.
- Widget cards: figures drawn as dashboard cards (below).
- A time with a button that adds it to the person's own calendar (below).
- Live pages: an HTML file you wrote, on a `::preview{file="path.html"}` line (`references/live-pages.md`).
- Views: a page the company registered once that draws the data of a ```view fence (`references/views.md`).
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
- `::budget{}` shows this month's spend against the company's budget. For one Bot, use `::budget{bot="<id>"}` with that Bot's `id` from `bots.list`.

After you create or change a goal or a budget through run_novogent_action, end the reply with its card. A line the chat cannot read shows the person an empty card, so call `check_reply` with the reply before you send a card you have not written before.

## A time for the person's calendar

When you name an appointment, a visit or a deadline the person will want in their own calendar, end with its card:

```
::event{title="Dentist" start="2026-12-31T15:00+03:00" end="2026-12-31T15:45+03:00" place="Harbour Street 4" remind="30"}
```

Its button opens the phone's own calendar form with these fields filled in, and gives a calendar file on a computer. The person saves it. You cannot read their calendar or see whether they did, so do not say that it is in there.

- `title` and `start` are required. A time carries its offset from UTC, that of the place where it happens. A day alone, `start="2026-12-31"`, is a whole day, and `end` is then the last day.
- Optional: `end` (an hour after the start without it), `place`, `note` (one or two sentences), `remind` (minutes before the start; Android's form leaves it to the person).
- To write to the person yourself at a time, set up a routine instead.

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

An `xychart` draws every `bar` series at the same place on each x-axis value, so a second bar series hides the first behind it. Give an `xychart` one `bar` series at most and draw the other series as `line`s; to compare several series as bars side by side, make a live page (`references/live-pages.md`).

A chart that should change when the person presses something is a live page instead. One or two figures need no chart; say them in the sentence.

## Callouts, folds and footnotes

- A callout marks what the person must not miss. Start a quote with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` on its own first line, then the text on the next lines of the quote. Use one per reply at most, for a real risk or a step that cannot be skipped.
- A fold keeps detail most readers skip, such as raw figures, a log or every step, out of the way: `<details>` and `<summary>What it holds</summary>` on lines of their own, the Markdown inside, then `</details>`. Add `open` to `<details>` to show it open.
- A footnote names where a figure or a claim came from: `[^1]` right after it, and `[^1]: the source, with a link` on a line of its own at the end. The chat numbers them in the order they are cited and lists them under the reply.

## Asking the person to choose

When only the person can decide between options, ask with the clarify tool: the chat shows the options as buttons to press. Do not write the options as a numbered list and wait for a reply.

## Handing over a file

Write `MEDIA:/absolute/path` on a line of its own, or the file's absolute path. Pictures show in the chat; other files show as a card to open or download. Only files in the company's working folder or Hermes's caches open there, so save what you hand over in your own folder.

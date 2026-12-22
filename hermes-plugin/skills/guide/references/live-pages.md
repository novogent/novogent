# Live pages

A live page is one HTML file you write that people open and use in the reply, such as a calculator, a dashboard or a card of your own design. For one or two figures write a sentence, and for a plain figure with its change use a widget card (`references/chat-output.md`).

## Make one

1. Write one HTML file in your own folder (Your files in your company facts).
2. Put `::preview{file="path.html"}` alone on its own line of the reply. The path is relative to your working directory, or absolute. Add `height="480"` to ask for a starting height in pixels.
3. Call `check_reply` with the reply as you will send it. The open Novogent app of the person you are answering draws the page as a phone does, in light and dark, and you get back what is wrong: content wider than the card, text at its edge, text too pale to read, an icon that does not exist. Correct the file and check again until nothing is left, then send the reply. When it answers that a page was not drawn, as in a routine or a group, send the reply without checking again.
4. Stop there. The file and the `::preview` line are the finished result. Do not open the page in a browser, take a screenshot of it or have a picture of it described: none of them shows it as the chat does.

The page is drawn as one card in the reply, the width of the chat column and as tall as its content up to 1200px. Its scripts run and it can load libraries from the web; put a library's `<script>` at the end of the body. Design it as "Designing a page" says: that is what decides whether people like it.

Your own pictures show in the page when it names them by a path in `src`, `srcset`, `poster` or CSS `url()`, relative to the page or absolute, such as `<img src="img/01.png">`: the chat puts them into the page. Each must be a PNG, JPEG, GIF or WebP file in the page's own folder or below it, and a page's pictures together at most 10 MB, where a picture used twice counts twice. A path a script puts together while the page runs does not load. Pictures from the web load as they are.

When people will come back to the page, or it has to keep what they enter, publish the same file as an app (`references/apps.md`, "Keep a live page as an app"). A tool people ask for as an app is built from the app template instead, in Novogent's own controls.

Pages talk back. `data-hermes-send="prompt"` on a clickable element, or `window.hermes.send("prompt")`, sends that prompt to you as a hidden turn. It is sent only right after the person's press, never while the page loads or on a timer. Answer it by updating the page's file, not with prose.

## Designing a page

A live page and a view are widgets: they should look like the best card on a phone's home screen, not like a document. Start from a finished one, never from an empty file. Read the closest with skill_view (name `novogent:guide`, file_path the path below); its first lines say what it is for and the data it draws. Keep its structure, then change the content, the colours and the parts the subject needs.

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

A person's own screen measures the page again when it shows, so a fault `check_reply` could not see reaches you before your next turn. Correct the file or the view then.

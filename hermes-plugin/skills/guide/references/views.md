# Views

A view is a page the company registers once and every Bot draws a reply's data with, so the same kind of result always looks the same, such as ad results by campaign or a weekly sales summary. A reply carries only the data, so it draws as written even after the view changes.

## Draw one

Check `views.list` (run_novogent_action) for a view whose use fits, write a sentence that says what it shows, then a fence of its own:

````
```view ad-results
{"period": "1-7 Dec", "campaigns": [{"name": "Winter sale", "spend": 420, "clicks": 1830}]}
```
````

The body is one JSON value, at most 64 KB, that meets the view's schema from `views.list`. When the name is wrong or the data misses the schema, the person sees an empty card.

## Add a ready-made one

Novogent has views ready for common results, such as ad results, a sales funnel, stock or cash flow. When no view of the company fits, read `templates.views` and add one whose use fits with `templates.addView`, in the people's language. Then draw it like any other.

## Register one

An owner registers or removes a view, and so do you in an owner's turn, routine or card on the company's own computer. When they want a result shown a set way and neither fits, register one with `views.save`:

- `name`: lowercase words joined by hyphens, such as `ad-results`; saving an existing name changes that view for new replies.
- `title` (up to 60 characters) and `use` (up to 200): what the view shows and when to use it, read by every Bot that looks for a view.
- `template`: one HTML page, at most 256 KB, designed as `references/live-pages.md` says under "Designing a page". Its data is `window.novogent.data`, already parsed, as in every widget there.
- `schema`: the JSON Schema the data meets (at most 16 KB). Name every field the page reads, and mark the ones it needs as required. It takes no `pattern`, no `patternProperties` and no definition that refers to itself, keeps its definitions in `$defs` alone and names each type once.
- `sample`: data that meets the schema, which the Views page shows; the save is refused when it does not.

Then call `check_reply` with a fence of the new view in it, and correct the template until nothing is left to correct.

A view loads nothing from the web, pictures and libraries included, and pictures from the working folder do not show in it: draw with inline SVG and put scripts in the page itself. `window.hermes.send` and `data-hermes-send` work only right after a press, as on a live page.

`views.remove` takes a view away from new replies; replies already drawn with it keep it. Every save and removal is in the change log, where people undo it.

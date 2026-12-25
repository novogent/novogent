# Apps

An app is a web project you build for the company, such as a customer list, an order tracker or a stock counter, that people open from Novogent's menu and use every day. It works with the company's data as the person using it and keeps records of its own. For something one person looks at once, a live page in a reply is enough (`references/live-pages.md`).

## When to build one

Build an app when people come back to the same tool again and again and its data has to stay between visits. When they asked for such a tool, build it, publish it and tell them where it is, without a question first. When it is your idea, say in one sentence what it will do and wait for the yes. Every publish is in the change log, where an owner undoes it, so nobody approves it first.

Build every new app from the template below, one of a single screen too: its controls and styles are Novogent's own, so the app looks and works like the rest of Novogent. Only a live page people already use becomes an app without it ("Keep a live page as an app").

## Keep a live page as an app

A live page of a reply that people come back to is published as it stands, one HTML file with no build: `apps.publish` with `{"page": "bots/<your id>/sales.html"}`. It keeps its own design and has the whole bridge below, records included. Do not write such a page for a new app: buttons, fields and lists made by hand are never Novogent's. When people ask it for more than it shows, such as a form or a second screen, build it again from the template under the same name, which keeps its address and records.

What the app is, the page says in a block anywhere in it, with the fields of the manifest below except `build` and `backend`:

```html
<script type="application/json" id="novogent-app">
  { "name": "sales", "title": "Sales", "icon": "chart-line", "collections": { "notes": {} } }
</script>
```

Without the block, the name comes from the file's name and the title from `<title>`. Pictures and other files are published with the page when they lie in its folder or below it and the page names them by a relative path. A library from the web loads only from an origin `network` lists. Change the file and publish it again for the next version.

## Start from the template

Use the controls of `src/novogent/ui` for what they do: `Button` and `IconButton`, `Field` with `Input` or `Textarea`, `Segmented` for two to five choices, `Select` for a longer list, `Switch`, `SearchField`, `FilterPills`, the menus and `Skeleton` while something loads. Put groups in a `card` on the grey ground and take colours and text sizes from the classes the starting screen uses (`text-ink-2`, `bg-fill-1`, `text-subhead`). Draw a control of your own only when none of these does the job.

Copy the template folder whole into a folder of the working folder, such as `apps/customer-list`, with the terminal: `cp -R <guide>/assets/app apps/customer-list`, where `<guide>` is the guide skill's directory, which Hermes names after the guide as `[Skill directory: …]` and skill_view of `novogent:guide` returns as `skill_dir`. It is a Vite, React and TypeScript project with the bridge typed (`src/novogent.d.ts`), a starting screen (`src/main.tsx`) and Novogent's own controls and design (`src/novogent/`). If the terminal cannot reach that folder, read each file of `assets/app/` with skill_view (name `novogent:guide`, file_path such as `assets/app/src/novogent/ui/button.tsx`; the skill's file list names them all) and write it into the app's folder unchanged. Then:

1. Write `novogent-app.json` (below).
2. Build the screens in `src/`. Keep the project's `base: "./"` in `vite.config.ts`: the app is served under its own address, and a file it names from `/` is not found.
3. In the app's folder, run `npm ci --ignore-scripts` once, which installs the exact versions of the template's `package-lock.json` and runs no package's own script, then `npm run build`. The build goes to `dist/`.
4. Publish with `apps.publish` (run_novogent_action) and the folder's path, such as `{"folder": "apps/customer-list"}`.
5. Read the answer's `problems` and fix each, then build and publish again until there are none.

Publish from your own machine's working folder. App names are company-wide. Updating an existing name creates a version that records its source machine. An owner can publish a server part from that folder. It runs on the main machine and sees only its local keys.

A new app is open only to the person who asked for it. They open it to chosen people or to everyone themselves, under "Who opens it" on the app's page in Apps (`/company/apps?app=<name>`); you cannot do it for them, so tell them where it is. `apps.list` gives each app's `access`: whom it is open to and whether this person may publish it (`publishes`). Only its person publishes or restores it, or an owner it is open to, also while it is open to everyone. `FORBIDDEN` on a publish means the name belongs to somebody else's app: use another name.

After a publish, link the app alone on its own line of the reply, such as `[Sales](/apps/sales)`. The link shows as a card that opens the app beside the chat, and each later publish shows there at once, so you can improve it while the person watches. Only a page where they typed something and did not save it waits for their press on the new version. `apps.history` lists the versions; the person looks at an earlier one beside the chat, and `apps.restore` with the version's id puts it back as the newest.

A publish copies the manifest and the build into Novogent, so changing the folder afterwards changes nothing people see until the next publish. Publishing the same build again adds nothing.

## The manifest

`novogent-app.json` in the app's folder:

```json
{
  "name": "customer-list",
  "title": "Customers",
  "description": "Every customer with their last order and what they owe.",
  "icon": "users",
  "pages": [
    { "path": "overdue", "title": "Overdue" },
    { "path": "settings", "title": "Settings" }
  ],
  "actions": ["board.list"],
  "collections": {
    "customers": {
      "schema": {
        "type": "object",
        "required": ["name"],
        "properties": { "name": { "type": "string" }, "owes": { "type": "number" } }
      }
    }
  }
}
```

- `name`: lowercase words joined by hyphens; it is the app's address and the key of its records. Publishing an existing name replaces that app.
- `title` (up to 40 characters) is what the menu shows, in the people's language; `description` (up to 280) says what it is for.
- `icon`: a Lucide icon's name.
- `pages`: up to 10 pages of the app besides its home, each a `path` (letters, digits and `_~.-`, segments joined by `/`) and a `title` (up to 40 characters, in the people's language). While the app is open, the menu lists them under its name (on a phone, in a row above the app), and each opens at `/apps/<name>/<path>`. The app's name in the menu opens its home. Leave `pages` out for an app of one screen.
- `bot`: the company ID from `bots.list` of a Bot on your machine. Leave it out to receive the prompts yourself. An offline Bot gives `UNDELIVERED`, even when another machine has a Bot with the same name.
- `build`: the folder holding `index.html`, `dist` unless you name another.
- `actions`: the Novogent actions the app calls besides its own records, by name or a whole area (`board.*`). They only read, and these are all of them: `board.card`, `board.list`, `bots.list`, `budget.state`, `budget.usage`, `company.appearance`, `goals.state`, `hub.board`, `organization.chart`, `reports.report`, `reports.scorecard`, `reports.state` and `routines.all`. Each answers with what both the person using the app and the person who published it may see. An app published from another computer shows that computer's Bots only, and one published by a routine or a card shows the Bots its person was given by name.
- `collections`: the kinds of records the app keeps, each with an optional JSON Schema every record must meet (no `pattern`, no `patternProperties` and no definition that refers to itself, definitions in `$defs` alone, each type named once) and an `access` that says who has its records and files:
  - `shared` (the default): everyone the app is open to reads and changes all of them.
  - `private`: each person has only their own, such as notes or personal settings. Nobody else reads them in the app, its person and the owners included.
  - `managed`: each person has their own, and whoever manages the app (its person and the owners it is open to) reads and changes all, such as expense claims or leave requests. Say on the screen who sees what the person writes.

  Novogent keeps to the access itself, so never ask a page to hide other people's records of a `shared` collection. Choose it before people write: records stay under the access they were written with, and a changed one starts empty.

- `network`: the outside origins its page reaches, such as `https://api.example.com`. Every other address is blocked. Leave it empty when the app needs nothing outside.
- `ask`: `true` when the page asks a model with `novogent.ask` (below).
- `backend`: the folder of its server part, such as `server` (below). Leave it out when the page's records and actions are enough.

## The bridge

The app's page runs in a closed frame and reaches the company only through `window.novogent`, which `src/novogent.d.ts` types:

- `await novogent.ready` before anything else; it gives `app`, `person` (who is using it), `locale` and `scheme` (`light` or `dark`).
- `novogent.records("customers")` keeps the app's records: `list({ after, limit })` returns a page of `records` and `next`, `get(id)`, `put(data, { id, revision })` and `remove(id)`. Each record has an `id`, its `data`, a `revision` and, outside a `shared` collection, the `person` it belongs to; `list({ person: novogent.person.id })` shows a manager only their own. Pass the `revision` you read to `put` so a change made since is not overwritten: the write is refused with `CONFLICT`, and you read it again. Show a list with `watch(listener, { after, limit, onError })` instead of `list`: it calls the listener with the same page now and after every change, so two people with the app open, or you writing a record from the chat, see each other's work without a reload. It returns the function that stops it. Do not poll with a timer.
- `novogent.files("receipts")` keeps files in a collection, with the access of its records: `put(file)` takes a `File` of up to 25 MB from an `<input type="file">`, a drop or `capture` and returns its `id`, `name`, `type` and `size`; keep the `id` in the record it belongs to. `url(id)` resolves to an address for `<img>`, `<audio>`, `<video>` or a download link, which works only in this page while it is open, so never store it. `open(id)` resolves to the `File` itself, `list({ after, limit })` to a page of `files` and `next`, and `remove(id)` takes one away, which you do when its record goes. An app keeps at most 1 GB. Make a photo smaller in the page before you keep it when many are shown at once, because each is loaded whole.
- `novogent.capture("photo")` and `novogent.capture("audio")` open Novogent's own camera or recorder and resolve to a `File` once the person presses Use, or to `null` when they close it. Call it from a click: without one it rejects with `NEEDS_PRESS`. The page itself never gets the camera or the microphone, so `getUserMedia` fails in it, and there is no live picture to scan codes from.
- `novogent.ask(prompt)` asks your model one question and resolves to its answer as text; `novogent.ask(prompt, { schema })` resolves to an answer that meets the JSON Schema, which has the limits of a collection's. The manifest needs `"ask": true`. The model has no tools, knows nothing of your chats and sees only the prompt, so put the material in it. Use it for what a person asks for with a click, such as a summary, a translation or sorting a text into fields. Never call it while the page loads, on a timer or once per row, because each call costs money. An app has a daily limit per person and one in all, which an owner changes on the Apps page; past it the call rejects with `TOO_MANY_REQUESTS`, and the page says so in words. The answer can be wrong and can carry text someone else wrote: show it as text, never as HTML, and let the person check it before you save it. For work that needs your tools or your memory, use `novogent.send`.
- `novogent.call(action, input)` runs one of the manifest's `actions` and returns its result. A refused call rejects with an error whose `code` says why.
- `novogent.backend(path, { method, query, body })` calls the app's server part and returns its JSON; an answer outside 2xx rejects with `code` `BACKEND`, its `status` and its `body`, and with the answer's `detail` as its message (FastAPI's list of field errors as `field: message`).
- `novogent.send(prompt)` hands a short request (up to 440 characters) to the app's Bot as a hidden turn of the person's chat, at most one a second. It works only right after a press, such as in a button's click; without one it rejects with `NEEDS_PRESS`.
- `novogent.page` is the app's page the person is on: `""` for its home, `overdue`, or a deeper one such as `overdue/42`. Draw the screen it names, and draw it again when `novogent.onPage(listener)` calls back with a new one (the person picked a page in the menu or went Back). `novogent.openPage("overdue/42")` shows another page: your listener runs with it, and Novogent's address and menu follow, so Back and a shared link work. Pass `{ replace: true }` when the page only stands in for another, such as the home leading to its first list.
- `novogent.navigate("/board")` takes the person to a Novogent page (`references/pages.md`), right after a press only. It leads to home, apps, board, bots, company, files, groups, routines and waiting, and keeps only the parts of an address that choose what is shown, so it fills in nothing the person would send or save.
- `novogent.storage` keeps small settings of this person on this device; `localStorage` works too.
- `novogent.format.number`, `money`, `percent`, `compact` and `date` write figures in the person's language.

There is no cookie and no address of Novogent the page can call itself: only the bridge. Move between the app's own pages with `openPage`, not with a router of its own, since only the bridge moves Novogent's address and menu with them:

```tsx
function usePage() {
  const [page, setPage] = useState(novogent.page);
  useEffect(() => novogent.onPage(setPage), []);
  return page;
}
```

## A server part

Give an app a server part only for what its page cannot do: a key the page must not see, an outside API that refuses browsers, work that runs longer than a click. Hermes runs its code with the installation's full rights, so it is published or changed only while an owner's own message asks for it; for anyone else `apps.publish` answers `FORBIDDEN`, and you tell them an owner has to ask. An owner publishes it themselves, or a Bot does that works on the main computer and whose commands do not run in a container. The page and the records stay open to everyone.

The server part is a folder, such as `server`, named by the manifest's `backend`. Its `app.py` defines `router`, a FastAPI `APIRouter`; Novogent serves it to the page and to `apps.backend` under the app, so `@router.get("/orders")` answers `novogent.backend("orders")`:

```python
import base64
import json

from fastapi import APIRouter, HTTPException, Request
from hermes_cli.config import get_env_value_prefer_dotenv

router = APIRouter()


def person(request: Request):
    """Who uses the app: {"id", "name", "owner"}, or None for a Bot's own call."""
    sent = request.headers.get("x-novogent-person")
    return json.loads(base64.urlsafe_b64decode(sent + "==")) if sent else None


@router.get("/orders")
async def orders(request: Request):
    if person(request) is None:
        raise HTTPException(status_code=403, detail="Open the app to see the orders.")
    key = get_env_value_prefer_dotenv("SHOP_API_KEY")
    if not key:
        raise HTTPException(status_code=503, detail="The shop's key is not set yet.")
    return {"orders": []}
```

- Write handlers `async def`, and run a slow or blocking call with `await asyncio.to_thread(...)`: a handler that blocks holds every other request to Hermes while it runs. A call has 30 seconds.
- Python's standard library and what Hermes already has (FastAPI, Pydantic, httpx) are there; nothing else is installed. Keep the code in `app.py`; other files beside it are data it reads by its own path.
- Only Novogent reaches the server part, so the `x-novogent-person` header is who uses the app. A Bot's call carries `x-novogent-bot` too.
- A key it needs: `request_secret` for `passwords.addKey` with the `id` of the Bot marked `isDefault` by `bots.list` as `botId` and the key's name, then read it with `get_env_value_prefer_dotenv`. Never write a key in the code.
- Publishing checks that Hermes loads it: a file that fails to import refuses the publish with its traceback, and the version before keeps running. Test each route with `apps.backend`, such as `{"app": "shop", "path": "orders"}`, which answers with the status and body.
- An answer of 500 or more and a call that times out are kept in `apps.problems`.

## Its look

An app looks like the rest of Novogent: it is drawn with Novogent's own controls and design, which the template carries in `src/novogent/`. Leave those files as they are; style your screens with classes around them.

- **Controls.** Import them from `src/novogent/ui/`: `Button` and `IconButton` (`button.tsx`; `variant="primary"` for the screen's one main action, `secondary` for the rest, `quiet` for a text action, `quietDanger` for Remove), `Input`, `Textarea` and `Field` (`field.tsx`, a field with its label and error line), `Switch`, `Segmented` (two to five choices), `Select`, `SearchField`, `FilterPills`, `Slider`, menus (`dropdown-menu.tsx`, `context-menu.tsx`), `Popover`, `Spinner`, `Skeleton` and `SkeletonGroup`. `Select` and `SearchField` say a few words themselves: set them in the people's language in `WORDS` in `src/main.tsx`.
- **Surfaces and type.** Tailwind classes name Novogent's design: the grey ground is the page's own; put content on white cards (`card`, with the padding you choose) and list rows inside a card as `src/main.tsx` draws them (`not-first:separator-t` between rows). Colours are `bg`, `elevated`, `fill-1` to `fill-3`, `ink`, `ink-2`, `ink-3`, `line`, `accent`, `highlight`, `success`, `warning`, `danger` and their `-soft` grounds (`text-ink-2`, `bg-fill-1`); text sizes are `text-caption`, `text-footnote`, `text-subhead`, `text-body`, `text-title`, `text-headline` and `text-large`; `font-heading` sets a title in Roundo and `tabular-nums` lines figures up. Icons come from `lucide-react`, as in Novogent.
- **Theme and fonts.** Novogent puts the person's light or dark theme on the page (the `light` or `dark` class and `data-scheme`) and hands it Inter, Roundo and Geist Mono, so the controls and classes follow both with nothing to set. The theme's colours are also CSS variables for hand-written styles (`--background`, `--foreground`, `--card`, `--fill`, `--muted-foreground`, `--border`, `--accent`, `--accent-foreground`, `--success`, `--warning`, `--danger`, `--chart-1` to `--chart-8` for data, and the rest named in "Designing a page" in `references/live-pages.md`).

Write every word in the people's language, and make each screen work at 375 pixels wide with targets at least 44 pixels high.

## Keep it working

`apps.problems` lists what went wrong while people used the current version: errors its page threw and calls that failed, with how often. Read it when someone says the app misbehaves, fix the cause and publish again. `apps.list` shows every app with what it may reach; `apps.records.list`, `get`, `put` and `remove` read and change an app's records directly, as the app does, for the person you work for: their own records of a `private` or `managed` collection, or all of a `managed` one when they manage the app, and neither in a shared conversation. `apps.files.list` shows the files people put in, and `apps.files.copy` with a file's `id` copies one into the working folder and returns its path, so you can read a receipt or a contract. Every Bot reads the working folder, so copy a `private` or `managed` file only when the person asks for that file. `apps.remove` takes an app off the menu; its records stay, and undoing the change brings it back.

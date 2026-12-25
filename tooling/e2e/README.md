# Browser smoke and performance harness

`@novogent/e2e` holds the Playwright specs that produce the UI evidence AGENTS.md "UI completion" asks for, and the web performance budgets. Every run starts its own isolated stack on the development Hermes and the fake model, so a spec never depends on the maintainer's own dev servers and never starts or stops them.

| Command                                           | What it does                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm smoke <spec…>`                              | Starts the stack, runs the specs under [specs/smoke/](specs/smoke/) without screenshots (`--evidence` takes them), stops the stack. Other arguments go to Playwright (`pnpm smoke chat`, `--grep roster`).                                                                                                                                     |
| `pnpm smoke:native <spec…>`                       | Builds the phone app and runs its specs on simulators ([below](#specs-of-the-phone-app)).                                                                                                                                                                                                                                                      |
| `pnpm smoke:list`                                 | Lists the specs. Starts nothing.                                                                                                                                                                                                                                                                                                               |
| `pnpm smoke:browsers`                             | Reports which Chromium the specs launch, and downloads the pinned build only when none is usable (`--download` forces it).                                                                                                                                                                                                                     |
| `pnpm perf:check`                                 | Checks route coverage and byte budgets of an existing `apps/web/dist`, plus the harness's own checks on fixed inputs. Starts no stack and never builds.                                                                                                                                                                                        |
| `pnpm perf [surface…]`                            | Starts the stack with a production build of the web app and measures LCP, CLS and TBT per route family. The only surface is `web`.                                                                                                                                                                                                             |
| `BOT_EVAL_MODEL=<service>/<model> pnpm bots:eval` | Starts the stack and replays the scenarios under [specs/eval/](specs/eval/) against a real model: each makes a Bot of its own, gives it that model, sends it a person's messages and checks the tools it used. It spends model use, so it runs only when the maintainer asks; each Bot's steps and words are kept in `.cache/bot-eval/<run>/`. |

## A run names its specs

`pnpm smoke`, with the web or the desktop config, and `pnpm smoke:native` refuse a run that names no spec ([src/named.ts](src/named.ts)): every spec at once holds the machine and every other session's run for a long time. Name the files the change reaches, or one test with `--grep`; `--all` runs everything and is only for a run the maintainer asks for. The refusal comes before the lock, so it does not wait for another run.

## Parts that run at the same time

`pnpm smoke` divides the web specs, and those of `desktop.config.ts`, over two parts that run at the same time ([src/smoke.ts](src/smoke.ts), [src/workspaces.ts](src/workspaces.ts)); `NOVOGENT_SMOKE_PARTS` sets another number. Each part has a workspace of its own on the installed Hermes, `.dev/companies/smoke-<n>`: a Hermes home with `ada` and `bora`, a fake model on port 5750 + n and a stack, so no part meets another's Bots and none touches `.dev/hermes`. The first run makes the workspace with `setup-hermes.mjs --company smoke-<n>`, about a minute and 750 MB each, and a changed setup script brings it up to date.

A spec file stays whole in one part. The files are divided by how long each took the last time it passed (`durations-<config>.json`), the longest first. Each output line starts with its part's number, and each part has its own run directory. A single file, or a `file:line`, runs in the first workspace alone. The `multi` and `installed` configs run as one in the first workspace. `pnpm bots:eval` and `pnpm perf` run on `.dev/hermes`.

The specs of one part still share a company. A Bot a second person was ever given keeps each person's notes apart from then on, so a spec that needs `ada` and `bora` with one person only is listed in the `one-person` project of [playwright.config.ts](playwright.config.ts), which runs before the others.

## The isolated stack

[src/stack/global-setup.ts](src/stack/global-setup.ts) runs [startStack](src/stack/stack.ts) once per run and stops it when the run ends, also after a failure or Ctrl-C:

1. It refuses to start when the run's development home (`.dev/hermes`, or the part's workspace) or its Bots `ada` and `bora` are missing (run `pnpm dev:setup-hermes` once), when the home resolves into the production `~/.hermes`, or when the home or a Bot uses any model provider other than `novogent-fake` on a loopback address. A run never makes a paid model call and never touches `~/.hermes`. The [shared guard](../scripts/src/dev-hermes.mjs) also checks the locks, configuration paths and managed workspace link. Only `pnpm hermes:contract:multi` opens both homes.
2. The fake model must listen on the port the development Hermes config names (127.0.0.1:5734 for `.dev/hermes`, as `pnpm dev:setup-hermes` writes it). A fake model already listening there is reused and left running; otherwise the harness starts `scripts/dev/fake-model.mjs` on that port and leaves it running after the run until it has had no call for half an hour. The development gateway outlives the run, and a model list it fails to fetch while nothing listens stays cached for five minutes without prices, so every turn would cost nothing and budgets would read no spend. A copy an earlier run left running that runs older code than the script is replaced; a fake model started by hand with older code stops the run with the restart to do. Anything else answering on that port stops the run.
3. A development gateway that is still up loads Novogent's plugin again for every Bot that has it ([reload-plugins.ts](../../packages/hermes/scripts/reload-plugins.ts)), so a run tests `hermes-plugin/` as it is in the checkout. A gateway that keeps its old copy stops the run.
4. A temporary SQLite database is created in a `novogent-smoke-*` directory of the system temp directory, and the schema is applied with `drizzle-kit push` from `packages/db`. The database, and every account in it, is deleted at the end.
5. The server (`apps/server`, run with tsx) listens on a free port with that database, a per-run `BETTER_AUTH_SECRET` and `NOVOGENT_OWNER_CODE` (the first account's sign-up carries the code, as on an installed server), `HERMES_HOME` set to the development home and `NOVOGENT_WORKSPACE` set to the temporary installation’s empty workspace outside any git repository. Workers use this same folder through `E2E_WORKSPACE`. A snapshot or restore never includes projects from `.dev/workspace`. These come from the process environment, which varlock ranks above `apps/server/.env`. The port comes from `PORT`, which `apps/server` reads through its environment schema.
6. The web app runs on another free port with `VITE_SERVER_URL` pointing at that server: the Vite dev server for `pnpm smoke`, which forwards the server's paths there while the page calls its own origin, and `vite preview` of a build written under the run directory for `pnpm perf` (built under `heavy-lock`). [vite.config.mjs](src/stack/vite.config.mjs) wraps the app's own config with a dependency cache of its own per home in `.cache/smoke/vite/`, so the stack never re-optimizes or locks the cache of a dev server running from `apps/web`, and watches no files, so an edit another agent makes in the checkout during a run never reloads the page a spec waits on. Like any dev server there, it still regenerates `apps/web/src/routeTree.gen.ts` and the PWA files in `apps/web/dev-dist`, both ignored by git.
7. The stack starts with no account. The first test that needs a session signs up the run's owner, who becomes the superadmin of the empty database (installations are invite-only after their first account), and lists the Bots, which attaches the development Hermes gateway.

The run prints `smoke stack: web <url> (dev|preview), server <url>, fake model reused|started; logs <dir>`. Ports are chosen per run; 5731 and 5732 are never used, and the harness stops the server and web app it started. When the development Hermes gateway was not running, the first attach starts it; that gateway is Hermes's own process, shared with any dev server on the same home, and the harness leaves it to exit on its idle timeout.

A development home is kept between runs. The chat spec sends a uniquely tagged message to `ada` on every run, so `ada`'s Bot Chat grows by one exchange per run. The `chat-work`, `chat-asks` and `chat-composer` specs play the fake model's scenarios (`[[scenario: …]]`) in `bora`'s Bot Chat, which grows by a few turns per run; a spec that leaves a turn waiting stops it, and stopping declines what the turn waits on.

## Accounts and secrets

The `owner` fixture in [src/test.ts](src/test.ts) is the run's superadmin: the first test that starts signed in signs it up through the stack's auth API and later ones sign in, with random credentials from [src/account.ts](src/account.ts) that reach the test workers through `E2E_OWNER_EMAIL` and `E2E_OWNER_PASSWORD` in their environment. Invited accounts are created by the specs that test invitations. The credentials live in the runner's memory, that environment and the temporary database only: the password property is not enumerable, traces, failure screenshots and videos are off, the `page` fixture empties password fields before its context closes, and `PLAYWRIGHT_NO_COPY_PROMPT` keeps the page's accessibility snapshot (which holds typed field values) out of a failure's `error-context.md`. Never print an account or write it to a file.

`test.use({ session: "signed-out" })` starts a test's browser without the session; the default is signed in.

## Evidence

`capture(state, reach, options?)` checks one named state of the page. An ordinary `pnpm smoke` run checks it once, at 390 x 844 in Turkish and in both themes, and writes no file. `pnpm smoke --evidence` goes through every language and width below and writes the screenshots and sidecars; [src/smoke.ts](src/smoke.ts) turns the flag, which Playwright would refuse, into `NOVOGENT_SMOKE_EVIDENCE=1` for the workers. A visual change runs it once for the specs of the pages it changed (AGENTS.md "UI completion").

- For each language it opens a browser context with locale `tr-TR` or `en-US`; the web app picks its language from `navigator.languages`, and the capture checks `<html lang>`.
- At each width (1280 x 800, 768 x 1024, 390 x 844) it opens a new page and runs `reach(page)`, which must navigate through the real route and wait for the state, so the page lays out as it first renders on such a screen.
- For each theme it switches the emulated `prefers-color-scheme`, which the app follows through its system theme, and checks the `light` or `dark` class on `<html>`.
- It waits for the network to quiet (a Bot's live event stream does not count) and for finite animations to end and runs axe with the WCAG 2.2 AA tags; an evidence run first writes a full-page PNG whose `novogent-evidence` text chunk carries the stamp, and after the scan the JSON sidecar.
- A violation fails the test through a soft assertion made after every variant of the state is checked, so the test goes on and one run reports every violation. `options.exclude` takes selectors of third-party embeds only, never Novogent's own markup; `options.ignore` names requests the spec holds open on purpose.

Each sidecar holds `spec`, `state`, `url`, `width`, `theme`, `language`, `head` (the `HEAD` commit), `dirtyPaths` (paths `git status --porcelain` lists), `at`, `image` and `accessibility` (rule, impact, help, targets and axe's summary of the first failure). The stack serves every uncommitted edit in the checkout, so the stamp records how dirty the tree was rather than claiming only the change under test was on screen. An automated scan covers part of WCAG; keyboard and focus paths are asserted in the specs themselves.

A state a spec cannot reach is named with `unreached(info, state, reason)`, which adds an `unreached` annotation to the test in the run report.

Outputs, all under the ignored `.cache/smoke/`:

| Path                                                                 | Content                                                                                                  |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `evidence/<spec>/<state>/<language>-<theme>-<width>.png` and `.json` | Captures and sidecars of an evidence run, which replaces a state's directory; an ordinary run leaves it. |
| `runs/<run id>/report.json`                                          | The Playwright JSON report, with annotations and failures. Runs older than a day are pruned.             |
| `runs/<run id>/logs/`                                                | Output of the fake model (when started), `drizzle-kit push`, the server, the web app and the perf build. |
| `runs/<run id>/results/`                                             | Playwright's per-test output, such as a failure's `error-context.md`.                                    |
| `perf/web/bundle.json`                                               | The last `pnpm perf:check` weights.                                                                      |
| `perf/web/<family>-<path>.json`                                      | The last `pnpm perf` vitals per sample, stamped like a capture.                                          |
| `vite/`                                                              | The Vite dependency caches, one per home.                                                                |

## Add a spec

1. Create `specs/smoke/<page>.spec.ts` and import `test` and `expect` from [src/test.ts](src/test.ts), never from `@playwright/test`.
2. Reach the page through its real route (`page.goto("/bots/ada")`), and drive it the way a person does: click, type, press Enter, move focus with the keyboard.
3. Locate elements by role, id or control type rather than by translated text, so the spec holds in both languages. Pick in a `Select` with `choose` and `selectNamed` from [src/controls.ts](src/controls.ts), and set a `TimeField` with `chooseTime`; read the choice from the trigger's `data-value`.
4. Call `capture` once per state: success, and each loading, empty, error, partial, disabled and overflow state the page has. Reach a loading or failing state with `page.route` holding or refusing the request the page makes, never by changing app code.
5. Name every state the stack cannot reach with `unreached` and the reason.
6. Run `pnpm smoke:list`, then `pnpm smoke <page>`, and read the report; for a visual change run `pnpm smoke --evidence <page>` once and read the sidecars.

```ts
import { unreached } from "../../src/capture.ts";
import { expect, test } from "../../src/test.ts";

test("the roster lists the development Bots", async ({ page, capture }, info) => {
  await page.goto("/");
  await expect(page.locator('a[href="/bots/ada"]')).toBeVisible({ timeout: 60_000 });
  await capture("roster", async (each) => {
    await each.goto("/");
    await expect(each.locator('a[href="/bots/ada"]')).toBeVisible({ timeout: 60_000 });
  });
  unreached(info, "roster-empty", "a Hermes always has its default profile");
});
```

Each part uses one worker, no retries and `forbidOnly`: its specs share one stack and one development home, and a capture that passes only on a retry is not evidence.

## Installed app

`pnpm smoke --config installed.config.ts` runs [specs/installed/](specs/installed/) on the same isolated stack with a production build of the web app (`vite preview`), for what the app's service worker does with the pages it keeps: the dev server's worker keeps none. [app-update.spec.ts](specs/installed/app-update.spec.ts) puts a proxy in front of the stack that plays an update whose download never ends.

## Desktop

`pnpm smoke --config desktop.config.ts` runs [specs/desktop/](specs/desktop/) on the same isolated stack: Playwright's Electron support starts the desktop app (`apps/desktop`, built first with `pnpm --filter desktop build`) on a throwaway data folder and drives it against the stack's web app. It needs Electron's binary in `apps/desktop/node_modules/electron/dist`; `pnpm --filter desktop exec install-electron` downloads it once.

On Linux with `mutter`, `gjs`, `gdbus` and `dbus-daemon`, [session.ts](specs/desktop/session.ts) runs the app on a headless Wayland compositor and a private session bus, so nothing opens on the screen of the machine running the spec. Two stand-ins on that bus record what the app sends to the desktop: the notification server and the tray host (StatusNotifierWatcher); the spec reads the tray's tooltip and menu over D-Bus the way a desktop's tray host does. `E2E_DESKTOP_DISPLAY=host`, and every macOS or Windows run, uses the real display, where the tray and notes are named unreached. On macOS and Windows the app is started with [quiet.cjs](specs/desktop/quiet.cjs), unless that variable is set: its windows are open but invisible, it has no Dock icon, and the focus its windows see is kept in that file, so a run never takes the screen or the keyboard of the person at the machine. What the system itself does with focus is therefore not covered there; `E2E_DESKTOP_DISPLAY=host` shows the windows and lets them take the focus, so use it only when the person at the machine agreed.

Each file under [specs/desktop/](specs/desktop/) runs alone: its tests take the app and a signed-in data folder from the fixtures in [window.ts](specs/desktop/window.ts). Every launch gets an XDG config folder of its own whose entries link to the person's, so GTK, fonts and settings read as they do for the person while a Linux run's autostart entry lands in the spec's own `autostart` folder and never in this computer's. The captures go to `evidence/desktop/<state>/` with the same stamp and sidecar as browser captures; the address page is scanned with axe, the app page is not, because the browser specs cover it.

## Trial of the finished app

[trial/](trial/) has a Bot work on a person's computer with the finished desktop app, which the specs above cannot: they run the app from its source. [desktop-trial.yml](../../.github/workflows/desktop-trial.yml) runs it on GitHub's Windows, macOS and Linux machines when a branch `trial/<name>` is pushed, with the apps of the release run that `.github/desktop-trial.json` names. It installs the app, starts a workspace with a new development Hermes and the fake model behind `https` on the same machine, and checks the one question, a command, the stop of a running command and the refusal of a Bot several people work with. The test answers the question itself, so a person's own press on "Allow" is not covered. Delete the branch afterwards.

## Browser

[src/browser.ts](src/browser.ts) picks the Chromium to launch: `E2E_CHROMIUM` when set, else the build the installed Playwright pins (in `~/.cache/ms-playwright`), else a system Chromium (`/usr/bin/chromium` first). A cached browser of another Playwright revision is not used, because its protocol may not match the client.

## Performance

[src/perf/budgets.ts](src/perf/budgets.ts) holds the budgets: the gzipped JavaScript of the shell (the entry script `index.html` loads and its static imports) and of each route on top of it, and the vital ceilings, which are the Core Web Vitals "good" thresholds measured on Lighthouse's slow-4G phone profile. Every destination in `apps/web/src/routeTree.gen.ts` belongs to exactly one route family.

`pnpm perf:check` reads an existing `apps/web/dist`. [bundle.ts](src/perf/bundle.ts) finds each route's chunks by parsing the build: the router plugin turns a route file into a call on its route id whose options lazily import the route's component. A missing build is reported as unmeasured and skipped; build it with `pnpm --filter web build` and rerun. A build that lacks a route the route tree has fails as stale.

`pnpm perf` loads each family's sample path three times cold on the stack's production build, compares the medians with the ceilings, and writes a stamped sidecar per sample before it fails. A byte ceiling holds the first measured build and only tightens; raising one needs a new measurement and the reason in the change.

## Specs of the phone app

`pnpm smoke:native <spec…> [--ios] [--ipad] [--android] [--no-build]` ([src/native.ts](src/native.ts)) builds the phone app as people get it, starts the isolated stack in the workspace `smoke-9` and runs each spec in [native/](native/) on an iPhone, an iPad and an Android phone simulated on this Mac. It needs a Mac and takes the lock of `pnpm smoke`, so the simulators and the browsers never load the machine together. A build waits for the heavy-check lock. `--no-build` takes the last build, which is right only after a change to a spec or to the server.

The runner makes the simulators `Novogent iPhone` and `Novogent iPad` and the Android phone `novogent-smoke` once, has one of them on at a time and shuts down those it started. The app is installed anew for each run. On every device `localhost` is this Mac, because the runner forwards the server's port to the Android phone.

It needs these once:

1. Xcode with an iOS simulator, and CocoaPods.
2. The Android SDK with an emulator and a system image. The run prints the `sdkmanager` command when they are missing. Java 21 builds the app.
3. [Maestro](https://github.com/mobile-dev-inc/maestro) in the version `MAESTRO` names in [src/native.ts](src/native.ts): download `maestro.zip` of that release from GitHub and unpack it to `~/.maestro`. The Homebrew cask `maestro` is another program.

A spec is a Maestro flow. Find elements by `id` (the `testID` of the component) rather than by text, so it holds in both languages, and type the server's address as `${SERVER}`. `${OLD_SERVER}`, `${OLDER_SERVER}` and `${NEW_SERVER}` name servers whose versions do not fit the app; the run fails when the app asks one of them for more than its version. `updates.yaml` has the server offer newer code for the app: `offer.js` chooses between unsigned, altered, replaced, changed and crashing code, which the runner compiles with the marks in [native/code/](native/code/) and signs with a throwaway key kept in `.cache/native-signer`. The tested build checks code against that key's certificate. `signin.yaml` signs in as an owner the run makes; `people.js` has that owner make a pairing link, approve a code or close the phone from another device, and in `lock.yaml` shows the phone a face, a finger or a passcode ([src/native-people.ts](src/native-people.ts)). The password reaches Maestro in its environment, and the runner takes it out of the results.

`closed.yaml` proves a note on an iPhone while the app is closed. It runs on the iPhone and iPad alone, and only with `NOVOGENT_RELAY` set to the origin of a running relay ([apps/relay](../../apps/relay/README.md)), because its notes go through that relay and Apple's development service to the simulator. Build the app with the same variable.

A failed spec leaves a screenshot, Maestro's log, the report and the device's own log in `.cache/smoke/runs/<run id>/results/<device>-<spec>/`. A screenshot shows what is on the screen, so a spec never leaves a typed password visible.

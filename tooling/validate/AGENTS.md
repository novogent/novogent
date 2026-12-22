# validate: local agent guidance

Repository-wide operating rules are owned by [AGENTS.md](../../AGENTS.md). The [documentation catalog](../../docs/README.md) links the governing contracts.

This package (`@novogent/validate`) owns the architecture validator behind `pnpm validate` and `pnpm validate:staged`: AST checks for the boundaries AGENTS.md names. When a rule there says ``the `<id>` validator``, the check with that id lives in [src/checks/](src/checks/), and `pnpm agents:check` refuses an id that is not registered. The [manifest](package.json) declares its scripts and dev dependencies; it has no exports map and no runtime dependency. It runs under `tsx` on Node 24 and uses the `typescript` compiler API for parsing only, never a type-checking program.

## Running it

| Invocation                                     | Scope                                                                                                            |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `pnpm validate` (`--all`)                      | Every tracked and untracked, not ignored, file. The gate `pnpm run ci` runs and the one before a closing commit. |
| `pnpm validate:staged` (`--staged`)            | The staged content of the added, copied, modified and renamed paths in the git index. The pre-commit hook.       |
| `tsx tooling/validate/src/cli.ts <file\|dir>…` | The named paths; `--path <file\|dir>` is the same and repeatable. A named file is read even when git ignores it. |

Options: `--check <id>` (repeatable) runs only those checks; `--no-baseline` reports every finding, including the ones a baseline admits; `--shrink-baselines` (with `--all` only) lowers baseline entries to the current counts and removes stale ones, and never raises an entry; `--list` prints the registered checks. Exit codes are a contract: 0 no errors, 1 errors found, 2 a usage error or a target that names nothing. The Claude Code PostToolUse hook [validate-scoped.mjs](../scripts/src/hooks/validate-scoped.mjs) runs `tsx tooling/validate/src/cli.ts --path <file>` after every TypeScript edit and every edit of the guide, reports exit 1 and passes 0 and 2 (AGENTS.md "Hooks enforce the boundaries").

A one-file run takes about half a second, almost all of it `tsx` start-up and loading the compiler. [src/compiler.ts](src/compiler.ts) loads `typescript` through `require` with Node's on-disk compile cache, because an ESM import of the 9 MB CommonJS compiler makes Node lex it for named exports and takes about three times as long; every module takes the compiler from there and its types from `import type * as TS from "typescript"`. Keep module load free of file-system walks, so the hook stays fast.

## Framework

- [src/cli.ts](src/cli.ts) parses arguments and owns the exit codes; a valueless flag, an unknown option or conflicting modes is a usage error rather than a silently different scan.
- [src/runner.ts](src/runner.ts) lists the files of the mode (one `git ls-files` for `--all` and directories, `git diff --cached` plus one `git cat-file --batch` for staged content), selects the checks for each file by extension, `fileFilter` and generated status, reads each file once and parses it on first use, then applies the baselines. An empty `--all` listing, a missing path and an unknown check id raise `InvalidTargetError`, which the CLI turns into exit 2, because a scan of nothing would print a clean result.
- [src/types.ts](src/types.ts) defines `CheckDefinition`, `CheckContext` and `Violation`. A check sees the repository-relative path, the content (the index blob in staged mode), the lazily parsed AST, every path of the run and the repository root.
- [src/reporter.ts](src/reporter.ts) prints findings grouped by file and a summary; colour only on a terminal.
- Shared helpers: [src/parser.ts](src/parser.ts) (parse, positions, AST walk), [src/imports.ts](src/imports.ts) (every literal module reference with its type-only status), [src/workspace.ts](src/workspace.ts) (`@novogent/*` exports maps and tsconfig `paths` aliases, resolved to files), [src/i18n-catalog.ts](src/i18n-catalog.ts) (reads the locale catalogs as dotted keys), [src/utils.ts](src/utils.ts) (path classification: units, tests, configuration, generated artifacts, Node built-ins), [src/baseline.ts](src/baseline.ts).
- Generated artifacts (`routeTree.gen.ts`, the varlock `env.ts` modules, `packages/db/src/schema/auth.ts`, `packages/db/src/migrations/**`) reach only `generated-protection` and checks that set `includeGenerated` (AGENTS.md "Generate through the owning tool").

## Adding a check

1. Write `src/checks/<id>.ts` exporting one `CheckDefinition` whose `id` equals the file name; declare it as `const CHECK_ID = "<id>"` or `id: "<id>"`, which is the form `pnpm agents:check` reads. Its JSDoc states the rule, the AGENTS.md title it enforces, what it reads and its known limits.
2. Keep `fileFilter` as narrow as the rule and set `extensions` when the check reads anything but `.ts`, `.tsx`, `.mts` and `.cts` (for example `.css`, `.sql`, `.json`). The registry test refuses a filter that accepts everything or no realistic path.
3. Register it in [src/checks/index.ts](src/checks/index.ts). The `validator-registration` check and [tests/unit/registry.test.ts](tests/unit/registry.test.ts) refuse a module that is not listed, whose id differs from its file name, or that has no test file.
4. Add `tests/unit/checks/<id>.test.ts` with at least one allowed and one refused case on fixtures shaped like the real code. [tests/helpers/run-check.ts](tests/helpers/run-check.ts) runs a check on in-memory content or on a temporary fixture tree, and refuses a path the filter rejects, so a test cannot assert a finding the runner would never produce.
5. When the rule has findings in today's tree, set `baseline: true` and record them (below). Otherwise fix them in the same change.
6. If AGENTS.md or a reference of the Novogent skill should name the rule, it names it as ``the `<id>` validator`` (AGENTS.md "Load correct on a correction").

## Baselines

A check with `baseline: true` compares each file's finding count with `baselines/<id>.json`, an object of repository-relative path to count. At its entry a file passes; above it every finding is reported with the count and the entry; below it one error asks for the entry to be lowered, and in an `--all` run an entry for a file the check no longer reads is an error. The baseline therefore only shrinks: fix findings, then run `pnpm validate --shrink-baselines` or edit the entry down in the same change. Never raise an entry or add one for new code; a malformed baseline is reported as an error, not treated as empty. Current baselines:

- [hardcoded-user-text.json](baselines/hardcoded-user-text.json): the scaffold native screens.
- [tsconfig-test-coverage.json](baselines/tsconfig-test-coverage.json): `packages/core` and `packages/tokens` exclude their `src/*.test.ts` from the composite tsconfig, so their tests are never type-checked.

## Checks

Runtime boundaries:

- `hermes-server-only`: `@novogent/hermes`, and any relative path into `packages/hermes`, is imported only from `apps/server/**`, `packages/api/**` and `packages/hermes/**`, type-only imports included; a manifest elsewhere may not depend on it (AGENTS.md "Only the server talks to Hermes").
- `core-platform-free`: `packages/core` (tests excepted, they run under `node --test`) imports no React Native, Expo, DOM-only (`react-dom`, `@novogent/ui`, the web router and icon and toast libraries), Node built-in or server package (`@novogent/hermes`, `@novogent/db`, `@novogent/auth`, `hono`, `@orpc/server`, `better-auth`, `drizzle-orm`), and reads no `window`, `document`, storage, `navigator`, `process` or `Buffer` global. `react` is allowed; `@novogent/api` is allowed type-only, plus value imports of the zod contracts under `@novogent/api/schemas/*` (AGENTS.md "One API for every client").
- `client-bundle-purity`: client code (`apps/web/src`, `apps/native`, `packages/ui`, `packages/i18n`, `packages/tokens`, `packages/core`; tests, build configuration and Babel plugins excepted) never loads a server-only module: Node built-ins, `@novogent/hermes`, `@novogent/db`, the `@novogent/auth` root (the better-auth server instance), `better-auth` itself and the libSQL and Drizzle adapters. It follows static value imports through relative paths, tsconfig aliases and `@novogent/*` exports maps and reports the chain, at the client file whose import leaves client code. Type-only imports and dynamic `import()` are not followed. The desktop renderer joins `CLIENT_SURFACES` when `apps/desktop` exists.
- `banned-imports`: compromised packages (`axios`, `plain-crypto-js`) anywhere, in imports and manifests; a path into a Hermes Agent checkout or Hermes home (a `.hermes` or `hermes-agent` segment) outside `packages/hermes` (AGENTS.md "The protocol comes from the installed Hermes"); the Hermes dashboard frontend or web server everywhere (AGENTS.md "The interface is Novogent").

Text and design (AGENTS.md "No literal UI text", "Design comes from the tokens"):

- `hardcoded-user-text`: in client `.tsx` (`apps/web/src`, `apps/native`, `packages/ui/src`) a literal with a letter in JSX text, a rendered literal (both branches of a conditional, the fallback of `??`, `||`, `&&`), a user-facing attribute (`title`, `label`, `placeholder`, `alt`, `aria-label` and the other ARIA text attributes, `accessibilityLabel`, Expo Router option names, any prop ending in `Placeholder`, `Label`, `Title`, `Description`, `Message` or `Text`), a user-facing key of an object inside an attribute (`options={{ title: "Home" }}`), a `toast(...)` message, or the default of a text-named prop. Whitespace, punctuation, numbers and attributes that are not user-facing pass; `t("…")` is not a literal. Baselined.
- `translation-key-resolution`: every statically known key resolves in the joined English catalog (`packages/i18n/src/locales/en/`): `t("a.b")` where `t` (or a renamed `tChat`) comes from `useTranslation` of `@novogent/i18n` or `react-i18next` (its `keyPrefix` applied) or is a parameter typed `TFunction` or from `useTranslation`, `i18n.t(…)`, `i18nKey="…"`, and the fixed head of a template key, which must start some key. Plural forms (`_one`, `_other`) count; a key naming a group fails unless `returnObjects` is set; a call with `defaultValue` or `context`, a computed key or an untraced `t` is unchecked.
- `locale-parity`: every language directory in `packages/i18n/src/locales/` (at least `en/` and `tr/`) has the same keys and the same `{{variables}}` per key, and its `index.ts` joins every group file of the directory, or `packages/i18n/src/catalog.ts` loads the file on its own, as it does the avatar editor's words. Any locale file in the run triggers the whole comparison; with several in the run only the first reports.
- `design-token-bypass`: in client TypeScript and CSS (`apps/web/src`, `packages/ui/src`, `apps/native`), raw colours (hex, `rgb`, `hsl`, `hwb`, `lab`, `lch`, `oklab`, `oklch`, `color()`) and Tailwind palette utilities (`bg-red-500`, `text-zinc-900`, `bg-black/50`). The token owner `packages/tokens/**` is exempt; `color-mix()` of tokens passes. No baseline. The edit hook passes only TypeScript files, so CSS is checked by `pnpm validate` and the pre-commit run.
- `design-scale-bypass`: in client TypeScript (`apps/web/src`, `packages/ui/src`, the desktop renderer), a class that steps off the token scales: an arbitrary radius (`rounded-[18px]`; `rounded-[inherit]` passes), a text size in px or rem or Tailwind's own (`text-[13px]`, `text-sm`), arbitrary tracking, Tailwind's palette shadows and arbitrary shadows, and the colour names of the replaced component scaffold (`bg-muted`, `text-muted-foreground`, `ring-ring`). Each refusal names the token step to use. No baseline.
- `native-picker`: in web markup (`.tsx` under `apps/web/src` and `packages/ui/src`), the intrinsic `<select>`, `<option>` and `<datalist>` elements and an `<input>` whose literal `type` is `date`, `time`, `datetime-local`, `month` or `week`, because the browser draws their lists and pickers outside the theme (web-ui step 4). Each refusal names the replacement (`Select`, `DropdownMenu`, `DateField`, `TimeField`). A computed `type` is not read; the file and colour inputs open system dialogs and pass.

What Bots are told:

- `guide-length`: the text of `hermes-plugin/skills/guide/SKILL.md`, without its front matter, stays within `TEXT_MAX_CHARS` of `hermes-plugin/guide.py`, because Hermes shows a Bot only a preview of a longer note. The edit hook runs it on that file too. `hermes-plugin/tests/test_guide.py` proves the number against the note a Bot is told.

Repository conventions:

- `import-conventions`: a relative import never reaches into another workspace package (use its `@novogent/*` name); only `tooling/` reaches into an app; package code never uses an app alias (`@/`, `~/`).
- `naming-conventions`: kebab-case file names in `apps/`, `packages/`, `tooling/` and `scripts/`, except router convention files, dotted tool files, declarations, `index` and generated output.
- `generated-protection`: in staged runs only, a force-added git-ignored artifact (route tree, varlock `env.ts`) and a committed artifact staged without any of its generator's inputs (`pnpm auth:generate` for the better-auth schema, `pnpm db:generate` for migrations; the lockfile or a manifest counts as an input).
- `console-in-runtime`: no `console.*` call in `packages/*/src` outside tests; a package reports through a `log` callback its caller passes, as `HermesHub` and `BotConnection` do, or throws. `// @allow-console` on the line before, or as the first line of the file, marks an intentional call.
- `test-file-location`: a test file is selected by its package's `test` script (`node --test <globs>` or `tsx --test <globs>`, or vitest's `test.include`), because `turbo run test` runs nothing else; a package without a `test` script fails unless the file is a Playwright spec another of its scripts runs.
- `tsconfig-test-coverage`: the nearest `tsconfig.json`, as the compiler resolves `extends`, `include` and `exclude`, includes every TypeScript test file, so `check-types` reads it. Baselined.
- `validator-registration`: every module in `src/checks/` declares the id of its file name, is imported and listed by the registry and has its test file.

## Verification

Run `pnpm --filter @novogent/validate test` and `pnpm --filter @novogent/validate check-types`, one at a time with other heavy checks; both go through `heavy-lock` (AGENTS.md "One heavy check at a time"). Then run `pnpm validate`, which must exit 0 on the current tree. The suite covers every check's filter, allowed and refused cases, the baseline rules (pass at the entry, fail above and below it, stale entries, shrink that never raises, malformed files), staged-content reads in temporary git repositories, and the CLI's exit codes through real `tsx` processes. A finding is static evidence about source text; it does not show that a bundle, a screen or a Hermes call behaves a given way (AGENTS.md "Name the evidence level"). Do not weaken a check or raise a baseline to get a green run; fix an incorrect check only with evidence, keeping the protection covered (AGENTS.md "Hooks enforce the boundaries").

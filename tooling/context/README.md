# Knowledge index

`@novogent/context` derives a queryable model of this checkout and serves it two ways: the `ctx` CLI and a stdio MCP server named `novogent-ctx`. Both answer the same questions: what a unit exports and who depends on it, who imports or calls a declaration, which checks a change needs, what a table's columns are now, which client paths the API serves, which exemplar governs a construction, which decision settles a topic, and which traps a path carries. Use it instead of inferring structure from a few files.

Everything except [patterns.yaml](patterns.yaml) and [docs/memory/](../../docs/memory/README.md) is derived, so an answer is only as current as the tree. Every query refreshes the index incrementally from the cache in `.cache/context/` (gitignored); a refresh with nothing changed takes well under a second, and `ctx build --fresh` re-parses every file, which takes about a second on this workspace.

## What the index derives

| Source                                                                                                                                     | Facts                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace manifests named by the `packages:` globs of [pnpm-workspace.yaml](../../pnpm-workspace.yaml)                                     | Units (`apps/*` as app, `packages/*` as package, `tooling/*` as tooling), export maps including `./*` patterns, tsconfig `paths`, scripts, workspace dependencies and dependents                |
| TypeScript and JavaScript sources under `apps/`, `packages/`, `tooling/` and `scripts/` that git lists (tracked or untracked, not ignored) | Exports with doc summaries, imports resolved to files, value uses per top-level declaration, table writes, oRPC procedures and router references                                                |
| The `src/schema/index.ts` barrel of a unit ([packages/db](../../packages/db/src/schema/index.ts)), imported at runtime                     | SQLite tables declared with `sqliteTable`: columns with storage type, Drizzle mode, nullability, defaults and `$onUpdate`, indexes and unique constraints, foreign keys, column and table roles |
| Router objects reached from `appRouter` in [packages/api/src/routers/index.ts](../../packages/api/src/routers/index.ts)                    | Procedure client paths such as `bots.list`, the base procedure, `.use()` middleware, the `.input()` and `.output()` schema source, and whether it streams                                       |
| [patterns.yaml](patterns.yaml)                                                                                                             | Curated exemplars: one blessed construction per recurring shape                                                                                                                                 |
| The `decisions/` directory of the `novogent` skill and [the decision catalog](../../.agents/README.md#decision-catalog)                    | Decision ids, titles, statuses, the owning reference and the references that link each record                                                                                                   |
| `.agents/skills/novogent/references/*.md`                                                                                                  | Reference names, which `ctx check` validates pattern `reference` fields against                                                                                                                 |

Imports resolve the way the compiler and bundler read them: a relative specifier against the importing file, a bare specifier first through the importing unit's tsconfig `paths` (`@/utils/orpc` in `apps/web`), then through the owning workspace package's export map, `./*` patterns included (`@novogent/api/routers/index`). A subpath missing from a package's export map resolves to nothing rather than to a guessed source file.

The call graph is syntactic. Each file records the value uses of its imported and top-level names, attributed to the top-level declaration that contains them (`(module)` for top-level statements) and kept once per declaration, target and kind: `call`, `jsx`, or `ref` for a non-call use such as a function passed in a config. A member invoked on a tracked name, such as `HermesHub.fromEnv()`, is kept as its own use, so `ctx callers HermesHub.fromEnv` or the bare `ctx callers fromEnv` narrows to that member; a plain member read such as `user.id` stays a use of the holder. Queries resolve targets through imports, barrels and namespace imports to the declaring file; a namespace passed whole, such as the schema handed to better-auth's Drizzle adapter, counts as a use of every export. Method calls on local values, registry lookups and computed dynamic imports are not followed, because resolving them needs the type checker. An empty `callers` result is therefore not proof of non-use.

A procedure is a key of a router object whose value is a builder chain ending in `.handler(…)`, read from the chain's root identifier (`protectedProcedure`, `publicProcedure`) outward. A call to a local factory with a single direct return of such a chain uses that same builder and schema at each call site. An inline object nests its keys (`settings.read`), and an identifier, a shorthand or a spread names another router that the build follows through imports from `appRouter`, so each procedure gets the dotted path its clients call; a router nothing composes is listed as unmounted. The schemas are recorded as source text, not evaluated. `ctx consumers bots.list` prints the procedure and the client lines that call it. Those call sites are textual (a `.bots.list` member access outside the router files), because the client is a value (`orpc`, `client`, a hook parameter) the syntactic graph does not follow. HTTP routes registered directly on the Hono app in `apps/server` (the auth handler and the `/rpc` and `/api-reference` mounts) are not indexed.

Tables come from importing the schema barrel with the owning package's own Drizzle, so the facts are what Drizzle builds, not a reading of the source. The first import of a process runs in-process; a later refresh, such as an MCP server noticing an edit, imports in one fresh child process because ESM caches a module graph for the life of a process. When the import fails, the table is still listed from its `sqliteTable` declaration with a warning instead of columns. Writers are `insert`, `update` and `delete` calls whose first argument resolves to the table; a library adapter that receives the schema object writes without such a call, so it appears among the readers and value uses instead.

`ctx impact` maps a change to the checks it needs. Changed lines from `git diff -U0` (the staged diff, the diff from a ref, or every uncommitted change when no source is named, other contributors' included) or whole named files are mapped to the top-level declarations whose spans hold them. Callers are then followed through the call graph for `--depth` levels (3 by default); a top-level statement that uses a changed name is reached but not followed further. The report names the direct callers, the files that consume only a changed exported type, and per package the `check-types` script to run and the test files that reach a change by a call or import a changed or reached file. A package whose `test` script is vitest gets the files on its command line; a `node --test` package gets its whole `test` script. Line spans come from the working tree, so `--staged` with further unstaged edits in the same file can shift them. A deleted declaration has no span and its former callers are not listed.

`ctx twins` lists exported values that share a name across workspace units and whose bodies are near-identical, a token-shingle similarity of at least 0.8 by default. It finds one concept defined twice, a header name, a vocabulary or a small helper, usually below the 70 tokens the exact-clone gate `pnpm dupes:check` needs to see a clone. Pairing by name keeps the comparison to plausible copies, so a renamed copy is left to `pnpm dupes`. `default` exports, numeric constants and bodies that read a file-local declaration are skipped, because identical text over a different local value means something else. It is a report, not a gate.

`ctx find` ranks every indexed fact (exported symbols with their doc summaries, tables with their column names, procedures with their doc, units, patterns and decisions) against the query words with BM25. Identifiers are split at case and separator boundaries and common suffixes are folded, so `sending messages` meets `sendMessage`; a document matching every word outranks one repeating a single word, and test files are left out. The search is lexical, so a word the source never uses finds nothing. An exact lookup (`symbol`, `table`, `unit`, `consumers`, `callers`) that misses prints the nearest names from the same search.

`ctx adr` reads each record file under `.agents/skills/novogent/decisions/` (its `# ADR-NNN: Title` heading and `Status:` line) and the rows of the decision catalog table; a record file wins over its row, and a row whose record is not written yet still answers. Both may be empty, and a record is picked up on the next query after it appears.

## CLI

Run from the repository root. `--json` on a query prints the underlying records instead of the rendering.

| Purpose                                                             | Command                                                                               |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Find a thing by what it does when the name is unknown               | `pnpm ctx find <words> [--kind symbol,table,route,unit,pattern,decision] [--limit n]` |
| Dependencies, dependents, entry points, scripts, tables, procedures | `pnpm ctx unit <package\|short name\|dir>`                                            |
| Columns, types, defaults, indexes, foreign keys, writers, readers   | `pnpm ctx table <name\|symbol>`                                                       |
| Definition, doc, entry points and consumers of an export            | `pnpm ctx symbol <ExportedName>`                                                      |
| Who imports or writes a thing; a procedure's schemas and callers    | `pnpm ctx consumers <symbol\|file\|path#name\|table\|procedure.path>`                 |
| Declarations that call, render or reference a declaration           | `pnpm ctx callers <name\|Name.member\|path#name>`                                     |
| What a declaration calls, renders or references                     | `pnpm ctx callees <name\|path#name>`                                                  |
| Changed declarations, their callers, packages and tests             | `pnpm ctx impact [paths… \| --staged \| --since <ref>] [--depth n]`                   |
| Exported names defined near-identically in several units            | `pnpm ctx twins [--similarity 0.8]`                                                   |
| Curated exemplar, or the patterns applying to a path                | `pnpm ctx pattern [id\|path]`                                                         |
| Decision lookup with its owning reference                           | `pnpm ctx adr <id\|words>`                                                            |
| Recorded traps scoped to a path or topic                            | `pnpm ctx recall <path\|package\|topic>`                                              |
| Record a non-derivable fact                                         | `pnpm ctx remember --id … --type … --scope … --title … --fact … --why … --apply …`    |
| Confirm, promote or retire an entry                                 | `pnpm ctx verify <id>` / `pnpm ctx promote <id> --to <path>` / `pnpm ctx retire <id>` |
| Rebuild the index explicitly                                        | `pnpm ctx build [--fresh] [--skip-schema]`                                            |
| Validate exemplars and memory entries                               | `pnpm ctx check [--stale]` or `pnpm ctx:check`                                        |
| Index summary                                                       | `pnpm ctx stats`                                                                      |

`ctx check` exits nonzero on an error; it is the gate for [patterns.yaml](patterns.yaml) and memory drift.

## MCP server

`pnpm ctx:mcp` starts a stdio MCP server named `novogent-ctx` over the same command layer ([src/commands.ts](src/commands.ts)), so a host calls the queries as tools instead of shelling out. Tools are `ctx_find`, `ctx_impact`, `ctx_twins`, `ctx_table`, `ctx_unit`, `ctx_symbol`, `ctx_consumers`, `ctx_callers`, `ctx_callees`, `ctx_pattern`, `ctx_adr`, `ctx_check`, `ctx_stats`, `ctx_recall`, `ctx_remember`, `ctx_verify`, `ctx_retire` and `ctx_promote`. Each takes an optional `format` of `text` (default) or `json`. A lookup that finds nothing returns `isError`; `ctx_check` reports its error count as an ordinary result.

The server builds the index once at startup and refreshes it incrementally when more than five seconds have passed since the last build, so a tool call reflects edits made during the session. Diagnostics go to stderr because stdout carries the JSON-RPC framing; pnpm also writes its run banner to stderr, and `-s` keeps it quiet.

Claude Code reads `.mcp.json` at the repository root. The file is local to one machine and is not committed, so add the entry yourself:

```json
{
  "mcpServers": {
    "novogent-ctx": { "command": "pnpm", "args": ["-s", "ctx:mcp"] }
  }
}
```

Codex reads `~/.codex/config.toml`. `command`, `args` and `cwd` are the stdio transport fields of `[mcp_servers.<name>]`:

```toml
[mcp_servers.novogent_ctx]
command = "pnpm"
args = ["-s", "ctx:mcp"]
cwd = "/absolute/path/to/novogent"
```

## Authoring exemplars

[patterns.yaml](patterns.yaml) is hand-maintained. An entry earns its place only when a construction repeats across owners and the nearest neighbour is not guaranteed to be correct.

- `applies` globs decide which paths the pattern is offered for.
- `exemplar` points at a file and an exported symbol; the span is located by name, so the pointer survives edits above it.
- `companions` name the things that must change together (the client schema, the router mount, the other catalog, the test) in concrete terms; every repository path a companion names must exist.
- `decisions` and `reference` must name a decision record and a reference of the `novogent` skill that exist when `pnpm ctx check` runs; it fails on either being unknown.

## Memory

Non-derivable knowledge (traps, environment facts, maintainer feedback, rejected alternatives) lives in [docs/memory/](../../docs/memory/README.md), which owns the entry contract. Write entries through `ctx remember` or `ctx_remember` rather than by hand, and keep anything the index can derive out of them. `ctx promote` and `ctx retire` delete an entry, and refuse while another file links it.

## Tests

`pnpm --filter @novogent/context test` runs vitest over hand-built indexes and over fixture workspaces created in the operating system's temporary directory; `NOVOGENT_CTX_ROOT` points the index at such a tree, and the schema fixtures link the checkout's installed Drizzle. `pnpm --filter @novogent/context check-types` typechecks the package and its tests.

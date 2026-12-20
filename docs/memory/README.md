# Memory

This directory holds knowledge that cannot be derived from source: decisions taken outside an ADR, traps that cost a session, environment facts, maintainer feedback and rejected alternatives. Anything a tool can read from code, manifests or schemas belongs to the knowledge index (`pnpm ctx`, [tooling/context](../../tooling/context/README.md)) and must not be written here.

Entries are shared across agents and hosts. They inform work; they do not override [AGENTS.md](../../AGENTS.md), an accepted decision or a procedure of the Novogent skill.

Memory is an inbox, not an archive. An entry reaches a reader only when that reader runs `ctx recall`, while a guard, a code comment or a procedure reaches the reader at the moment of the mistake. Once a fact has proved durable, it moves to its owner and the entry is deleted. The repository keeps no retired or promoted entries, and git history keeps their text.

## Entry contract

One file per fact, `docs/memory/<id>.md`, where `<id>` is a kebab-case slug equal to the frontmatter `id`.

```yaml
---
id: gateway-session-cwd-must-exist
type: trap # decision | trap | env | feedback | rejected
scope: # path globs or workspace package names this applies to
  - packages/hermes/**
  - "@novogent/hermes"
created: 2026-11-28
verified: 2026-11-28 # last date a session confirmed the fact against the checkout
links: [] # repository paths or URLs that ground the fact; required for decision and env; `ctx check --stale` watches them
tags: []
---
```

The body starts with `# Title`, states the fact in one or two sentences, then a `**Why:**` line and an `**Apply:**` line. Keep it within fourteen non-empty lines: an entry is a pointer to a consequence, not a document.

| Type       | Use                                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| `decision` | A routine choice made inside authorized work that later sessions must not silently reverse.           |
| `trap`     | A behaviour of a library, Hermes, a harness, a fixture or a command that produced a wrong conclusion. |
| `env`      | A fact about local services, ports, accounts or fixtures that source does not record.                 |
| `feedback` | Maintainer guidance on how work is done here, with the reason.                                        |
| `rejected` | An alternative that was evaluated and refused, so it is not re-proposed without new facts.            |

## Commands

| Purpose                              | Command                                                                                                     |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Recall entries for a path or topic   | `pnpm ctx recall <path, package or words>`                                                                  |
| Write an entry (validated, deduped)  | `pnpm ctx remember --id <slug> --type <type> --scope <glob,…> --title "…" --fact "…" --why "…" --apply "…"` |
| Confirm an entry still holds         | `pnpm ctx verify <id>`                                                                                      |
| Delete an entry moved to its owner   | `pnpm ctx promote <id> --to <path,…>`                                                                       |
| Delete an entry that no longer holds | `pnpm ctx retire <id>`                                                                                      |
| Validate every entry                 | `pnpm ctx:check` (`pnpm ctx check --stale` also flags linked files changed after `verified`)                |

Write entries through the CLI rather than by hand so the format stays uniform and near-duplicate slugs are refused; `--links` and `--tags` take comma-separated lists, and in zsh a scope glob is quoted so the shell does not expand it. Edit an existing entry in place when the fact changes, or rewrite it with `ctx remember --force`, which keeps its `created` date; do not add a second entry for the same trap. `pnpm ctx:check` runs in `pnpm run ci`: a broken link, an unknown scope or a malformed entry fails it.

Link the files a fact is grounded in, such as the module whose behaviour is the trap or the script that sets the environment fact. `--stale` reports an entry only when a linked file has a commit after `verified`; a scope such as `packages/**` changes every day and says nothing about one fact, so scopes decide where an entry is recalled, not when it goes stale.

## Lifecycle

An entry lives until one of these happens:

1. **It is promoted.** Move the fact to the first owner that fits, in this order: a guard or validator that refuses the mistake, a comment or JSDoc at the code that invites it, a test, the owning reference of the Novogent skill, an architecture decision, and last `AGENTS.md`, which every session loads, so only a repository-wide rule belongs there. Then run `pnpm ctx promote <id> --to <path>`, which deletes the entry.
2. **It is retired.** When the fact no longer holds, `pnpm ctx retire <id>` deletes it.
3. **It is confirmed.** An `env` fact or a `rejected` alternative that no owner can hold stays in memory; `pnpm ctx verify <id>` stamps the date.

Promotion and retirement refuse while another file still links the entry, so fold the fact into that file first. `pnpm ctx check` warns when an entry was last verified more than 30 days ago and when more than four entries share one scope, which means that scope's owner should hold them. These are warnings rather than errors, so the gate never fails on the calendar. A session that sees one handles it under the order above.

`pnpm ctx recall` accepts a file, a directory or a workspace package name. A directory recalls every entry whose scope reaches into it, so `pnpm ctx recall packages/hermes` returns entries scoped to `packages/hermes/**`; path prefixes compare whole segments. A package name and its directory recall the same entries.

## What does not belong here

- Units, exports, consumers, callers, tables and procedures: `pnpm ctx unit|symbol|consumers|callers|table`.
- Procedures and rules: the owning reference under `.agents/skills/novogent/references/`.
- Architectural decisions: `.agents/skills/novogent/decisions/`, listed in the [decision catalog](../../.agents/README.md#decision-catalog).
- Task state, acceptance and handoff: [docs/work/](../work/README.md).
- Facts about the user or one machine: that host's own memory (AGENTS.md "Project knowledge lives in the repository").

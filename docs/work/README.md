# Plans and tasks

This file owns the work-record contract. The [documentation catalog](../README.md) defines the surrounding layout.

A **task** owns one bounded outcome, its acceptance criteria and the evidence for delivery. A **plan** owns a larger outcome, its delivery strategy and integration proof. Tasks may stand alone or belong to one plan. A plan's members and progress are derived from task records; never maintain a second task list or completion counter in metadata.

Create real records only when the maintainer requests work records. Implementing or testing the work system is not authorization to populate these directories.

## Storage and identity

Records are UTF-8 Markdown (`.md`) with YAML frontmatter, stored directly in [tasks/](tasks/) or [plans/](plans/). Both use:

```text
YYYY-MM-DD-kebab-case-name-xxxxxxxx.md
```

| Part      | Contract                                                                                                                                                          |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date      | Real UTC creation date. Immutable; also checked against the first history event.                                                                                  |
| Name      | Lowercase kebab-case slug assigned at creation. Diacritics are removed; Unicode letters and digits are retained.                                                  |
| ID        | Eight cryptographically random lowercase alphanumeric characters, `[a-z0-9]`. Immutable and unique across both directories, including done and cancelled records. |
| Extension | `.md`; not MDX.                                                                                                                                                   |

The filename owns the ID and creation date. The directory owns the record kind. The first H1 owns the current title. A title edit changes neither the filename nor identity. Relationships use exact IDs, never titles, paths or partial matches. A deliberate filename rename must preserve ID/date and update ordinary Markdown links.

Keep status and version labels out of filenames. Terminal records stay in place, retaining their IDs, relationships and history. The CLI supports creation, inspection, editing, transitions and validation; it does not delete or automatically archive records. Only record files and `.gitkeep` are allowed in these flat directories. Duplicate IDs, invalid dates, nested directories, symlinks, hard links and unrecognised files fail validation.

## Metadata: schema version 1

Creation emits this shape for a task. Values here are illustrative:

```yaml
schemaVersion: 1
status: draft
priority: normal
owner: null
dependsOn: []
plan: null
reason: null
history:
  - at: 2026-11-28T12:00:00.000Z
    actor: novogent-setup
    action: create
    from: null
    to: draft
    reason: null
```

Plans use the same schema **without** the `plan` field. Every shown key is required; unknown keys, duplicate YAML keys, aliases, unsupported tags, ambiguous types and unknown schema versions are errors. Use the CLI to generate metadata rather than copying this example into records.

| Field           | Meaning                                                                                                                     |
| --------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion` | Exactly `1`. A future format requires an explicit migration.                                                                |
| `status`        | `draft`, `ready`, `in_progress`, `blocked`, `done` or `cancelled`.                                                          |
| `priority`      | `critical`, `high`, `normal` or `low`; default `normal`.                                                                    |
| `owner`         | A non-empty actor/session identifier only while `in_progress`; otherwise `null`.                                            |
| `dependsOn`     | At most 100 distinct IDs of the same kind: task → task, plan → plan.                                                        |
| `plan`          | Task-only: an existing plan ID or `null`.                                                                                   |
| `reason`        | Required explanation for `blocked` or `cancelled`; otherwise `null`.                                                        |
| `history`       | Ordered creation, edit and transition events. Each records UTC `at`, `actor`, `action`, `from`, `to` and nullable `reason`. |

History starts with `create: null → draft` on the filename's date. Later events must form a valid chronological chain ending at the current state. The current owner must match the latest actor while work is active. Events are appended by the CLI. Creation without `--actor` records `unspecified`; agents should supply their actual session identifier.

The CLI preserves the Markdown body during metadata-only updates and retains existing YAML comments. Formatting of changed YAML values may be normalised. History and actor names provide cooperative provenance, not authentication or tamper-proof audit logs; Git review remains necessary for hand edits and merges.

## Brief and proof

The body starts with exactly one H1 title. These ATX H2 sections are required, even in drafts:

| Section               | Required content                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `Objective`           | The observable outcome and its purpose.                                                                          |
| `Scope`               | Included work and explicit exclusions.                                                                           |
| `Delivery strategy`   | Plans only: sequencing, integration, operational recovery and how linked tasks deliver the objective.            |
| `Acceptance criteria` | Concrete, flat, top-level `- [ ]` checkboxes. One independently observable condition per checkbox.               |
| `Verification`        | Required proof, the actual caller or consumer, failure cases and applicable checks. Define this before starting. |
| `Evidence`            | Actual results, dates, commands or receipts, and what environment they establish.                                |
| `Notes`               | Decisions, unanswered questions, blockers, partial progress and resumption context.                              |

Draft templates contain explanatory HTML comments. Comments, code examples, empty checkboxes and standalone `TODO`, `TBD`, `pending`, `none` or `N/A` do not establish readiness or evidence. Nested or alternate-marker acceptance checkboxes are rejected to prevent unchecked conditions being overlooked. Close code fences and comments; duplicate required headings and unresolved merge markers are errors.

Before `ready`, fill Objective, Scope, Verification and concrete acceptance criteria; plans also need Delivery strategy and at least one member task. `ready` means the brief is defined, **not necessarily runnable**. Dependencies and plan state determine whether it can start.

After draft, Objective, Scope, Delivery strategy, acceptance wording and Verification are frozen, including code-block contents. Evidence, Notes, title and priority remain editable; acceptance checkmarks can change. Return to draft with a reason before changing agreed scope or dependencies. Moving tasks requires the task and affected plans to be draft. Adding tasks requires the receiving plan to be draft.

Completion requires checked acceptance criteria and non-placeholder Evidence. These structural checks cannot judge whether evidence is truthful or adequate. Distinguish source review, static checks, fixture execution, local runtime, device/provider proof and deployed evidence. A passing fixture does not prove delivery by a real provider. Never lower a proof requirement to close work; an authorised replan must record why the requirement changed.

## Lifecycle and ownership

| Current state | Allowed next states                            |
| ------------- | ---------------------------------------------- |
| `draft`       | `ready`, `cancelled`                           |
| `ready`       | `draft`, `in_progress`, `blocked`, `cancelled` |
| `in_progress` | `ready`, `blocked`, `done`, `cancelled`        |
| `blocked`     | `ready`, `cancelled`                           |
| `done`        | `ready`                                        |
| `cancelled`   | `ready`                                        |

- Transitioning to `in_progress` claims the record for `--actor`. Only that owner can edit or transition it while active.
- Leaving `in_progress` clears ownership. Returning it to `ready` is a release/handoff; write resumption context in Notes first.
- Blocking, cancelling, releasing, replanning to draft and reopening terminal work require `--reason`. Updating a blocked record's reason is an explicit edit.
- Ownership has no time-based expiry and is never automatically stolen. Time elapsed does not establish that an agent stopped working. Reconcile an orphaned session with the maintainer before using that recorded session identity to release its claim; name the recovery and its authorisation in the reason.
- Terminal records cannot be edited until reopened. Same-state transitions are errors. Reopening cannot invalidate an active or completed dependent, or leave an open task inside a terminal plan; reconcile downstream work first.

Actor identifiers are caller-supplied coordination labels. They do not grant repository, application or publishing permissions.

## Dependencies and plan semantics

Every dependency must exist and have the same kind as its dependent. Self-dependencies and cycles are rejected. Validation also checks the combined graph of plan dependencies, plan members and inherited plan prerequisites; individually acyclic task and plan graphs can otherwise create an impossible delivery order.

Starting or completing a record requires its dependencies to be `done`. A cancelled dependency is **not satisfied**. Either deliver/reopen it or explicitly replan the dependent's scope. Runnable work is derived from the current graph, never persisted as a stale flag.

A task with a plan can start only when that plan is `in_progress`. Suspend active tasks before suspending the parent plan. Plans can be independently owned by a coordinator while other actors own their tasks.

A plan closes only after all member tasks are terminal. `done` additionally requires at least one completed task, checked plan-level acceptance and the plan's own evidence. Cancelling every task cannot report successful plan delivery. Progress reports `done`, `cancelled` and `open` separately, and completing tasks does not automatically close the plan.

## Commands

Run from the repository root. Commands operate on the repository containing the CLI, not an inferred current-directory target.

```sh
pnpm task:create --name "Add Bot budget alerts" --actor novogent-setup
pnpm plan:create --name "Bot budget enforcement" --actor novogent-setup
pnpm work create --kind task --name "Wire alert consumer" --actor novogent-setup --plan PLAN_ID --depends-on TASK_ID
pnpm work list --kind task --status ready
pnpm work list --plan PLAN_ID --limit 50 --offset 0
pnpm work next
pnpm work next --kind task
pnpm work show --id TASK_ID --json
pnpm work:check
pnpm work:sequence
pnpm work lock
```

`pnpm work:sequence` prints every open task in dependency order, grouped into steps, with its status and whether it is runnable now; `--all` includes done tasks. Cancelled tasks and the tasks of a cancelled plan are left out of both views, while a dependency on a cancelled task stays visible because it is not satisfied. A task's step follows its own dependencies and every task of the plans its plan depends on, so tasks in one step can run in parallel. [sequence.md](sequence.md) is the committed form of the same order, generated by `pnpm work:sequence --write` and checked by `pnpm work:sequence --check` in `pnpm run ci`. It holds no status, so it is not a second task list: regenerate it in the change that creates or cancels tasks or plans, or edits dependencies or titles.

`TASK_ID`, `PLAN_ID` and `HASH` below are placeholders for actual IDs and the current SHA-256 hash. Repeated `--depends-on ID` options define the complete dependency list. Only `--depends-on` is repeatable. Unknown commands, unknown/inapplicable options, positional arguments, duplicate options and invalid values fail visibly.

Creation prints the repository-relative path by default. Each creation request produces a distinct record, even with the same name. Before retrying a creation whose output was lost, inspect the directory/list to avoid creating an unintended duplicate objective.

### Edit and advance

Read the record with `show --json`; keep its `data.hash`. Prepare a UTF-8 file containing the complete Markdown **body**, starting with the H1 and excluding frontmatter. Then:

```sh
pnpm work edit --id TASK_ID --actor novogent-setup --expect HASH --body-file /path/to/brief.md
pnpm work transition --id TASK_ID --actor novogent-setup --expect HASH --to ready
pnpm work transition --id TASK_ID --actor novogent-setup --expect HASH --to in_progress
pnpm work transition --id TASK_ID --actor novogent-setup --expect HASH --to blocked --reason "Waiting for the maintainer Expo account"
pnpm work transition --id TASK_ID --actor novogent-setup --expect HASH --to done
```

**Use the new hash returned by each successful edit/transition for the next operation.** Hashes cover the entire file, including manual prose edits and comments. A stale hash refuses the update rather than overwriting newer work. If an operation might already have succeeded, reread its state/history; do not blindly retry with the old hash.

Other edits:

```sh
pnpm work edit --id TASK_ID --actor novogent-setup --expect HASH --priority high
pnpm work edit --id TASK_ID --actor novogent-setup --expect HASH --plan PLAN_ID
pnpm work edit --id TASK_ID --actor novogent-setup --expect HASH --plan none
pnpm work edit --id TASK_ID --actor novogent-setup --expect HASH --depends-on FIRST_ID --depends-on SECOND_ID
pnpm work edit --id TASK_ID --actor novogent-setup --expect HASH --clear-dependencies
```

Hand-editing Markdown is supported; run `pnpm work:check` afterwards. Prefer the CLI for metadata/lifecycle changes so history, ownership and transition rules are enforced. A structurally invalid store refuses ordinary reads and mutations; repair the named file explicitly in an editor, then check again. Every record requires valid version-1 frontmatter and the required body sections.

### Browser editor

`pnpm work:ui [--port 4317] [--actor NAME]` serves a local editor on `127.0.0.1` and prints a link carrying a per-launch token; the server refuses API calls without that token or through another host name. It lists plans and tasks by readiness, status, plan and delivery step, and shows every metadata field, dependency in both directions, plan progress, acceptance progress, history and the current hash. The document pane renders the brief and edits its exact Markdown source; acceptance checkboxes toggle in place.

Every write goes through the same engine as the CLI, so hashes, history, ownership, frozen sections, transition rules and locks apply unchanged. A record changed on disk while you edit it is flagged, and the save is refused until you reload. The actor set in the status bar is recorded in history and becomes the owner on start. After each write the editor regenerates [sequence.md](sequence.md) when the graph changed. It watches the directories and refreshes open pages when an agent or editor changes a record.

### Output contract

All commands support `--help` and `--json`. JSON success is `{ "ok": true, "data": ... }` on stdout; JSON failure is `{ "ok": false, "error": { "code": "...", "message": "..." } }` on stderr with exit status 1. Help is human-readable even when `--json` is supplied. File and permission errors retain their operating-system error codes.

`list` returns summaries without the full body/history, an exact matching `total`, `offset`, `limit` and `hasMore`. Default limit is 50; maximum 100. `show` returns the complete body/history and current hash. `next` returns up to one currently runnable record, ordered by priority, then filename; it does not claim anything. Use `--kind` to select plans or tasks. `waitingOn` explains status, dependency and parent-plan barriers. `check` validates both directories and the complete graph, including terminal records, even when no work is currently runnable. `check --staged` instead validates the complete Git-index snapshot, including staged deletions, conflicts, file modes and relationships; untracked records and unstaged edits cannot satisfy its references.

## Concurrent writes and recovery

The storage implementation supports local macOS and Linux filesystems with hard links, same-filesystem atomic rename and directory `fsync`. Unsupported platforms fail explicitly. Network/distributed filesystem coordination and cross-checkout locks are not provided.

Each mutation acquires `docs/work/.create-record.lock` exclusively, then reads and validates the entire store. The lock records a random token, PID, hostname and start time. Concurrent writers fail with `WORK_LOCKED`; ordinary readers also refuse a held lock. No timeout steals a lock.

Updates check the caller's hash, validate the proposed graph, stage a complete file, flush it, recheck the store snapshot and lock, then publish it. Creation uses an exclusive hard link, so an occupied target cannot be overwritten. Updates use atomic rename. The destination and staging directories are flushed. Normal failures clean owned staging files and locks; a changed lock is not removed.

These guarantees coordinate participating CLI writers. Manual editors must not write concurrently with a CLI mutation. Snapshot rechecks detect edits observed before publication; a filesystem cannot provide a portable compare-and-swap against an uncooperative editor's write in the final publication interval. Separate checkouts must reconcile their records in Git and run the complete check after merging.

After interruption:

1. Run `pnpm work lock`. Inspect the recorded host/PID and `.work-write-*.tmp` files. A malformed or empty lock is a recovery case, not permission to steal it.
2. Confirm the recorded process has stopped and no writer or other recovery is running. Do not infer this from lock age; PID reuse and another host can make that inference wrong.
3. Inspect affected records and staging files. A pre-publication crash leaves the old record intact; a post-publication crash can leave the complete new record in place. Retain the current file unless an explicit reviewed recovery says otherwise. A leftover staging hard link may share the published file's inode.
4. After preserving any needed recovery material, remove only the abandoned `.work-write-*.tmp` paths and `.create-record.lock`. Do not delete or truncate a task/plan as lock cleanup.
5. Run `pnpm work:check`, then reread the record/hash before continuing. `PUBLICATION_UNCERTAIN` means publication happened but final durability confirmation failed; inspect rather than replaying the operation blindly.

Process-kill tests establish old-or-complete-new file behavior at the tested local boundaries. They do not simulate power loss or certify a particular filesystem's hardware durability.

## Limits and enforcement

| Boundary      | Limit                                      |
| ------------- | ------------------------------------------ |
| Filename      | 255 UTF-8 bytes                            |
| Record        | 1 MiB                                      |
| Frontmatter   | 128 KiB                                    |
| Store         | 10,000 records and 64 MiB combined content |
| Dependencies  | 100 distinct IDs per record                |
| History       | 500 events per record                      |
| Actor / owner | 120 characters, single-line                |
| Reason        | 2,000 characters, single-line              |

Exceeding a limit is a visible error. Do not truncate history, silently drop records or bypass validation to fit. A larger storage/history design needs a deliberate versioned contract change.

`pnpm work:check` validates the working tree; there is no hosted CI, so `pnpm run ci` runs it locally. Pre-commit uses `pnpm work:check --staged` so unstaged fixes cannot hide an invalid staged record or missing dependency. The index reader bounds Git object reads and rechecks its snapshot before reporting success. The repository tooling tests run through `pnpm --filter @novogent/scripts test` and use temporary repositories. They cover the actual package commands, valid/invalid lifecycle paths, schema/graph errors, stale edits, competing processes, atomic publication, partial staging and explicit crash recovery.

## Implementation ownership

One shared engine owns tasks and plans. Markdown files are the source of truth; there is no mutable work index or database to drift from them. `work-schema.mjs` owns parsing and invariants, `work-store.mjs` owns filesystem safety, `work-index.mjs` adapts the same validation to staged Git blobs, `work-engine.mjs` owns operations and views, and `work-cli.mjs` owns argument/output boundaries.

The tooling package declares `yaml` through the workspace catalog. This dependency provides a maintained YAML parser, duplicate-key diagnostics and comment-preserving updates; a custom frontmatter parser would add a second language implementation to maintain. No application runtime package or service is required.

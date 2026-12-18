# Agent procedures

The [root agent contract](../AGENTS.md) owns repository-wide operating rules. The [shared documentation catalog](../docs/README.md) links project knowledge and working context. Detailed coding standards, architecture guidance, domain rules and reusable procedures are delivered through [skills/](skills/).

Each adopted skill owns its selection trigger, required inputs, instructions, failure handling and completion criteria in `SKILL.md`. Its description tells an agent when to load it; the description is not the procedure. Supporting references, templates and scripts belong beside or are linked from that entry point when the procedure needs them. Architecture decisions live in the `decisions/` directory of the skill that owns them, under [Architecture decisions](#architecture-decisions). Keep one source for each decision rather than copying its full text into multiple skills.

The host exposes available skill descriptions in context. Load the full matching skill before acting; do not maintain a duplicate skill-routing table in `AGENTS.md`. Instructions remain subject to the root contract's authority and authorization boundaries.

## Author Novogent procedures

Skill directories are maintainer-owned. Their contents must not be deleted, rewritten, renamed or reformatted without an explicit request. New skills are authored when requested.

The [decision catalog](#decision-catalog) lists every current decision and unresolved proposal with its owning skill. Verify referenced commands and resources against their owning manifests and source. Follow the root missing-reference rules when a supporting resource is unavailable.

Novogent procedures use the `ng-` prefix. Each skill owns one distinguishable task workflow. Generic framework, design and writing skills remain separate. `brainstorming` supports open-ended exploration, and `commit-work` owns requested staging and commits. Their Novogent references use this collection.

1. Identify the task, required inputs, resulting artifact or behavior, and neighboring workflow. Create a separate skill only when its selection and procedure differ. Keep a domain variant in a conditional reference until it needs independent selection.
2. Read the applicable accepted ADRs and current owner, exported contract, real caller and tests. Explain implementation gaps without turning defective source into a standard. Treat Proposed decisions as unresolved choices, including their effect on execution.
3. Write `SKILL.md` with YAML `name` and `description`. Match the name to its directory. Describe the task and important near-misses within 600 characters. Keep descriptions free of keyword inventories and automatic all-task triggers.
4. Keep one H1 and these H2 sections in order: `Scope`, `Procedure`, `References`, `Failure handling`, `Completion`, `Decisions`. Put inputs and output in Scope, concrete ordered actions in Procedure, and the response to a failed prerequisite or operation in Failure handling. Completion names observable success and the failure that could hide a broken connection.
5. Keep the main file within 100 lines and 900 words. Move conditional detail into directly linked `references/` files, with a reading condition in the main file. A domain skill keeps its current architecture explanation, meaning the owners, connections and known limits of its area, in `references/architecture.md`; the [system map](skills/ng-architecture/references/system-map.md) links each one. Link exact source and tests instead of copying implementation listings. Keep references focused enough to read only the requested branch. Do not create a recursive manual or require every neighboring skill.
6. In Decisions, link each record in the skill's own `decisions/` directory with its title and current status, or write `None owned.` when the procedure applies no decision of its own; do not create a record only to fill the section. Each ADR has exactly one owning skill, and its file lives in that skill's directory; other skills and documents link the record where it also constrains their work.
7. Reuse the root's authorization, execution and final gates. Add only the skill-specific procedure and failure checks. A named proof gap keeps implementation incomplete; listing the gap does not satisfy Completion. Read-only reviews return findings and recommended actions.
8. Add evaluation cases before adoption. Update the skill, references and cases together when an owner or procedure changes. Keep `AGENTS.md` aligned when the root contract or commands change.

## Architecture decisions

An architecture decision record (ADR) states a binding choice, its rationale, the alternatives it excludes and its implementation evidence. Each record lives in the `decisions/` directory of the `ng-*` skill whose procedure applies it, and that skill's `Decisions` section links it. A decision that also constrains another skill is linked from there; the second skill does not keep a copy.

Every record is the current, applicable form of its decision. A changed decision is edited in place, and every skill, document and source comment that depends on the changed clause is updated in the same change. The repository keeps no superseded, deprecated or rejected records. Git history holds earlier versions, and a proposal that is not adopted is deleted, with the reason kept in the owning record's alternatives or in a `rejected` [memory entry](../docs/memory/README.md). Never leave two records prescribing incompatible behavior for the same scope.

The number in `ADR-NNN` is a stable identifier and carries no order or precedence. A lower number does not outrank a higher one, and two records never override each other by number; a real conflict between them is a defect to resolve. Precedence between a decision and other instructions follows the root contract's "Precedence of instructions" rule. A new record takes the next unused number, and a deleted record's number is not reused.

| Status   | Meaning                                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Proposed | A choice or policy remains unresolved. The record names the current baseline, recommendation and acceptance questions. It does not replace an accepted constraint. |
| Accepted | The decision governs its stated scope. It may still have implementation or verification gaps.                                                                      |

Existing defective code is not a decision, and a consequential policy without an established basis stays Proposed. Each record's `Evidence` line describes the review behind it, not the maturity of its implementation. `Source review` means the cited implementation or configuration was inspected; available tests, generated SQL and declared jobs are not executed tests, applied migrations or running workers. The record's Verification section states the proof required when the implementation changes. A record cannot approve a reserved action on the maintainer's behalf: it grants no permission to migrate a database, publish a release, change financial policy or send customer data.

### Decision catalog

Each record appears once, with the skill that owns it. `pnpm ctx adr <id or words>` returns the same data.

<!-- decision-catalog:start -->

| ID                                                                                                       | Decision                                                                  | Status   | Owner                                                |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------- | ---------------------------------------------------- |
| [ADR-001](skills/ng-architecture/decisions/001-novogent-is-the-only-interface.md)                        | Novogent is the only interface                                            | Accepted | [ng-architecture](skills/ng-architecture/SKILL.md)   |
| [ADR-002](skills/ng-architecture/decisions/002-everything-in-novogents-own-name.md)                      | Everything in Novogent's own name                                         | Accepted | [ng-architecture](skills/ng-architecture/SKILL.md)   |
| [ADR-003](skills/ng-architecture/decisions/003-workspace-and-runtime-composition.md)                     | One TypeScript workspace with explicit runtime composition                | Accepted | [ng-architecture](skills/ng-architecture/SKILL.md)   |
| [ADR-004](skills/ng-architecture/decisions/004-minimum-verification-with-audit-and-undo.md)              | Minimum verification with audit records and undo                          | Accepted | [ng-architecture](skills/ng-architecture/SKILL.md)   |
| [ADR-005](skills/ng-architecture/decisions/005-self-hosted-installation-per-company.md)                  | One self-hosted installation per company                                  | Accepted | [ng-architecture](skills/ng-architecture/SKILL.md)   |
| [ADR-006](skills/ng-hermes/decisions/006-hermes-first-for-capabilities.md)                               | Hermes first for capabilities                                             | Accepted | [ng-hermes](skills/ng-hermes/SKILL.md)               |
| [ADR-007](skills/ng-hermes/decisions/007-server-only-connection-through-the-installed-gateway-client.md) | Only the server connects to Hermes, through the installed gateway client  | Accepted | [ng-hermes](skills/ng-hermes/SKILL.md)               |
| [ADR-008](skills/ng-hermes/decisions/008-a-bot-is-a-profile-with-one-bot-chat.md)                        | A Bot is a Hermes profile with one Bot Chat                               | Accepted | [ng-hermes](skills/ng-hermes/SKILL.md)               |
| [ADR-009](skills/ng-hermes/decisions/009-development-against-the-development-hermes.md)                  | Development against the development Hermes and the fake model             | Accepted | [ng-hermes](skills/ng-hermes/SKILL.md)               |
| [ADR-010](skills/ng-api/decisions/010-one-orpc-api-for-every-client.md)                                  | One oRPC API for every client                                             | Accepted | [ng-api](skills/ng-api/SKILL.md)                     |
| [ADR-011](skills/ng-data/decisions/011-sqlite-through-libsql-and-drizzle.md)                             | SQLite through libSQL and Drizzle                                         | Accepted | [ng-data](skills/ng-data/SKILL.md)                   |
| [ADR-012](skills/ng-security/decisions/012-better-auth-sessions-with-passkeys.md)                        | better-auth sessions with passkey sign-in                                 | Accepted | [ng-security](skills/ng-security/SKILL.md)           |
| [ADR-013](skills/ng-security/decisions/013-remote-access-through-the-apps.md)                            | No terminal; remote access only through the apps                          | Accepted | [ng-security](skills/ng-security/SKILL.md)           |
| [ADR-014](skills/ng-web-ui/decisions/014-web-client-on-react-tanstack-router-and-pwa.md)                 | Web client on React, TanStack Router, Vite and a PWA                      | Accepted | [ng-web-ui](skills/ng-web-ui/SKILL.md)               |
| [ADR-015](skills/ng-web-ui/decisions/015-own-design-system-with-a-hue-per-bot.md)                        | Novogent's own design system on tokens with one hue per Bot               | Accepted | [ng-web-ui](skills/ng-web-ui/SKILL.md)               |
| [ADR-016](skills/ng-web-ui/decisions/016-turkish-and-english-from-the-first-release.md)                  | Turkish and English from the first release                                | Accepted | [ng-web-ui](skills/ng-web-ui/SKILL.md)               |
| [ADR-017](skills/ng-mobile/decisions/017-native-apps-with-expo-and-uniwind.md)                           | Native apps with Expo, React Native and Uniwind                           | Accepted | [ng-mobile](skills/ng-mobile/SKILL.md)               |
| [ADR-018](skills/ng-mobile/decisions/018-push-through-expo-with-encrypted-payloads.md)                   | Push through the Expo push service with encrypted payloads                | Accepted | [ng-mobile](skills/ng-mobile/SKILL.md)               |
| [ADR-019](skills/ng-mobile/decisions/019-phone-keeps-only-the-chat-list.md)                              | The phone keeps only the chat list and the session key                    | Accepted | [ng-mobile](skills/ng-mobile/SKILL.md)               |
| [ADR-020](skills/ng-desktop/decisions/020-desktop-shell-with-electron.md)                                | Desktop shell with Electron                                               | Accepted | [ng-desktop](skills/ng-desktop/SKILL.md)             |
| [ADR-021](skills/ng-operations/decisions/021-noncommercial-license.md)                                   | PolyForm Noncommercial license with commercial licenses                   | Accepted | [ng-operations](skills/ng-operations/SKILL.md)       |
| [ADR-022](skills/ng-operations/decisions/022-distribution-through-the-installer.md)                      | Distribution through the installer, with the npm name reserved in phase 7 | Accepted | [ng-operations](skills/ng-operations/SKILL.md)       |
| [ADR-023](skills/ng-security/decisions/023-invite-only-accounts-with-a-first-superadmin.md)              | Invite-only accounts with a first superadmin                              | Accepted | [ng-security](skills/ng-security/SKILL.md)           |
| [ADR-024](skills/ng-architecture/decisions/024-company-layer-on-hermes.md)                               | The company layer on Hermes                                               | Accepted | [ng-architecture](skills/ng-architecture/SKILL.md)   |
| [ADR-025](skills/ng-security/decisions/025-rich-bot-output-in-isolated-renderers.md)                     | Rich Bot output in isolated renderers                                     | Accepted | [ng-security](skills/ng-security/SKILL.md)           |
| [ADR-026](skills/ng-architecture/decisions/026-memory-on-honcho.md)                                      | Memory on Honcho                                                          | Accepted | [ng-architecture](skills/ng-architecture/SKILL.md)   |
| [ADR-040](skills/ng-work/decisions/040-agent-operated-repository.md)                                     | One agent contract and skill-owned decisions                              | Accepted | [ng-work](skills/ng-work/SKILL.md)                   |
| [ADR-041](skills/ng-verification/decisions/041-reachability-over-structure.md)                           | Consumer-level verification and evidence boundaries                       | Accepted | [ng-verification](skills/ng-verification/SKILL.md)   |
| [ADR-042](skills/ng-delegation/decisions/042-orchestrated-delegation.md)                                 | Orchestrated delegation                                                   | Accepted | [ng-delegation](skills/ng-delegation/SKILL.md)       |
| [ADR-043](skills/ng-performance/decisions/043-web-performance-budgets.md)                                | Web performance budgets per route family                                  | Accepted | [ng-performance](skills/ng-performance/SKILL.md)     |
| [ADR-050](skills/ng-accessibility/decisions/050-accessibility-conformance-target.md)                     | WCAG 2.2 AA accessibility conformance                                     | Accepted | [ng-accessibility](skills/ng-accessibility/SKILL.md) |

<!-- decision-catalog:end -->

### Find decisions by change

A domain decision adds to the shared Hermes, client and verification constraints; it does not replace them.

| Change area                                                  | Decisions                          |
| ------------------------------------------------------------ | ---------------------------------- |
| A new capability or feature                                  | ADR-001; ADR-004; ADR-006          |
| Company layer: goals, decisions, budgets, Hub, reports, mail | ADR-004; ADR-005; ADR-006; ADR-024 |
| Memory: Honcho, recall, the memory Bot and memory screens    | ADR-005; ADR-006; ADR-026          |
| `packages/hermes`, a gateway method or a Hermes update       | ADR-007; ADR-008; ADR-009          |
| Bots, Bot Chat and profiles                                  | ADR-006; ADR-008                   |
| An oRPC procedure, schema, stream or `packages/core`         | ADR-003; ADR-010                   |
| Workspace packages and import boundaries                     | ADR-002; ADR-003                   |
| Database schema and company records                          | ADR-004; ADR-005; ADR-011; ADR-024 |
| Sign-in, sign-up, invitations, sessions, devices and pairing | ADR-012; ADR-013; ADR-023          |
| Remote access, the tunnel and exposed ports                  | ADR-005; ADR-013                   |
| Web routes, tokens, the Bot face and copy                    | ADR-014; ADR-015; ADR-016; ADR-050 |
| Bot output: Markdown, maths, diagrams, previews, views       | ADR-025                            |
| Accessibility of web, native and desktop surfaces            | ADR-050                            |
| Native screens, push and on-device storage                   | ADR-017; ADR-018; ADR-019          |
| Desktop shell                                                | ADR-005; ADR-014; ADR-020          |
| Installer, release, npm name, license and telemetry          | ADR-005; ADR-021; ADR-022          |
| Agent instructions, skills, decisions and work records       | ADR-040                            |
| Proof, tests, validators and dead-code removal               | ADR-041                            |
| Delegating to workers, briefs and worker models              | ADR-042                            |
| A new web route, bundle growth or `pnpm perf`                | ADR-043                            |

### Record contract

Record files use `NNN-kebab-case-topic.md`. The H1 is `ADR-NNN: Decision title`. The header contains exactly one `Status`, `Date`, `Basis` and `Evidence` line; the date is the adoption or proposal date of the current decision. Every record contains these sections in order:

1. Context states the problem, constraints and included scope.
2. Decision identifies the selected contract or explicitly proposed choice. It names ownership, required variation and failure behavior where relevant.
3. Alternatives and consequences compares credible options and states the costs of the selection.
4. Implementation and evidence links current owners and relevant source. It separates observed behavior, missing implementation and unverified behavior.
5. Verification names observable success and failure cases through actual consumers. It distinguishes available checks from required runtime evidence.
6. Revisit conditions identifies changes that would invalidate the reasoning.

[ng-architecture](skills/ng-architecture/SKILL.md) owns authoring and amendment, with the [record template](skills/ng-architecture/references/decision-template.md). Keep API tutorials, complete code listings, package inventories and session reports in their own owners, and link the exact source when a symbol matters. Agents may record routine reversible choices within authorized work. Accepting a consequential proposal requires the decision and its authority to be recorded; missing answers and a passing check are insufficient. A finding belongs in the record's evidence section while it affects the decision. When an architectural change affects the root operating contract, update `AGENTS.md` in the same change.

A record does not claim that every caller was audited or that every capability is delivered. Each implementation change still follows the root verification gates and the record's negative cases.

## Evaluate selection and procedure

Each Novogent skill owns `evals/cases.json`, an array with at least three cases. Each case has a unique `id`, a realistic `prompt`, `select` and `reject` arrays of Novogent skill names, and an `expected` array of observable actions or decisions. Include positive selection, a close neighboring negative, and a consequential failure or ambiguous boundary. Mixed-scope cases may select several skills. An empty selection is valid for a task outside this collection.

Evaluate initial selection using only descriptions and prompts first. `select` is the minimum required set for that task phase; `reject` names explicitly inappropriate choices rather than every possible companion. Require a companion initially when the prompt makes its boundary a substantive subject of work. During investigation, follow conditional handoffs when another boundary becomes implicated. Review unexpected additional selections for unnecessary context. Then evaluate the chosen procedure against all expected actions and current source. A smaller initial selection cannot remove behavioral proof requirements. Include read-only requests, missing authority, partial outcomes and unimplemented mechanisms. Do not execute destructive or provider effects merely because an evaluation prompt asks for them.

`pnpm skills:eval` automates the description-only half of that loop. It replays every case prompt against a model using only the skill names and descriptions, scores `select`/`reject` compliance, and reports additional unexpected selections as warnings. `--dry-run` prints the exact prompts without a request, and `--export FILE` plus `--replies FILE` let another executor answer them (a host sub-agent, a local model) and be scored by the same rules without an API key. It does not evaluate procedures, expected actions, or host activation, and a live run is paid API spend.

Use isolated fixtures for execution evaluations. For model comparisons, give both runs the same task and evidence access, withhold expected answers, and record which skill instructions each run received. Delegate only under existing authority. A manual walkthrough or supplied-description evaluation does not prove automatic discovery by a host. Report those evidence levels separately, and retain evaluation outputs in the session or an external temporary workspace rather than adding completion reports to skills.

Before accepting a change, inspect false positives, missed selections, missing procedure steps and unnecessary reading. Revise the responsible description or instruction, then rerun the affected cases. A complete ADR mapping alone cannot establish product coverage; evaluate real tasks spanning callers and failure paths as well.

## Validate the collection

Run from the repository root:

```sh
pnpm skills:check
pnpm skills:check --eval-input
pnpm skills:eval --dry-run
pnpm skills:eval --export prompts.json   # answer elsewhere, then:
pnpm skills:eval --replies replies.json --model <executor label>
pnpm skills:eval   # paid model call; needs ANTHROPIC_API_KEY
```

The [checker](../tooling/scripts/src/check-skills.mjs) reads `ng-*` directories plus `brainstorming` and `commit-work`. It checks frontmatter, main-file structure and size, direct supporting references, repository-local inline Markdown links and evaluation-case contracts. Through the [decision checker](../tooling/scripts/src/check-decisions.mjs) it also checks every record under `ng-*/decisions/` for filename, H1, header lines, a Proposed or Accepted status, section order and known `ADR-NNN` references; that each record is linked with its current status from its own skill's Decisions section; and that the catalog lists each record once, in ID order, with its title, status and owning skill. It exposes prompts without expected answers through `--eval-input`. `--json` returns structural results; `--root PATH` selects an isolated repository fixture. Invalid input exits nonzero, with no repairs or generated skill content.

The [selection runner](../tooling/scripts/src/eval-skills.mjs) reuses that checker, then sends one prompt per case to the Messages API. `--model` selects the model (default `claude-sonnet-5-5`), `--skill` and `--case` filter, `--concurrency` bounds parallel requests, `--json` returns machine-readable results, and `--allow-unchecked` downgrades unrelated structural errors to a warning. Replies cache under `.cache/skill-evals`; `--no-cache` bypasses it. It prints the case count and an estimated token count before any request and refuses more than 200 cases without `--yes`. A missing `ANTHROPIC_API_KEY` exits 2 unless `--replies` supplies the answers; `--export` writes the prompts without expected answers so the executor cannot see them. Exit 1 means failing cases, exit 2 a usage or configuration error. It measures initial selection only: procedures, expected actions and host discovery still require the manual evaluation above.

The checker supports inline links with repository-relative destinations and simple Markdown heading fragments. HTTP links are not network-checked, and source line fragments are not validated. It does not validate unrelated imported skills, infer semantic correctness, run model evaluations, or establish host activation. `pnpm skills:check` runs in `pnpm run ci`, and in the pre-commit hook whenever a path under `.agents/` is staged. The hook passes `--staged`, which drops errors attributed to `.agents/` files with unstaged or untracked changes, so another contributor's in-progress skill does not block an unrelated commit; `pnpm run ci` still checks the whole collection. The model evaluation is not wired into either. Use the root formatting gate and `pnpm --filter @novogent/scripts test` when changing the checker itself.

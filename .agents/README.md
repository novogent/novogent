# Agent procedures

The [root agent contract](../AGENTS.md) owns repository-wide operating rules. The [documentation catalog](../docs/README.md) links project knowledge and working context. Coding standards, architecture guidance, domain rules and repeatable procedures are delivered through one skill, [novogent](skills/novogent/SKILL.md).

| Path under `skills/novogent/` | Holds |
| --- | --- |
| `SKILL.md` | The router: how to choose, and one table row per reference. It holds no procedure. |
| `references/<name>.md` | One procedure: scope, steps, references, failure handling, completion and the decisions it owns. |
| `references/<name>/<topic>.md` | Detail that only some of that procedure's work needs, with the area's current architecture in `architecture.md`. |
| `decisions/NNN-<topic>.md` | Every architecture decision record, under [Architecture decisions](#architecture-decisions). |
| `evals/<name>.json` | The routing cases of that reference. |
| `tools/<name>/` | Scripts and assets a procedure runs. |

Loading is a rule of the root contract ("Load the Novogent skill first"), not a match on the skill's description. The routing table lives in `SKILL.md` alone; do not repeat it in `AGENTS.md`. The other folders under [skills/](skills/) are vendor skills, covered by the root rule "Vendor skills are proposals".

## Author Novogent procedures

The skill is maintainer-owned. Do not delete, rewrite, rename or reformat its contents without a request that covers them. A change that makes a reference wrong does cover it: correct the affected statement in the same commit.

1. Find the owner first. A fact about one area goes to that area's reference or its `architecture.md`, a rule for every task to `AGENTS.md`, a binding choice to a decision, and a trap with no better owner to `docs/memory/`.
2. Add a reference only when its work and procedure differ from every existing row. A variant of an existing procedure is a topic. Never add a second Novogent skill.
3. Read the applicable accepted decisions, the current owner, the exported contract, a real caller and its tests. Explain implementation gaps without turning defective source into a standard. Treat Proposed decisions as unresolved choices, including their effect on execution.
4. Write the routing row in the group that fits: an area, one concern of interface craft, a procedure for a kind of work, or a procedure that runs only on request. Describe the work, not keywords, and name the neighbour when two rows could match. The link label is the reference's name.
5. Write the reference with one H1 and these H2 sections in order: `Scope`, `Procedure`, `References`, `Failure handling`, `Completion` and, when it owns a record, `Decisions`. Scope opens with when to use it and which neighbour takes the adjacent work, then the inputs and the output. Procedure holds concrete ordered actions. Failure handling answers a failed prerequisite or operation. Completion names observable success and the failure that could hide a broken connection.
6. Keep a reference within 100 lines and 1,000 words. Move conditional detail into topics, and link each from the References section with the condition for reading it. An area keeps its current architecture, meaning owners, connections and known limits, in `architecture.md`, which the [system map](skills/novogent/references/architecture/system-map.md) links. Split a topic before it reaches 48 KB, by what is read together rather than by length. Link exact source and tests instead of copying listings.
7. Reuse the root's authorization, execution and final gates. Add only the specific procedure and failure checks. A named proof gap keeps implementation incomplete; listing the gap does not satisfy Completion. Read-only reviews return findings and recommended actions.
8. Add the routing cases in the same change, and update the row, the reference and its cases together when an owner or procedure changes. Keep `AGENTS.md` aligned when the root contract or commands change.

## Architecture decisions

An architecture decision record (ADR) states a binding choice, its rationale, the alternatives it excludes and its implementation evidence. Every record lives in [decisions/](skills/novogent/decisions/). Exactly one reference owns it, the one whose procedure applies it, and that reference's `Decisions` section links it with its title and status. A decision that also constrains another area is linked from that area's reference; it is never copied.

Every record is the current, applicable form of its decision. A changed decision is edited in place, and every reference, document and source comment that depends on the changed clause is updated in the same change. The repository keeps no superseded, deprecated or rejected records. Git history holds earlier versions, and a proposal that is not adopted is deleted, with the reason kept in the owning record's alternatives or in a `rejected` [memory entry](../docs/memory/README.md). Never leave two records prescribing incompatible behavior for the same scope.

The number in `ADR-NNN` is a stable identifier and carries no order or precedence. A lower number does not outrank a higher one, and two records never override each other by number; a real conflict between them is a defect to resolve. Precedence between a decision and other instructions follows the root contract's "Precedence of instructions" rule. A new record takes the next unused number of its group (areas 001-039, procedures 040-049, interface craft 050-059), and a deleted record's number is not reused.

| Status | Meaning |
| --- | --- |
| Proposed | A choice or policy remains unresolved. The record names the current baseline, recommendation and acceptance questions. It does not replace an accepted constraint. |
| Accepted | The decision governs its stated scope. It may still have implementation or verification gaps. |

Existing defective code is not a decision, and a consequential policy without an established basis stays Proposed. Each record's `Evidence` line describes the review behind it, not the maturity of its implementation. `Source review` means the cited implementation or configuration was inspected; available tests, generated SQL and declared jobs are not executed tests, applied migrations or running workers. The record's Verification section states the proof required when the implementation changes. A record cannot approve a reserved action on the maintainer's behalf: it grants no permission to migrate a database, publish a release, change financial policy or send customer data.

### Decision catalog

Each record appears once, with the area whose reference owns it. `pnpm ctx adr <id or words>` returns the same data.

<!-- decision-catalog:start -->

| ID | Decision | Status | Area |
| --- | --- | --- | --- |
| [ADR-001](skills/novogent/decisions/001-novogent-is-the-only-interface.md) | Novogent is the only interface | Accepted | [architecture](skills/novogent/references/architecture.md) |
| [ADR-002](skills/novogent/decisions/002-everything-in-novogents-own-name.md) | Everything in Novogent's own name | Accepted | [architecture](skills/novogent/references/architecture.md) |
| [ADR-003](skills/novogent/decisions/003-workspace-and-runtime-composition.md) | One TypeScript workspace with explicit runtime composition | Accepted | [architecture](skills/novogent/references/architecture.md) |
| [ADR-004](skills/novogent/decisions/004-minimum-verification-with-audit-and-undo.md) | Minimum verification with audit records and undo | Accepted | [architecture](skills/novogent/references/architecture.md) |
| [ADR-005](skills/novogent/decisions/005-self-hosted-installation-per-company.md) | One server with a database and Hermes homes per workspace | Accepted | [architecture](skills/novogent/references/architecture.md) |
| [ADR-006](skills/novogent/decisions/006-hermes-first-for-capabilities.md) | Hermes first for capabilities | Accepted | [hermes](skills/novogent/references/hermes.md) |
| [ADR-007](skills/novogent/decisions/007-server-only-connection-through-the-installed-gateway-client.md) | Only the server connects to Hermes, through the installed gateway client | Accepted | [hermes](skills/novogent/references/hermes.md) |
| [ADR-008](skills/novogent/decisions/008-a-bot-is-a-profile-with-one-bot-chat.md) | A Bot is a Hermes profile with one Bot Chat | Accepted | [hermes](skills/novogent/references/hermes.md) |
| [ADR-009](skills/novogent/decisions/009-development-against-the-development-hermes.md) | Development against the development Hermes and the fake model | Accepted | [hermes](skills/novogent/references/hermes.md) |
| [ADR-010](skills/novogent/decisions/010-one-orpc-api-for-every-client.md) | One oRPC API for every client | Accepted | [api](skills/novogent/references/api.md) |
| [ADR-011](skills/novogent/decisions/011-sqlite-through-libsql-and-drizzle.md) | SQLite through libSQL and Drizzle | Accepted | [data](skills/novogent/references/data.md) |
| [ADR-012](skills/novogent/decisions/012-better-auth-sessions-with-passkeys.md) | better-auth sessions with passkey sign-in | Accepted | [security](skills/novogent/references/security.md) |
| [ADR-013](skills/novogent/decisions/013-remote-access-through-the-apps.md) | No terminal; remote access only through the apps | Accepted | [security](skills/novogent/references/security.md) |
| [ADR-014](skills/novogent/decisions/014-web-client-on-react-tanstack-router-and-pwa.md) | Web client on React, TanStack Router, Vite and a PWA | Accepted | [web-ui](skills/novogent/references/web-ui.md) |
| [ADR-015](skills/novogent/decisions/015-own-design-system-with-a-hue-per-bot.md) | Novogent's own design system on tokens with one hue per Bot | Accepted | [web-ui](skills/novogent/references/web-ui.md) |
| [ADR-016](skills/novogent/decisions/016-turkish-and-english-from-the-first-release.md) | Turkish and English from the first release | Accepted | [web-ui](skills/novogent/references/web-ui.md) |
| [ADR-017](skills/novogent/decisions/017-native-apps-with-expo-and-uniwind.md) | Native apps with Expo, React Native and Uniwind | Accepted | [mobile](skills/novogent/references/mobile.md) |
| [ADR-018](skills/novogent/decisions/018-push-through-expo-with-encrypted-payloads.md) | Push with payloads the company's server encrypts | Accepted | [mobile](skills/novogent/references/mobile.md) |
| [ADR-019](skills/novogent/decisions/019-phone-keeps-only-the-chat-list.md) | The phone keeps only the chat list and the session key | Accepted | [mobile](skills/novogent/references/mobile.md) |
| [ADR-020](skills/novogent/decisions/020-desktop-shell-with-electron.md) | Desktop shell with Electron | Accepted | [desktop](skills/novogent/references/desktop.md) |
| [ADR-021](skills/novogent/decisions/021-noncommercial-license.md) | PolyForm Noncommercial license with commercial licenses | Accepted | [operations](skills/novogent/references/operations.md) |
| [ADR-022](skills/novogent/decisions/022-distribution-through-the-installer.md) | Distribution through the installer, with the npm name reserved in phase 7 | Accepted | [operations](skills/novogent/references/operations.md) |
| [ADR-023](skills/novogent/decisions/023-invite-only-accounts-with-a-first-superadmin.md) | Invite-only accounts with a first superadmin | Accepted | [security](skills/novogent/references/security.md) |
| [ADR-024](skills/novogent/decisions/024-company-layer-on-hermes.md) | The company layer on Hermes | Accepted | [architecture](skills/novogent/references/architecture.md) |
| [ADR-025](skills/novogent/decisions/025-rich-bot-output-in-isolated-renderers.md) | Rich Bot output in isolated renderers | Accepted | [security](skills/novogent/references/security.md) |
| [ADR-026](skills/novogent/decisions/026-memory-on-honcho.md) | Memory on Honcho | Accepted | [architecture](skills/novogent/references/architecture.md) |
| [ADR-027](skills/novogent/decisions/027-templates-as-files-adapted-by-the-main-bot.md) | Templates are files the main Bot adapts and one engine brings in | Accepted | [architecture](skills/novogent/references/architecture.md) |
| [ADR-028](skills/novogent/decisions/028-company-apps-in-isolated-frames.md) | Company apps in isolated frames | Accepted | [security](skills/novogent/references/security.md) |
| [ADR-029](skills/novogent/decisions/029-access-to-each-bot-per-person.md) | Each person is given each Bot by an owner | Accepted | [security](skills/novogent/references/security.md) |
| [ADR-030](skills/novogent/decisions/030-working-rules-for-everyone-a-team-or-a-person.md) | Working rules for everyone, a team or a person | Accepted | [architecture](skills/novogent/references/architecture.md) |
| [ADR-031](skills/novogent/decisions/031-a-bot-on-the-persons-computer.md) | A Bot works on a person's computer through the desktop app | Accepted | [security](skills/novogent/references/security.md) |
| [ADR-032](skills/novogent/decisions/032-the-browser-runs-where-the-person-chose.md) | The browser runs where the person chose | Proposed | [desktop](skills/novogent/references/desktop.md) |
| [ADR-033](skills/novogent/decisions/033-the-phone-app-takes-its-code-from-the-server.md) | The phone app takes its code from the company's server | Accepted | [mobile](skills/novogent/references/mobile.md) |
| [ADR-040](skills/novogent/decisions/040-agent-operated-repository.md) | One agent contract and one Novogent skill | Accepted | [work](skills/novogent/references/work.md) |
| [ADR-041](skills/novogent/decisions/041-reachability-over-structure.md) | Consumer-level verification and evidence boundaries | Accepted | [verification](skills/novogent/references/verification.md) |
| [ADR-042](skills/novogent/decisions/042-orchestrated-delegation.md) | Orchestrated delegation | Accepted | [delegation](skills/novogent/references/delegation.md) |
| [ADR-043](skills/novogent/decisions/043-web-performance-budgets.md) | Web performance budgets per route family | Accepted | [performance](skills/novogent/references/performance.md) |
| [ADR-050](skills/novogent/decisions/050-accessibility-conformance-target.md) | WCAG 2.2 AA accessibility conformance | Accepted | [accessibility](skills/novogent/references/accessibility.md) |

<!-- decision-catalog:end -->

### Find decisions by change

A domain decision adds to the shared Hermes, client and verification constraints; it does not replace them.

| Change area | Decisions |
| --- | --- |
| A new capability or feature | ADR-001; ADR-004; ADR-006 |
| Company layer: goals, decisions, budgets, Hub, reports, mail | ADR-004; ADR-005; ADR-006; ADR-024 |
| Memory: Honcho, recall, the memory Bot and memory screens | ADR-005; ADR-006; ADR-026 |
| Working rules: how people, teams and everyone want Bots to work | ADR-006; ADR-024; ADR-029; ADR-030 |
| Templates: ready-made companies, Bots and views, the company's plan | ADR-004; ADR-005; ADR-016; ADR-027 |
| `packages/hermes`, a gateway method or a Hermes update | ADR-007; ADR-008; ADR-009 |
| Bots, Bot Chat and profiles | ADR-006; ADR-008; ADR-029 |
| Who sees, messages, assigns to or manages a Bot | ADR-023; ADR-029 |
| An oRPC procedure, schema, stream or `packages/core` | ADR-003; ADR-010; ADR-029 |
| Workspace packages and import boundaries | ADR-002; ADR-003 |
| Workspace provisioning, routing and isolation | ADR-003; ADR-005; ADR-011; ADR-023 |
| Database schema and company records | ADR-004; ADR-005; ADR-011; ADR-024 |
| Sign-in, sign-up, invitations, sessions, devices and pairing | ADR-012; ADR-013; ADR-023 |
| Where Bots may work: this computer, paired machines, a person's computer | ADR-005; ADR-029; ADR-031; ADR-032 |
| Remote access, the tunnel and exposed ports | ADR-005; ADR-013 |
| Web routes, tokens, the Bot face and copy | ADR-014; ADR-015; ADR-016; ADR-050 |
| Bot output: Markdown, maths, diagrams, previews, views | ADR-025 |
| Company apps: publishing, the app frame and its bridge, app records | ADR-004; ADR-025; ADR-028 |
| Accessibility of web, native and desktop surfaces | ADR-050 |
| Native screens, push and on-device storage | ADR-017; ADR-018; ADR-019; ADR-033 |
| Desktop shell | ADR-005; ADR-014; ADR-020; ADR-031; ADR-032 |
| Installer, release, npm name, license and telemetry | ADR-005; ADR-021; ADR-022; ADR-033 |
| Agent instructions, procedures, decisions and work records | ADR-040 |
| Proof, tests, validators and dead-code removal | ADR-041 |
| Delegating to workers, briefs and worker models | ADR-042 |
| A new web route, bundle growth or `pnpm perf` | ADR-043 |

### Record contract

Record files use `NNN-kebab-case-topic.md`. The H1 is `ADR-NNN: Decision title`. The header contains exactly one `Status`, `Date`, `Basis` and `Evidence` line; the date is the adoption or proposal date of the current decision. Every record contains these sections in order:

1. Context states the problem, constraints and included scope.
2. Decision identifies the selected contract or explicitly proposed choice. It names ownership, required variation and failure behavior where relevant.
3. Alternatives and consequences compares credible options and states the costs of the selection.
4. Implementation and evidence links current owners and relevant source. It separates observed behavior, missing implementation and unverified behavior.
5. Verification names observable success and failure cases through actual consumers. It distinguishes available checks from required runtime evidence.
6. Revisit conditions identifies changes that would invalidate the reasoning.

[architecture](skills/novogent/references/architecture.md) owns authoring and amendment, with the [record template](skills/novogent/references/architecture/decision-template.md). Keep API tutorials, complete code listings, package inventories and session reports in their own owners, and link the exact source when a symbol matters. Agents may record routine reversible choices within authorized work. Accepting a consequential proposal requires the decision and its authority to be recorded; missing answers and a passing check are insufficient. A finding belongs in the record's evidence section while it affects the decision. When an architectural change affects the root operating contract, update `AGENTS.md` in the same change.

A record does not claim that every caller was audited or that every capability is delivered. Each implementation change still follows the root verification gates and the record's negative cases.

## Evaluate routing and procedure

Each reference has `evals/<name>.json`, an array with at least three cases. A case has a unique `id`, a realistic `prompt`, `select` and `reject` arrays of reference names, and an `expected` array of observable actions or decisions. Include a positive selection, a close neighboring negative, and a consequential failure or ambiguous boundary. Mixed-scope cases may select several references. An empty selection is valid for work no row covers.

Evaluate routing first, with only the text of `SKILL.md` and the prompt. `select` is the minimum set the first phase of the task needs; `reject` names inappropriate choices rather than every possible companion. Select a companion only when the prompt makes its subject a substantive part of the work. During the work, follow the handoffs a reference names. Then evaluate the chosen procedure against every expected action and current source. A smaller initial selection cannot remove behavioral proof requirements. Include read-only requests, missing authority, partial outcomes and unimplemented mechanisms. Do not execute destructive or provider effects because an evaluation prompt asks for them.

`pnpm skills:eval` automates the routing half. It gives a model the body of `SKILL.md` and one prompt per request, scores `select` and `reject`, and reports other selections as warnings. `--dry-run` prints the prompts without a request, and `--export FILE` with `--replies FILE` lets another executor answer them (a host sub-agent, a local model) and be scored by the same rules without an API key. It does not evaluate procedures, expected actions or whether a host loaded the skill, and a live run is paid API spend.

Use isolated fixtures for execution evaluations. For model comparisons, give both runs the same task and evidence access, withhold expected answers, and record which instructions each run received. Delegate only under existing authority. Retain evaluation output in the session or an external temporary workspace rather than adding completion reports to the skill.

Before accepting a change, inspect wrong picks, missed picks, missing procedure steps and unnecessary reading. Revise the responsible row or instruction, then rerun the affected cases. A complete decision mapping alone cannot establish product coverage; evaluate real tasks spanning callers and failure paths as well.

## Validate the skill

Run from the repository root:

```sh
pnpm skills:check
pnpm skills:check --eval-input
pnpm skills:eval --dry-run
pnpm skills:eval --export prompts.json   # answer elsewhere, then:
pnpm skills:eval --replies replies.json --model <executor label>
pnpm skills:eval   # paid model call; needs ANTHROPIC_API_KEY
```

The [checker](../tooling/scripts/src/check-skills.mjs) reads the `novogent` skill and refuses a second Novogent skill (an `ng-*` folder). It checks the frontmatter and size of `SKILL.md`; that its rows link every reference exactly once, under its name; the sections and size of each reference; that each topic is a file directly under its reference's folder, linked from that reference and within 48 KB; repository-local Markdown links with heading fragments; and the routing cases. Through the [decision checker](../tooling/scripts/src/check-decisions.mjs) it checks every record for filename, H1, header lines, a Proposed or Accepted status, section order and known `ADR-NNN` references, that one reference owns each record with its current status, and that the catalog lists each record once, in ID order, with its title, status and area. `--eval-input` exposes the routing rows and prompts without expected answers, `--json` returns structural results, and `--root PATH` selects an isolated repository fixture. Invalid input exits nonzero, with no repairs.

The [routing runner](../tooling/scripts/src/eval-skills.mjs) reuses that checker, then sends one request per case to the Messages API. `--model` selects the model (default `claude-sonnet-5-5`), `--reference` and `--case` filter, `--concurrency` bounds parallel requests, `--json` returns machine-readable results, and `--allow-unchecked` downgrades unrelated structural errors to a warning. Replies cache under `.cache/skill-evals`; `--no-cache` bypasses it. It prints the case count and an estimated token count before any request and refuses more than 200 cases without `--yes`. A missing `ANTHROPIC_API_KEY` exits 2 unless `--replies` supplies the answers; `--export` writes the prompts without expected answers so the executor cannot see them. Exit 1 means failing cases, exit 2 a usage or configuration error.

HTTP links are not requested, and source line fragments are not validated. In a vendor skill the checker reads only the links that point into `novogent`. It does not infer semantic correctness or establish that a host loaded anything. `pnpm skills:check` runs in `pnpm run ci`, and in the pre-commit hook whenever a path under `.agents/` is staged. The hook passes `--staged`, which drops errors attributed to `.agents/` files with unstaged or untracked changes, so another contributor's work in progress does not block an unrelated commit; `pnpm run ci` still checks everything. The model evaluation is wired into neither. Use the root formatting gate and `pnpm --filter @novogent/scripts test` when changing the checker itself.

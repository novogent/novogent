# ADR-040: One agent contract and skill-owned decisions

> Status: Accepted
> Date: 2026-11-28
> Basis: Novogent is written entirely by AI agents, so operating instructions, skills, architectural decisions and work records each need one defined owner.
> Evidence: Source review

## Context

Novogent is written entirely by agents that enter the repository through different hosts and with incomplete session history. Duplicated root instructions, stale commands and skills that carry conflicting copies of a decision produce inconsistent changes. A decision kept apart from the procedure that applies it needs a second lookup that agents skip, and two maintained locations drift.

## Decision

Keep one real root `AGENTS.md` that every host reads directly; there are no host-specific alias files. It owns execution rules, authorization and the precedence between instruction sources. Skills own procedures and the architectural decisions those procedures apply. Work records own requested execution state.

- Each architecture decision record lives in the `decisions/` directory of exactly one `ng-*` skill, the skill whose procedure applies it, and that skill's Decisions section links it. Other skills and documents link the record where it also constrains their work instead of copying it.
- Every record is the current, applicable form of its decision. A changed decision is edited in place with its dependent skills, documents and source comments in the same change. No record is kept as superseded, deprecated or rejected; git history holds earlier versions and a proposal that is not adopted is deleted.
- An `ADR-NNN` number is a stable identifier with no order or precedence. Records do not override each other by number; a conflict between two records is a defect. Precedence between a decision and other instructions follows the root contract ("Precedence of instructions").
- The [decision catalog](../../../README.md#decision-catalog) lists every record with its title, status and owning skill.
- Load full skills when their descriptions match the work. Descriptions are selectors, not complete procedures.
- Resolve precedence and missing references through the root contract ("Conflicts and missing references"). Verify commands and resources against their owning manifests and source.
- Create stored work records only under the current work-record authorization policy ("Records own stored scope"). Use session planning otherwise.
- Treat configured hooks and document checks as bounded mechanisms. Neither guarantees that a host loaded a file or that a model followed it.
- Keep the root tech stack, CLI commands and operating rules consistent with code, configuration and accepted decisions. A change affecting that contract updates `AGENTS.md` in the same change ("Update this file with the change").
- Write maintained documentation in the current format, stating the present contract, rationale and implementation status directly.

## Alternatives and consequences

| Option                                          | Benefit                                                                                  | Cost or reason not selected                                                          |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| One root with skills owning procedures and ADRs | One place to load, edit and validate each decision; the procedure and rule stay aligned. | A decision that constrains several skills is linked across skill directories.        |
| A separate decision directory beside the skills | One folder to browse.                                                                    | A second lookup from every procedure and a second location to keep consistent.       |
| A complete manual copied into every host file   | Easy standalone loading.                                                                 | Copies drift and increase context duplication.                                       |
| Superseded records kept beside their successors | The history of a decision is visible without git.                                        | Agents read stale clauses as current; git history already holds every prior version. |

The host exposes only `SKILL.md` descriptions for selection, so decision records under a skill add no context until an agent follows a link.

## Implementation and evidence

[The root contract](../../../../AGENTS.md), [documentation catalog](../../../../docs/README.md), [skill directory contract](../../../README.md) and [work contract](../../../../docs/work/README.md) are the current owners. The pre-commit hook and `pnpm run ci` (implemented in `tooling/scripts/src/ci.mjs`) declare the checks.

`pnpm skills:check` runs the skill checker and the decision checker (`tooling/scripts/src/check-skills.mjs`, `tooling/scripts/src/check-decisions.mjs`). Together they refuse a record outside an `ng-*` skill, a status other than Proposed or Accepted, a catalog row that disagrees with its record or owner, a record not linked from its owning skill's Decisions section, a Decisions link to another skill's record and an `ADR-NNN` label whose link targets another record. The knowledge index reads the same catalog for `pnpm ctx adr`. Every host reads `AGENTS.md` directly, and the write guard and `pnpm agents:check` refuse a `CLAUDE.md`, `CLAUDE.local.md` or `GEMINI.md` anywhere in the tree because one would silently replace the contract for that host.

The source review covered the root contract, the skill directory contract and this skill's files in the target. The checkers and hooks were being built when this record was written; their refusals are claimed from their documented contract, not from a run.

## Verification

Check for alias files, current paths and command registrations. Run `pnpm skills:check` and confirm that moving a record into another skill's directory, adding a status outside Proposed and Accepted, or removing its catalog row fails. Review read-only requests, conflicting local instructions, missing skills, dirty overlapping files, denied commands and interrupted writes against the documented response. Report source checks separately from actual host activation or model behavior evaluations.

## Revisit conditions

Revisit when a host's discovery mechanism exposes more than skill descriptions, or when the skill-authoring contract changes. Keep reserved-action authority in the root rather than duplicating it here.

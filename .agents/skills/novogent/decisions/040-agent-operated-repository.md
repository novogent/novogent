# ADR-040: One agent contract and one Novogent skill

> Status: Accepted
> Date: 2026-11-28
> Basis: Novogent is written entirely by AI agents, so operating instructions, procedures, architectural decisions and work records each need one defined owner.
> Evidence: Source review

## Context

Novogent is written entirely by agents that enter the repository through different hosts and with incomplete session history. Duplicated root instructions, stale commands and procedures that carry conflicting copies of a decision produce inconsistent changes. A host shows an agent only a skill's name and description, and may shorten or drop descriptions when many are installed, so a procedure that depends on its own description being matched is missed without anyone noticing.

## Decision

Keep one real root `AGENTS.md` that every host reads directly; there are no host-specific alias files. It owns execution rules, authorization and the precedence between instruction sources. One skill, `novogent`, owns every Novogent procedure and architectural decision. Work records own requested execution state.

- The root contract tells every agent to load the skill before its first work of a session ("Load the Novogent skill first"). Loading does not depend on a description match.
- `SKILL.md` routes and holds no procedure. Its tables map a kind of work to one reference, in four groups: areas of the system, interface craft, procedures for a kind of work, and procedures that run only on request.
- `references/<name>.md` is one procedure with its scope, steps, failure handling and completion. Detail that only some work needs is a topic under `references/<name>/`, linked from the procedure with the condition for reading it.
- All records live in `decisions/`. Each is owned by exactly one reference, the one whose procedure applies it, and that reference's Decisions section links it. Other references and documents link the record where it also constrains their work instead of copying it.
- Every record is the current, applicable form of its decision. A changed decision is edited in place with its dependent references, documents and source comments in the same change. No record is kept as superseded, deprecated or rejected; git history holds earlier versions and a proposal that is not adopted is deleted.
- An `ADR-NNN` number is a stable identifier with no order or precedence. Records do not override each other by number; a conflict between two records is a defect. Precedence between a decision and other instructions follows the root contract ("Precedence of instructions").
- The [decision catalog](../../../README.md#decision-catalog) lists every record with its title, status and area.
- Vendor skills may sit beside `novogent`. They cover a framework or a tool, never Novogent itself, and Novogent's references and decisions outrank them ("Vendor skills are proposals").
- Resolve precedence and missing references through the root contract ("Conflicts and missing references"). Verify commands and resources against their owning manifests and source.
- Create stored work records only under the current work-record authorization policy ("Records own stored scope"). Use session planning otherwise.
- Treat configured hooks and document checks as bounded mechanisms. Neither guarantees that a host loaded a file or that a model followed it.
- Keep the root tech stack, CLI commands and operating rules consistent with code, configuration and accepted decisions. A change affecting that contract updates `AGENTS.md` in the same change ("Update this file with the change").
- Write maintained documentation in the current format, stating the present contract, rationale and implementation status directly.

## Alternatives and consequences

| Option                                                | Benefit                                                                                                                                                       | Cost or reason not selected                                                                                                                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One skill whose router links references and decisions | One description to keep in context and one rule that loads it. Choosing a procedure happens on the full routing text, which the repository owns and can test. | An agent reads the router before its procedure, about 1,700 tokens once per session.                                                                                         |
| One skill per procedure                               | The host can select a procedure directly from its description.                                                                                                | Thirty descriptions compete for the host's description budget with every other installed skill, and a shortened or missed description hides the procedure and its decisions. |
| A separate decision directory beside the skill        | One folder to browse.                                                                                                                                         | A second lookup from every procedure and a second location to keep consistent.                                                                                               |
| A complete manual copied into every host file         | Easy standalone loading.                                                                                                                                      | Copies drift and increase context duplication.                                                                                                                               |
| Superseded records kept beside their successors       | The history of a decision is visible without git.                                                                                                             | Agents read stale clauses as current; git history already holds every prior version.                                                                                         |

References, topics and records add no context until an agent follows a link, so the size of the skill costs nothing until it is read.

## Implementation and evidence

[The root contract](../../../../AGENTS.md), [documentation catalog](../../../../docs/README.md), [authoring contract](../../../README.md) and [work contract](../../../../docs/work/README.md) are the current owners. The pre-commit hook and `pnpm run ci` (implemented in `tooling/scripts/src/ci.mjs`) declare the checks.

`pnpm skills:check` runs the skill checker and the decision checker (`tooling/scripts/src/check-skills.mjs`, `tooling/scripts/src/check-decisions.mjs`). Together they refuse a second Novogent skill, a reference that no routing row links or that two rows link, a topic its reference does not link, a reference or topic over its size limit, a record outside `decisions/`, a status other than Proposed or Accepted, a catalog row that disagrees with its record or area, a record that no reference or more than one reference owns, and an `ADR-NNN` label whose link targets another record. `pnpm skills:eval` replays task prompts against the text of `SKILL.md` and scores the references a model picks. The knowledge index reads the same catalog for `pnpm ctx adr`. Every host reads `AGENTS.md` directly, and the write guard and `pnpm agents:check` refuse a `CLAUDE.md`, `CLAUDE.local.md` or `GEMINI.md` anywhere in the tree because one would silently replace the contract for that host.

The session-start hook prints [unslop](../references/writing/unslop.md), so that rule does not depend on an agent reading a file first; other hosts follow the root contract.

## Verification

Check for alias files, current paths and command registrations. Run `pnpm skills:check` and confirm that adding a second `ng-*` skill, an unrouted reference or an unlinked topic, moving a record out of `decisions/`, adding a status outside Proposed and Accepted, or removing a catalog row fails. Review read-only requests, conflicting local instructions, missing references, dirty overlapping files, denied commands and interrupted writes against the documented response. Report source checks separately from actual host activation or model behavior evaluations.

## Revisit conditions

Revisit when a host loads references by path or content on its own, when the router no longer fits its size limit, or when the authoring contract changes. Keep reserved-action authority in the root rather than duplicating it here.

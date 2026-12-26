# Documentation standard

This document owns the maintenance contract for ordinary Novogent documentation. The [root contract](../../AGENTS.md) owns execution authority. The formats of skill references, ADRs and work records belong to their own contracts.

## Place information by its purpose

| Information                                              | Maintained owner                                            | Boundary                                                                                                                                     |
| -------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Product purpose, actor workflows and capability meaning  | `docs/product/`                                             | Describe user outcomes and material support limits. Do not redefine implementation procedures.                                               |
| Current component relationships and execution paths      | `.agents/skills/novogent/references/<area>/architecture.md` | Explain how current owners connect. Link decision rationale rather than copying it.                                                          |
| Architectural decision and unresolved choice             | `.agents/skills/novogent/decisions/`                        | Follow the [ADR contract](../../.agents/README.md#architecture-decisions).                                                                   |
| Terms used across domains                                | [Glossary](../glossary.md)                                  | Keep one meaning per term and distinguish context-dependent identifiers.                                                                     |
| Technical names, commands, configuration and inventories | `docs/reference/`                                           | Link authoritative manifests, schemas and generators. Avoid a parallel API schema; the oRPC routers and zod schemas are the API description. |
| Detailed coding rules and repeatable work procedures     | `.agents/skills/novogent/references/`                       | Follow the [authoring contract](../../.agents/README.md).                                                                                    |
| Current execution state, acceptance and handoff          | `docs/work/`                                                | Follow the [work contract](../work/README.md). Create records only when requested.                                                           |
| Non-derivable knowledge: decisions, traps, environment   | `docs/memory/`                                              | Follow the [memory contract](../memory/README.md). Derivable facts belong to `pnpm ctx`.                                                     |
| Repository-wide agent operation and authorization        | [AGENTS.md](../../AGENTS.md)                                | Keep affected critical reminders aligned; never add an instruction alias file.                                                               |

## Write a bounded document

1. Give the file a stable, descriptive kebab-case `.md` name and one H1. Use `README.md` for a directory's index.
2. State what the document explains or catalogs. Use one principal mode: product explanations, technical references, or a maintenance procedure.
3. Link the semantic owner beside a factual claim. For symbols, use the defining file or declared export. For a live request path, link its composition and handler.
4. Use current terminology from the glossary. Write English, except documents the maintainer writes in another language, which keep their language, and the translations of the root README in `docs/readme/`. A change to `README.md` updates every translation in the same change, and `tooling/scripts/tests/readme.test.mjs` refuses one whose parts differ. Describe the present system without migration stories or a second history of completed tasks.
5. Link related explanations and procedures at the point where the reader needs them. Keep the main catalog and directory index sufficient to reach every maintained document.

Ordinary pages use headings and prose without mandatory YAML metadata. ADR records, skills and work records retain their own required metadata. A date-only update does not establish renewed source review.

## Distinguish policy, implementation and evidence

- Identify accepted decisions and proposed choices explicitly. Do not turn a proposal into a product guarantee.
- State source-backed behavior as code or configuration behavior. Distinguish declarations, registered callers, enabled runtime settings and observed effects.
- Name a material missing implementation where it changes the reader's decision. Link its owner and consequence rather than hiding it behind a broad completion label.
- Attribute test evidence to the boundary exercised. A mocked writer does not prove persistence; a local endpoint does not prove deployed operation.
- Keep task completion and historical verification results in authorized work records or the session. Stable documentation describes the current contract and its verification method.

## Keep links and commands usable

Use repository-relative Markdown links. Link maintained sources rather than machine-specific paths, backups or temporary evidence. For generated artifacts, link both the current output and its generator when their distinction matters.

Verify a command against the current manifest and its target. Use the actual owning package name. Label service lifecycle, data mutation, generation and publishing effects before a copyable command. Defaults are configuration facts, not observed listening addresses.

Use the root command table for common commands and link deeper operational details from references. Avoid duplicating a complete option or route schema in prose when the owned zod schema or the generated API reference (`/api-reference` on a development server) already supplies it. Keep secret values and personal data out of examples.

## Update with the affected change

| Change                                                   | Documentation to inspect                                                               |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Actor, capability or business meaning                    | Product workflow, glossary and affected decision                                       |
| Owner, export, router, worker or generated connection    | Architecture explanation and technical reference                                       |
| Manifest, script, dependency, environment reader or port | Workspace, commands/configuration reference and affected root statements               |
| Hermes version, gateway method or Bot Mode behavior      | The hermes reference with its architecture topic, its decisions and the contract check |
| Data shape, identity grain, lifecycle or derived value   | Domain explanation, glossary, source references and applicable ADR                     |
| Policy, compatibility or recovery guarantee              | Owning ADR and its dependent explanations                                              |
| Rule or procedure                                        | Owning reference and its routing cases, under the authoring contract                   |
| Document path or heading                                 | Directory index, inbound links and any instruction routing                             |

The author of the implementation change updates the affected documentation in the same change. Where a source contradicts a decision, name the discrepancy rather than silently making the defect the standard.

## Review and verification

Before completion, check both directions: each promised topic has an explanation and each new document serves a requested topic. Verify relative paths and heading links, commands, package names and counts, and that no instruction alias file was added. Check for duplicated authorities, unsupported implementation claims and missing failure information.

Run `pnpm exec oxfmt --check` on the explicit changed files. Run `pnpm skills:check` when the Novogent skill or an ADR changes and `pnpm work:check` when a work record changes. These structural checks do not validate architectural truth or runtime behavior. For a failed link or unsupported claim, correct the responsible document and recheck the affected scope. Do not weaken a verifier or invent a target to make it pass.

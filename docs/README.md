# Documentation

This catalog is the shared entry point for people and agents. [AGENTS.md](../AGENTS.md) owns the repository-wide agent operating contract, tech stack and important CLI commands.

## Find the right document

| Location                                                                       | Responsibility                                                               |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| [Product](product/README.md)                                                   | Purpose, actors and capability boundaries.                                   |
| [System map](../.agents/skills/novogent/references/architecture/system-map.md) | System structure, with a link to each area's own architecture reference.     |
| [Architecture decisions](../.agents/README.md#architecture-decisions)          | Decision catalog, with the area that owns each record.                       |
| [Standards](standards/README.md)                                               | Documentation maintenance and links to engineering rule owners.              |
| [readme/](readme/)                                                             | Translations of the repository [README](../README.md).                       |
| [Reference](reference/README.md)                                               | Workspace, commands, configuration, the development Hermes and verification. |
| [work/](work/README.md)                                                        | Plan/task contracts, lifecycle, commands and recovery.                       |
| [glossary.md](glossary.md)                                                     | Shared terminology.                                                          |
| [memory/](memory/README.md)                                                    | Shared non-derivable knowledge: decisions, traps, environment.               |
| [Agent procedures](../.agents/README.md)                                       | How the Novogent skill is laid out, written and evaluated.                   |

## Reading paths

- For product context, start with [product catalog](product/README.md).
- For a code change, use the [system map](../.agents/skills/novogent/references/architecture/system-map.md) and [workspace reference](reference/workspace.md) to find the owner, then `pnpm ctx unit|symbol|consumers <name>` for the current exports, importers and exemplars of that owner. The applicable reference of the [Novogent skill](../.agents/skills/novogent/SKILL.md) supplies the procedure. Read an ADR when its decision constrains the change, and `pnpm ctx recall <path>` for traps recorded against it.
- For Hermes questions, use [hermes](../.agents/skills/novogent/references/hermes.md) and the [development Hermes reference](reference/development-hermes.md); the installed Hermes's own docs under `~/.hermes/hermes-agent/apps/docs/content/en/` are the source for its behavior.
- For runtime or configuration questions, use [commands and environment](reference/commands-and-environment.md) and [configuration owners](reference/configuration.md).
- For documented terms, use the [glossary](glossary.md). For stored work, use the [plan/task contract](work/README.md). For authoring, use the [documentation standard](standards/documentation.md).

No reading path requires loading the whole catalog. Product pages explain meaning for the company owner; references locate exact contracts. The Novogent skill owns execution steps, decisions and the architecture references that explain implementation connections.

## Coverage and authority

This collection describes the workspace's product model, runtime composition and technical owners. Sources are linked beside implementation claims. The [decision catalog](../.agents/README.md#decision-catalog) distinguishes accepted decisions, unresolved proposals and implementation evidence. The [Novogent skill](../.agents/skills/novogent/SKILL.md) holds the procedures, and [its authoring contract](../.agents/README.md) the way they are written and evaluated.

Source-backed means the cited code or configuration establishes the statement. It does not mean a device, a real Hermes installation or a deployed workflow was exercised. A planned app, package or plugin named in the documentation is not proof that it exists; the [workspace reference](reference/workspace.md) lists what does.

The root `AGENTS.md` is the operating contract every coding harness reads; there are no host-specific alias files. The [authoring contract](../.agents/README.md) owns how procedures are added and routed. New scoped instructions require an explicit request and current source evidence.

Novogent is licensed under the [PolyForm Noncommercial License 1.0.0](../LICENSE.md). Work whose stated purpose is commercial use by someone other than Novogent follows AGENTS.md "Commercial use needs a commercial license"; development, contributions and noncommercial use need no check.

The [documentation standard](standards/documentation.md) defines placement, maintenance triggers and review. A change that affects the root operating contract also updates `AGENTS.md` in the same change.

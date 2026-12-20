# Standards and their owners

Standards have one maintained owner. This directory owns documentation placement and maintenance. Detailed engineering rules, execution procedures, architecture decisions and each area's architecture reference live in the [Novogent skill](../../.agents/skills/novogent/SKILL.md).

## Documentation

[Documentation standard](documentation.md) defines document types, evidence language, source links, maintenance triggers and review. The [authoring contract](../../.agents/README.md) of the Novogent skill, [decision contract](../../.agents/README.md#architecture-decisions) and [work-record contract](../work/README.md) own their specialized formats.

## Engineering rules

The [root agent contract](../../AGENTS.md) contains repository-wide constraints and verification gates. The [Novogent skill](../../.agents/skills/novogent/SKILL.md) holds the detailed procedures and source references for implementing those constraints. Its tables route the work; this page does not define a second routing table.

The [system map](../../.agents/skills/novogent/references/architecture/system-map.md) explains the current system. The [decision catalog](../../.agents/README.md#decision-catalog) lists binding choices and unresolved proposals. Product descriptions and technical references do not create permission to bypass either contract.

When an engineering rule changes, its reference or ADR changes at the same owner. This directory does not repeat Hermes, API, data, translation or design rules as independently maintained copies.

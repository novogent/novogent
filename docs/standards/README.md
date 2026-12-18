# Standards and their owners

Standards have one maintained owner. This directory owns documentation placement and maintenance. Detailed engineering rules and execution procedures remain in the domain skills, while architecture decisions and domain architecture references live beside them in the owning skill.

## Documentation

[Documentation standard](documentation.md) defines document types, evidence language, source links, maintenance triggers and review. The [skill-directory contract](../../.agents/README.md), [decision contract](../../.agents/README.md#architecture-decisions) and [work-record contract](../work/README.md) own their specialized formats.

## Engineering rules

The [root agent contract](../../AGENTS.md) contains repository-wide constraints and verification gates. [Novogent skills](../../.agents/README.md) contain the detailed procedures and source references for implementing those constraints. Their descriptions govern selection; this page does not define a second routing table.

The [system map](../../.agents/skills/ng-architecture/references/system-map.md) explains the current system. The [decision catalog](../../.agents/README.md#decision-catalog) lists binding choices and unresolved proposals. Product descriptions and technical references do not create permission to bypass either contract.

When an engineering rule changes, its skill or ADR changes at the same owner. This directory does not repeat Hermes, API, data, translation or design rules as independently maintained copies.

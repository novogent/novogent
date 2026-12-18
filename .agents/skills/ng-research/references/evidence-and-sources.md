# Evidence and sources

## Source order

Take a claim from the highest source that can establish it. A lower source may lead to a higher one; it does not replace it.

| Order | Source                                                                                                         | Establishes                                                                                    |
| ----- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 1     | The repository: accepted ADRs, the product catalog, recorded fixtures, `pnpm ctx recall` entries               | What Novogent decided and what it has observed.                                                |
| 2     | The installed package or Hermes in the workspace: type definitions, source, changelog and docs shipped with it | What the version we run exposes.                                                               |
| 3     | Official documentation and changelog for the pinned version, through Context7 when indexed                     | Documented behavior of that version.                                                           |
| 4     | Specification, standard, regulation or provider API reference text                                             | The requirement or protocol itself.                                                            |
| 5     | Official provider announcements, status pages, deprecation notices                                             | Upcoming or recent changes and their dates.                                                    |
| 6     | Reputable secondary sources: maintainer posts, issue trackers with maintainer replies                          | Behavior the documentation omits; stays inferred until a higher source or a check confirms it. |
| 7     | Forums, blog posts, generated answers                                                                          | Leads only. Never established.                                                                 |

## Evidence tiers

| Tier        | Meaning                                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Established | A source at order 1 to 4 states it for the pinned version, or a side-effect-free check in the workspace reproduced it.        |
| Inferred    | It follows from established facts by stated reasoning, or rests on order 5 or 6, or on documentation for a different version. |
| Speculative | A plausible explanation with no supporting source or check. It is listed only with the check that would confirm or refute it. |

A claim about what Novogent should do is never a finding. It goes in the implications section with the findings it rests on.

## Report template

```markdown
# Research: <question>

Decision informed: <the choice this answers>
Stop condition: <evidence that was enough, or the depth limit reached>

## Findings

| # | Claim | Tier | Source (URL or path) | Version | Retrieved |

## Conflicts

| Claims | Sources | Check that would decide |

## Implications

| Owner (skill, package or ADR) | Finding numbers | Next action |

## Open questions

What remains unknown, why, and the next source or authorization it needs.

## Recorded memory

Entries written with `pnpm ctx remember`, or "none".
```

## Market and product research

Market facts (a hosting provider's price, a platform's store policy, a category's usual pricing) carry a date and a region, because they change without a version number. State both on every such claim. A single observed page or screenshot is an example, not a market fact; a count or range needs its sample and method. Do not scrape or automate against a site for research.

A report written into the repository describes any idea in Novogent's own words and names no outside product, and copies no code (AGENTS.md "Everything in Novogent's own name"). A market finding that changes what a capability means or who it serves updates the matching page under [docs/product](../../../../docs/product/README.md) in the same change, with its date and region, and a fact later sessions need but no document owns goes to `pnpm ctx remember`. Evidence about what people need (interviews, support messages, usage figures) comes only from the maintainer or a connected source; an agent does not invent personas or user quotes, and states the absence of user evidence as an open question.

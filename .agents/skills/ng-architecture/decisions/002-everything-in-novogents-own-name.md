# ADR-002: Everything in Novogent's own name

> Status: Accepted
> Date: 2026-11-28
> Basis: Everything ships in Novogent's own name, as `novogent` everywhere, with license notices for copied code; code may be copied when its license allows it; with the repository public, review of every diff keeps outside names out instead of a name check.
> Evidence: Source review

## Context

Novogent takes ideas from other products and is written entirely by AI agents, which tend to reproduce names and code they have seen. A product name in the repository ties Novogent to that product. Copying working code saves time, but a license that allows copying still requires its notice to travel with the copy, and a copyleft license would bind Novogent's own license. Dependencies are different: they are used as packages and their licenses ship with the release.

## Decision

Code, comments, documentation, commit messages and file names are written in Novogent's own words and never name the products Novogent takes ideas from.

- Code may be copied from another project under a permissive license (MIT, BSD, ISC, Apache-2.0 and the like); copyleft (GPL, AGPL, LGPL, MPL) and unlicensed code is not copied, because Novogent ships under PolyForm-Noncommercial-1.0.0 and sells commercial licenses ([ADR-021](../../ng-operations/decisions/021-noncommercial-license.md)).
- [THIRD_PARTY_NOTICES.md](../../../../THIRD_PARTY_NOTICES.md) keeps each copy's license notice, source, version and Novogent paths. It is the only file that names an outside project. Each copied file starts with a one-line comment pointing to its entry by heading, without the project's name; a vendor skill folder kept exactly as its source publishes it is listed by folder instead and carries no pointer, so an update from the source replaces it whole.
- Dependencies (Hermes, npm, Expo and Python packages, services Novogent calls) are named only where they are used: manifests, imports, configuration and the license listing.
- The product, licensor, npm package and scope are all `novogent` ([ADR-022](../../ng-operations/decisions/022-distribution-through-the-installer.md)). "Hermes" and "Nous" never appear in the product name or logo; "works with Hermes" is allowed. Write `hermes-agent` and `hermes-engine` where Hermes Agent and React Native's JavaScript engine could be confused.
- No tool checks for names: agents write in Novogent's words, and the review of every diff before its commit catches a name (AGENTS.md "Close both directions").

## Alternatives and consequences

| Option                 | Benefit                                                               | Cost or reason not selected                                                                          |
| ---------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Review only (selected) | No tooling, and no key on each machine or in the release workflow.    | A name an agent repeats is caught only when a review reads it.                                       |
| Keyed name check       | Enforced on every commit without naming, even in a public repository. | Each machine that commits and the release workflow need the key; a machine without it cannot commit. |
| Plain SHA-256 hashes   | No key to keep.                                                       | Hashing likely names finds them, so the public source would name the products.                       |
| A plain-text deny list | Readable.                                                             | The list itself names the products.                                                                  |
| No copying at all      | No notices to keep.                                                   | Rewriting working, permissively licensed code costs time for no gain; the maintainer lifted it.      |

The cost is that every borrowed idea must be described in Novogent's terms, a name is caught only by review, and the notices file must be kept with every copy.

## Implementation and evidence

The first copied code is the security audit procedure and validators in `ng-security-audit`. The vendor skills in `.agents/skills/` have their entries too; a skill whose source states no license is not kept. The license listing in release packages is planned ([ng-operations](../../ng-operations/SKILL.md)).

## Verification

Review each diff for outside product names before its commit; every copied file has its entry in `THIRD_PARTY_NOTICES.md` and the one-line comment pointing to it.

## Revisit conditions

Revisit when Novogent's own license changes (a copyleft source could then become possible), when the notices file grows large enough that a generated license listing should replace it, or when review misses names often enough that a check is worth its upkeep.

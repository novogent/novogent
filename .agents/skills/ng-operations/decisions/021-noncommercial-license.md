# ADR-021: PolyForm Noncommercial license with commercial licenses

> Status: Accepted
> Date: 2026-12-17
> Basis: Novogent is licensed under PolyForm-Noncommercial-1.0.0, and commercial use is sold as a separate license.
> Evidence: Source review

## Context

Companies install Novogent on their own machines to run themselves with Bots, so a business is its main user. Novogent earns from those businesses: every commercial use needs a paid license, a company using Novogent internally included, and nobody may sell, host or republish Novogent commercially without one. Personal, research and nonprofit use stays free, so people can try, study and change the code.

## Decision

- Novogent is licensed under the PolyForm Noncommercial License 1.0.0 (`PolyForm-Noncommercial-1.0.0`), with the license text unchanged. The licensor is Novogent, named in the `Required Notice:` line at the top of `LICENSE.md`.
- Free use covers every noncommercial purpose as the license defines it: personal study, research, experiment, hobby and private use with no anticipated commercial application, and use by charities, educational institutions, public research, public safety and health and environmental organizations, and government institutions. These users may change Novogent and share copies under the same terms, passing on the license and the notice.
- Every other use needs a commercial license from Novogent. That includes a business running itself with Novogent, a consultant or agency installing or running it for a client, selling, hosting, bundling or republishing it, and paid services built on it.
- The commercial license is a separate agreement between Novogent and the buyer; its terms are not kept in this repository.
- An agent working in any copy of this repository follows AGENTS.md "Commercial use needs a commercial license": before work whose stated purpose is commercial use by someone other than Novogent, it reads `LICENSE.md` and asks once for a commercial license. Development of Novogent, contributions and noncommercial use are never questioned.
- `hermes-plugin/` (Python), the published `novogent` package and the desktop app carry the same license.
- Copied code keeps its own permissive license and its notice in [THIRD_PARTY_NOTICES.md](../../../../THIRD_PARTY_NOTICES.md) ([ADR-002](../../ng-architecture/decisions/002-everything-in-novogents-own-name.md)). Copyleft code is never copied, because its terms would bind Novogent's own code and conflict with both the noncommercial terms and the commercial licenses.
- Selling commercial licenses needs Novogent to hold the rights to all of its own code. Agents write that code for the licensor. Code from anyone else is merged only under a contributor agreement that lets Novogent license it commercially; until one exists, Novogent merges no outside code.
- The license has no change date and does not convert to an open-source license.

## Alternatives and consequences

| Option                                  | Benefit                                                                                                               | Cost or reason not selected                                                                           |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| PolyForm Noncommercial 1.0.0 (selected) | Every commercial use, internal business use included, needs a paid license; standard text that license scanners name. | Not open source; charities, schools, research bodies and government institutions use it free.         |
| FSL-1.1-ALv2                            | Free self-hosting; competing resale excluded.                                                                         | Businesses use it free internally, so there is nothing to sell them; each release becomes Apache 2.0. |
| PolyForm Small Business 1.0.0           | Free below 100 people and a revenue threshold, paid above.                                                            | Most companies that run themselves with Novogent are small, so most would not pay.                    |
| PolyForm Strict 1.0.0                   | Also forbids changing and sharing the code.                                                                           | Noncommercial users could not change or share it; commercial use is already excluded without it.      |
| Business Source License 1.1             | Production use needs a license unless a grant allows it.                                                              | Each version must become open source within four years.                                               |
| Elastic License 2.0                     | Excludes hosted resale.                                                                                               | Commercial internal use stays free.                                                                   |
| A license written for Novogent          | Any terms the licensor wants.                                                                                         | Untested legal text that readers and license scanners do not recognize.                               |

Versions published under FSL-1.1-ALv2 before this decision keep that license for anyone holding a copy, including its Apache 2.0 grant two years after their publication; a new license applies only to versions published under it.

## Implementation and evidence

[LICENSE.md](../../../../LICENSE.md) starts with `Required Notice: Copyright 2026 Novogent (https://github.com/novogent/novogent)` and one sentence that sends commercial use to a commercial license, followed by the PolyForm Noncommercial 1.0.0 text exactly as the PolyForm Project publishes it. [.oxfmtrc.json](../../../../.oxfmtrc.json) leaves `LICENSE.md` unformatted so the text stays exact. The root [package.json](../../../../package.json), `apps/cli/package.json` and `apps/desktop/package.json` declare `"license": "PolyForm-Noncommercial-1.0.0"`; `apps/cli/scripts/bundle.mjs` copies the root manifest's license into the published `novogent` package, which ships `LICENSE.md`. `hermes-plugin/plugin.yaml`, `hermes-plugin/memory/plugin.yaml` and the plugin's skills declare `license: PolyForm-Noncommercial-1.0.0`. The [README](../../../../README.md) summarizes the terms, and the About page in Settings names the license (`settings.about.licenseLine`). Workspace packages other than `apps/cli` and `apps/desktop` carry no `license` field.

Missing: the commercial license agreement, its prices and a sales contact; a contributor agreement; and dependency license texts in release packages.

## Verification

`LICENSE.md` after its first four lines is byte-identical to `PolyForm-Noncommercial-1.0.0.md` at tag `1.0.0` of the PolyForm Project's license repository. `LICENSE.md`, every manifest's `license` field, the plugin manifests and skills, the README and the About line name the same license, and `hermes-plugin/tests/test_routes.py` fails when the plugin manifest names another. A new dependency's license allows this use (AGENTS.md "Buy before build, in this order" requires permissive licenses).

## Revisit conditions

Revisit if Novogent offers a hosted edition, accepts outside contributions, wants a free use beyond the license's noncommercial scope (for example small businesses) or wants charities, schools or government institutions to pay, or if a required dependency's license conflicts with commercial licensing.

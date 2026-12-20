# ADR-027: Templates are files the main Bot adapts and one engine brings in

> Status: Accepted
> Date: 2026-12-20
> Basis: A new company needs a working setup on its first day, and no two companies of one kind work the same way. [ADR-004](004-minimum-verification-with-audit-and-undo.md) allows one agreement before the work, [ADR-006](006-hermes-first-for-capabilities.md) gives each Bot to Hermes, and [ADR-024](024-company-layer-on-hermes.md) gives goals, rules and the organization to Novogent.
> Evidence: Source review; fixture execution (`packages/api` tests); local runtime against a development Hermes (the agency and the online store brought in whole)

## Context

A ready-made company is more than Bots: it has goals with numbers somebody reads, rules, routines that run a command before they wake a Bot, records, know-how and views. Installing it untouched gives an owner targets, return periods and prices nobody chose. Letting a Bot write a company from nothing gives a different, untested setup each time. The same question stands for one Bot on the new Bot screen and for the development company the apps are tried against.

## Decision

- **Files in the repository.** A template is a folder under [templates/](../../../../templates/README.md): a JSON manifest for structure, Markdown for what a Bot reads, and its own texts in Turkish and English. There are three kinds: a role (one Bot), a company and a view. A company names its roles with their versions, so a fact about a role is written once.
- **A template is a draft, not a package.** The main Bot listens to the owner, picks the nearest template (`templates.catalog`, `templates.company`) and takes it into the working folder with `plans.start` as `company/plan`, every text written out in the owner's language. It edits files there; what it does not touch stays as tested. The draft has the same format as a template, so one reader, one check and one engine serve both. Without a fitting template the draft starts empty and the role guides beside it are the reference.
- **Marks say what to adapt.** Each part is `keep`, `adapt` or `optional`, with why it is there and which question changes it. The server computes what differs from the template and what was left as the template's example; the Bot only adds the reason. An `adapt` part left unchanged without a reason is an error, whatever mark the draft gives it, because a number nobody chose would reach customers as a promise.
- **A check before the agreement.** `plans.check` refuses a plan whose parts do not fit: a goal nobody reads, two keepers of one thing, a name that does not exist, a view whose sample misses its schema, a records setting the command cannot run. It also counts the routine runs of a week and how many always wake a Bot.
- **One agreement.** The owner reads the plan on `/company/plan` or in the chat and agrees once; `plans.apply` needs an owner's request (`superadminProcedure`). No part asks again.
- **One engine.** `applyPlan` brings a plan in through the owners the apps use, so each change is in the change log with its undo. It adds only what is missing and never writes over what is there. `template_install` keeps which template and version came in and which parts are in place, so a run a restart cut short goes on, a part that failed is tried again, and a part a person removed stays removed. One Bot from a role (`templates.addBot`), a company's plan and the development company use this engine.
- **A small team first.** A template marks at most three Bots as the starting team. Every other Bot carries the fact that says it is time; the main Bot's monthly review compares it with the company's records and proposes the Bot with that evidence.
- **Records are settings, not code.** Every company runs the same tested command; what it keeps, its reports and its goal numbers are in `company/records.json`.
- **Ready for another source, which does not exist yet.** Ids are permanent, versions never change once shipped, a manifest names its format and the oldest Novogent that reads it, and `TemplateCatalog` is the one place that reads templates. A service that serves templates would be a second source behind that class. Version updates for an installed template, a marketplace and sharing a company are not part of this decision.

## Alternatives and consequences

| Option                                           | Benefit                                              | Cost or reason not selected                                                                                                   |
| ------------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Files the main Bot adapts, one engine (selected) | A tested start and a setup that says why it differs. | The main Bot needs a guide, marks and examples to adapt it well, and an owner answers a few questions first.                  |
| A package installed as it is                     | One press and no model.                              | Example targets and rules arrive as the company's own, and the owner repairs them later.                                      |
| The main Bot writes every company from nothing   | No templates to keep.                                | Nothing is tested, the same request gives a different company each time, and the cost in turns is many times higher.          |
| Templates in the database or on a service        | Changes without a release.                           | No service exists, and an installation without internet could not start a company.                                            |
| YAML manifests                                   | Comments and shorter lists.                          | A second parser and its typing surprises, for files agents write and zod reads. `why` is a field, so a comment is not needed. |
| Template texts in `packages/i18n`                | One catalog.                                         | A template from another source could not bring its words, and every client would load the texts of companies it never shows.  |

## Implementation and evidence

The format is [template-format.ts](../../../../packages/api/src/schemas/template-format.ts). [packages/api/src/templates/](../../../../packages/api/src/templates/) holds the catalog, the plan reader, the check, the changes, the draft and the engine (`apply.ts`), with the records in `installs.ts`; the procedures are [plans.ts](../../../../packages/api/src/routers/plans.ts) and [templates.ts](../../../../packages/api/src/routers/templates.ts). The main Bot's procedure is `references/plan.md` of the plugin's guide. The web has `/company/templates`, `/company/plan`, the ready-made Bots on `/bots/new` and the ready-made views on `/company/views`; native clients have none of them yet. The package and the container ship the folder, and `NOVOGENT_TEMPLATES_DIR` names it.

## Verification

`pnpm --filter @novogent/api test` reads every template in both languages, applies a plan on a real database with Hermes refusing, finishes a Bot whose making was cut short and refuses a kept example. `pnpm smoke plan` opens the ready-made companies, agrees to a plan on its page and sees its Bot arrive. `pnpm dev:company <name> --template <id>` brings a whole company into a development Hermes. A template part that writes over a company's own, a second code path that installs a Bot or a company, or a template text only one language has breaks this decision.

## Revisit conditions

Revisit when templates come from outside the repository (signing, trust and updates need their own decision), when a company is shared as a template, or when Hermes ships a company setup of its own.

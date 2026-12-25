# Templates

Novogent ships templates for workspaces, Bots and views. [ADR-027](../.agents/skills/novogent/decisions/027-templates-as-files-adapted-by-the-main-bot.md) owns why they are files and how they reach a company; this page is how to write one. The schemas in [template-format.ts](../packages/api/src/schemas/template-format.ts) own every field, its limits and its meaning, so a field is documented there and nowhere else.

## What is in the folder

| Path                   | What it holds                                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `roles/<id>/`          | One ready-made Bot: what it is for, how it works, its skills, routines, views, records and first task.     |
| `companies/<id>/`      | A workspace template. The main Bot can work alone or with a team.                                          |
| `views/<id>/`          | One ready-made view: the data it draws, sample data and its page.                                          |
| `commands/records.mjs` | The records command every company runs. A template changes its settings (`records.json`), never this file. |

The personal, study and freelance templates start with the main Bot alone. The `company` line of a draft describes its purpose. A conversation needs no plan.

A folder's name is its `id`. The server reads the folder the context names (`templatesDir`), the repository's own in development and the package's in an installation, and reads each template once per language.

## A template's folder

`template.json` (`view.json` for a view) is the manifest. Beside it:

| File                         | In            | What it is                                                                                                                                        |
| ---------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `locales/en.json`, `tr.json` | all           | Every text a person reads, in both source languages; `pnpm i18n` adds the others. The manifest names one as `t:goals.revenue`.                    |
| `instructions.md`            | role          | How the Bot works, after the opening Novogent writes ("You are Sophie, …"). English.                                                              |
| `guide.md`                   | role, company | What the main Bot reads before it uses the template: when it fits, what to change, mistakes seen. English.                                        |
| `bots/<id>.md`               | company       | One Bot's instructions, where the role's own are not enough. `bots/main.md` adds to the main Bot's.                                               |
| `skills/<name>/SKILL.md`     | role, company | Know-how in Hermes's skill format, with any files beside it.                                                                                      |
| `records.json`               | role, company | Datasets (each with the `title` a person reads), reports and goal numbers of the records command. A company's `from` takes over its roles' parts. |
| `examples/<name>.md`         | company       | One adaptation from start to end: what the owner said, what changed and the reason given.                                                         |
| `files/`                     | company       | Files copied into the working folder by the same path.                                                                                            |
| `page.html`                  | view          | The page, with `{{key}}` where one of the folder's words goes.                                                                                    |

No other file belongs in a template; `catalog.test.ts` refuses one.

Two kinds of text stay apart. What a person reads (titles, promises, what a Bot keeps, when it joins, goals, rules, routine and group names, accounts) is a `t:` text in both languages. What only a Bot reads (`why`, `questions`, instructions, routine instructions, guides) is English in the file itself.

## Writing a role

- A role is one job. `keeps` says which things it alone answers for; two roles never keep the same thing.
- A routine runs a command first wherever the records can tell whether there is work (`check`), so the model is used only when there is.
- `tools` names only what differs from a new Bot.
- A step that is the same every time is a script beside its skill (`skills/<name>/scripts/`) or a records command, and the skill says when to run it and what it prints. The model is left for judgment.
- What goes to a person stays with the operating policy. Write "when the operating policy leaves it to a person, escalate it", never a decision that always waits for one: `plans.check` warns at such a sentence, and the catalog test refuses a template that has one.
- `starters` are its three ways to start a chat, each a `label` and a whole `message` in both languages. Each is a piece of this job that works with nothing connected; one that reads mail or a calendar has `needs` (`mail`, `calendar` or a connection's name), shows once that is connected and ends with "Send nothing."
- The guide says when a company needs this Bot and when the main Bot should do the work itself.

## Writing a company

- The starting team (`start: "now"`) has at most three Bots. Every other Bot has a `when`: one fact a person can check, which the main Bot's monthly review looks for.
- `mark` tells the main Bot what to do with a part. `keep` is used as written, `adapt` is an example the owner's answer replaces, `optional` goes when the company does not need it. A number, a rule or a promise nobody has chosen yet is always `adapt`: the check refuses a plan that keeps one without a reason.
- `why` says what is lost without the part, and `by` names the questions whose answers change it. A question that changes nothing is not asked.
- A routine of a Bot that comes later names in `until` who runs it until then.
- Every goal has a number somebody reads: `sourceFile` is the file, `reportedBy` the routine that writes it.
- Write two examples of companies of different size, with the owner's words in them.

## Changing one

Raise `version` when a role or a company changes in any way: an installation keeps the version it took, and a company template names each role with its version (`sales@1.0.0`). Set `needs` to the Novogent version whose format or command the template uses.

`pnpm --filter @novogent/api test` reads every template in both source languages, checks the starting and the full team as a plan, runs the records command over the settings and draws each view's sample against its schema. `pnpm dev:company <name> --template <id>` brings a company template into a development Hermes.

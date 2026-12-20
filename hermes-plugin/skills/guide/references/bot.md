# Making a Bot

Use it for one new Bot once a person said yes to it (`references/extend.md` says when a Bot is right), and for each Bot of a company plan (`references/company.md`). "Rules for every setup" in `references/setup.md` hold here. Find each action and its input with `find_novogent_action` and run it with `run_novogent_action`.

## Start from a ready-made Bot

Read `templates.catalog` first. When one of its roles does this job, read it with `templates.role`: its `guide` says when the Bot is needed and what to fit to the company. Make it with `templates.addBot`, which brings its know-how, routines, views, records and first task with it. Give it the id, the name, the hue, the title and how it answers as in step 1 below, its instructions with this company's line and what differs, and the `routines` it should have when not all of them fit. Then do steps 2, 3 and 6. What its answer lists under `missed` did not arrive: do that part yourself.

When no role fits, or the job is a small part of one, make the Bot from nothing as below. For a Bot that waits in the company's plan, see "Later" in `references/plan.md`.

## Decide before you make it

| What               | How                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Id                 | Lowercase letters, digits and hyphens, from its name; not an id the roster has.                                                                  |
| Name               | A short first name people remember; not one another Bot uses.                                                                                    |
| Title              | What it does in a few words, in the people's language.                                                                                           |
| What it keeps      | The records, files, folders, accounts and areas it looks after, one per line. Nothing another Bot keeps.                                         |
| Whom it reports to | The lead of its team, a Bot or a person, or the main Bot when no team fits.                                                                      |
| Tools              | Only what the job uses. Read `abilities.tools` for the names; a Bot that never browses or runs commands has no use for those tools.              |
| How it answers     | A tone, a length and rules for its answers, when the job or the people ask for one. See "How it answers".                                        |
| Routines           | What it does on its own, at a time. See "Routines".                                                                                              |
| Hermes settings    | Only those the job needs changed, with `hermesSettings.set`. It refuses guarded ones and secrets, and names the action that owns the rest.       |
| First task         | A small, real piece of its job, done in its first hour, that proves it can do the job: a first draft, a first list, a first check of an account. |

## Steps

1. `botAdmin.create`: the id, the name, a `hue` (0 to 359) far from the hues the roster shows, the title as its `role`, `template` null, its instructions as `soul`, in the shape below, and how it answers as `answerStyle`.
2. Tools: `abilities.setTool` for each tool to turn on or off. A tool that reads not ready needs its service: `abilities.toolSetup` lists the services and what each needs, and `abilities.setUpTool`, the owner's action, picks one, sets the values that are not secrets and turns the tool on; ask for its secrets with `request_secret` on that action. Pictures, voice and the model that reads images are set up for every Bot on the Models page instead.
3. Place: `organization.set` with the key `bot:<id>`, whom it reports to (`bot:<id>` or `person:<id>` from `organization.chart`) and what it keeps. This is the owner's action.
4. Routines: `routines.create` for the Bot, one per routine.
5. First task: `assign_work` to the Bot. The card's title is "Get ready: <the first task>"; its body gives the context it lacks (the people, files, accounts and decisions the owner told you) and says: "Read references/setup.md of your guide and follow Setting yourself up, From your first card." The card wakes the Bot, and the board tells your chat when it is done or blocked.
6. Tell the person in two or three lines what the Bot is for and how to reach it.

## Its instructions

They are read on every turn, so every line costs something each time. Write them in English, a page at most:

```
# <Name>

You are <Name>. You help with: <the job in one line>.

You work at <the company in one line: what it sells, to whom>.

How you work:
- <a habit specific to this job, with when it applies>
- <what it checks before it calls something done>
- <what it hands to which Bot, and what it never does>
```

Write concrete habits: "Check the stock count before you quote a delivery date" works; "be careful and thorough" does nothing. Leave out the operating policy, the company's goals, the list of Bots and what it keeps: every Bot receives those already. A fact goes to memory and a method to a skill, not to its instructions.

## How it answers

This is a setting of its own (`answerStyle`, in `set_up_bot` `answer_style`), so a person changes it on the Bot's page without touching the instructions. Every Bot already answers each person in the language they write in.

- `tone`: `warm`, `plain`, `playful`, `thoughtful`, `direct`, or null for the tone its instructions give. Someone who writes to customers is warm; someone who reports figures is plain.
- `length`: `short`, `detailed`, or null for as long as the question needs.
- `rules`: up to 1200 characters on format, language and what to avoid, such as "Start with the result. No tables." Leave it empty unless people asked for something; these rules hold over everything else it is told about its answers.

## Routines

- Give each routine an instruction a fresh session understands alone: what to read, what to do, what to hand on and what its result is.
- Its result goes where someone acts on it: a card in the Bot's chat (`card`) by default, only the list of runs (`list`) for a routine nobody reads each time.
- When a run matters only when something changed (a new message, a stock below its limit, a goal number to report), give it a check: a file of the working folder (`.py`, `.js`, `.mjs` or `.sh`) that runs first. Its output is handed to the Bot, and a last line of `{"wakeAgent": false}` ends the run without waking the Bot, so a run with nothing to do costs no model use.
- A goal's number: a routine that reads the number where it comes from, writes it to the goal's file in the working folder and reports it with `report_metric`, as often as the number changes, and no more.
- Set no routine for something that happens once; a card does that.

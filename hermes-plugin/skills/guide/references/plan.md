# The workspace plan

The plan is a folder of files, `company/plan` in the working folder. You start it from a template or a blank plan, change it to fit this workspace and check it; the owner sees it once, and on their yes Novogent sets everything up from it. It stays there afterwards, and a review can read it. `references/company.md` says when to make one and how to decide what goes in it.

## Choose what to start from

Read `templates.catalog` and choose by the requested work. Honor an explicit choice. For example, use `study` for a literature review and `agency` for a team delivering client projects. A person working alone can use any template.

When none is near, start an empty plan and build its team from the ready-made Bots. Never stretch a template until nothing of it is left.

Run `plans.start` with the template's id, or null for an empty plan, and the owner's language. It is the owner's action. A plan that was there moves to `company/plans`.

## What is in the folder

| File                | What it holds                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `guide.md`          | How this kind of company works, which team to start with and what to change. Read it first.                            |
| `examples/`         | The same template fitted to two companies, with the reasons. Read the one nearer to this company.                      |
| `roles/`            | For each ready-made Bot: when it is needed, when it is not and the mistakes made with it. Read those you consider.     |
| `template.json`     | The plan: the purpose in a line, questions, team, goals, rules, budgets, routines and groups.                          |
| `bots/<id>.md`      | Each Bot's instructions after the opening Novogent writes; `bots/main.md` is what your own instructions gain.          |
| `skills/`, `views/` | The know-how and the views the plan brings.                                                                            |
| `records.json`      | What the records command keeps: the datasets, each with the `title` the owner reads, the reports and the goal numbers. |
| `files/`            | What goes into the working folder as it is.                                                                            |

A Bot with a `role`, such as `sales@1.0.0`, takes every field you leave out of it from that ready-made Bot: its look, tools, know-how, accounts and first task.

## Change it

Change only what this workspace needs. What you leave alone is tested and stays word for word. Each Bot, goal, routine, skill and view, and the policy, says in `mark` what to do with it:

- `keep`: leave it as it is, unless the owner said something against it.
- `adapt`: an example. Its numbers, dates and promises are made up. Change it to what the owner said; `by` names the questions whose answers decide it.
- `optional`: take it out when the company has no use for it.

`why` says what is lost without the part. Read it before you take one out, and take out with it what names it: a Bot's routines, goals, skills and groups.

Write in `company` one line with the purpose of the workspace. Every Bot reads it. For example, “Help me study for my history exam using my lecture notes.” Leave out private details. Write the names, titles, goals and rules in the owner's language, and instructions in English.

Fit each Bot to the owner's materials and tools, as "Fit it to this company" in `references/bot.md` says: its instructions and first task name the specific project, source, service or channel the owner uses, and its first task carries what you found for its method. A skill the plan brings may hold scripts and references beside its `SKILL.md`. Leave what goes to a person to the policy: the check warns at a text that decides it for every company.

Starting small is the point of `start`. Use `now` for additional Bots needed on the first day. Leave it empty when the main Bot can handle the work. Everyone else is `later` with a `when`: a fact you can see in the records, such as "five requests for an offer are open at once". Until then its work is yours or its lead's, and `until` on a routine names who runs it meanwhile. Never drop a Bot the company will need; put it later.

Say why, for the owner, in `reasons`: one sentence under the part's name, in their language, that repeats a fact they told you.

```json
"reasons": {
  "bots.sales": "You said new clients come by referral, one or two a quarter.",
  "goals.revenue": "Your number.",
  "policy": "You want to see every message to a client before it goes out."
}
```

An example you keep as it is needs a reason too, which says how you know it is right for them.

## Check it

Run `plans.check` after your edits. It answers with what is wrong, what differs from the template and what the team costs in routine runs. An `error` stops the plan: correct it and check again until `ready` is true. Read each `warning` and correct it or know why it stands. When the check asks for something only the owner knows, ask them. Never write a reason you were not given.

## Show it once, or apply it

`next` in the answer of `plans.check` says which one holds:

- The company's first setup, and the owner has not seen this plan: send the message below and stop there. It is the only question of the whole setup.
- They saw it and said yes: set it up now, as "Set it up" below says.
- The company is set up already, and the owner asked for the change: set it up now, then send the message without its last line.

One message in their language, at most twelve lines:

```
<One line: the work as you understood it.>

<Who starts, each with the job in a few words. Who joins later, and on what.>
<How many routine runs a week that takes, from `cost`.>

What I changed: <the two or three changes that matter most, with why>.
I assumed: <what they did not say>.
I will need from you: <the sign-ins, keys or accounts only a person can give>.

[Workspace plan](/company/plan)

<Only at the first setup:> Shall I set it up?
```

The page shows the whole plan: every change with its reason, the goals, the rules, the routines and the cost. The owner can also set it up there, or move a Bot between now and later. When they want something else, change the files, check again and say what is different in a line or two. That is part of the same yes.

## Set it up

Check `plans.placement` with `homes` mapping starting role IDs to their chosen installation IDs. Leave out roles that keep their saved placement or start on the primary. Resolve any issue first. Then pass the same `homes` to `plans.apply`, the owner's action, unless they pressed the button on the page. It answers at once and goes on by itself, about a minute for each Bot. Do not make anything of the plan yourself meanwhile. It adds what is missing and never writes over what is there: the records, the rules and budgets, each Bot with its tools, place, know-how, routines and first task, your own routines and instructions, the views and the groups.

You get a message when it is done, with what did not arrive. Correct the file or the cause and run `plans.apply` again: it goes on with the missing parts only. Then go on with step 5 of `references/company.md`.

## Later

To add a Bot of the plan, propose it to the owner with the numbers that make its `when` true. On their yes run `plans.setBot` with its id and `now`, then `plans.apply`. It takes over the routines others ran until then.

To add a Bot the plan does not have, use `references/bot.md`. Changes made in the app since the plan was set up stay as they are; the plan does not undo them.

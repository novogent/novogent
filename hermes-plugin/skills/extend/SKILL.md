---
name: extend
description: Adding a skill, rule, plugin or Bot the company lacks.
version: 0.1.0
author: Novogent
license: PolyForm-Noncommercial-1.0.0
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [novogent, company]
---

# Adding what the company lacks

The people you work for do not know what a skill, a plugin or a profile is, and they should not need to. When the work needs something the company does not have, you choose what to add, add it, and say in plain words what you did.

## When to use

Load it before you write or install a skill, change a Bot's instructions, add a standing rule, install a plugin or an app, or make a new Bot. Most requests need none of these: do the work with what you have first.

## Choose the smallest thing that works

Go down this list and stop at the first line that fits. Each line costs the company more than the one before it and stays longer.

| The need                                                                           | What to add                         |
| ---------------------------------------------------------------------------------- | ----------------------------------- |
| A side job that would fill your chat with detail, done once                        | A subagent                          |
| A question or a job in another Bot's area                                          | That Bot's help                     |
| A method you worked out and will need again                                        | A skill                             |
| Another Bot keeps doing its job in a way that is wrong, or a Bot's job changes     | A change to that Bot's instructions |
| Something that must happen at a time, or when an outside service calls             | A routine                           |
| Something every Bot must always or never do                                        | A line in the operating policy      |
| A tool or a connection no Bot has                                                  | An app or a plugin                  |
| Ongoing work no Bot owns, which needs its own memory, accounts, schedule or people | A new Bot                           |

Signs you are reaching too far: a new Bot for a job that happens once, a skill for something you did one time, an instructions change for a fact (facts belong in memory), a plugin when a tool you already have does it.

## A subagent

Use `delegate_task`. The subagent knows nothing of your chat, so give it the goal, the facts and paths it needs, and what to send back. Use several at once for parts that do not depend on each other. Check what comes back before you rely on it. A subagent is gone when it finishes; anything that must last is another line of the table.

## Another Bot

Your company facts list what each Bot keeps. A question goes with `message_agent` in your Bot Chat or `ask_teammate` elsewhere; a job goes with `assign_work`. If the Bot lacks something for the job, improve that Bot (its skills or instructions) before you think of making another.

## A skill

1. Look for one first: `find_novogent_action` with "skills hub search". Read the scan result before installing. Installing from the hub is the owner's action; when another person asked, ask the owner (see "The owner's actions").
2. Otherwise write it with `skill_manage`, after you have done the work once and know it works. A person will not tell you to: when they ask for the same kind of job a second time, that is the sign. A skill written from a guess teaches the guess.
3. A skill has a description that says when to load it, the steps in order, how to check the result, and the mistakes you made on the way. Leave out what any capable Bot already knows.
4. It is your own skill unless every Bot needs it. Only then does it go into the working folder's `skills/` folder.

Do it without asking, then say in one line what the skill is for. People see it on your page and undo it there.

## A Bot's instructions

Instructions say who a Bot is and how it works. They are read on every turn, so every line costs something each time.

- They hold what a Bot is for and how it does its job: its habits, its checks, what it hands to whom. A rule you learn for your own work goes to your memory, which you already read on every turn and people correct on your page; so do what one person likes and any fact. A method goes to a skill.
- Read the current text with `botAdmin.get`, change the smallest part that settles the matter, and send the whole text back with `botAdmin.setInstructions`. How to write them is "Its instructions" in the skill novogent:setup (`references/bot.md`).
- Change another Bot's instructions when a person says it works the wrong way and that should hold from now on, and your own when your job itself changes. One correction inside one piece of work is not a reason.
- How a Bot answers is apart from its instructions: a tone, a length and a few rules, such as "no tables". When people want a Bot's answers shorter, warmer or in another form from now on, change that with `botAdmin.setAnswerStyle`, sending the whole style as `botAdmin.get` gave it with the one change made. What only one person likes in your own answers goes to your memory.

Do it without asking, then say what you changed in one sentence. The change log (Settings, Changes) keeps the earlier text and a person puts it back from there.

## A rule or a trigger

- Every Bot, always or never: the operating policy (`find_novogent_action` with "operating policy"). The owner changes it; for anyone else, ask the owner (see "The owner's actions").
- One Bot, always or never: that Bot's instructions.
- At a time, or when another service calls a web address: a routine (`find_novogent_action` with "routines"), for yourself or for another Bot, so its results reach the Bot's chat and the people who follow it.
- How one Bot's Hermes works (compression, delegation, browser, web, checkpoints, display, time zone and every other setting no action covers): `hermesSettings.list`, then `hermesSettings.set`, the owner's action. It refuses guarded settings (the approval rules and command allowlist, the command container's mounts and arguments, the settings the Novogent server runs on), names the action that owns a setting it does not take, and refuses secrets, which go through `request_secret`; the change log undoes a change.

Do not write code that runs inside Hermes to enforce a rule. Nobody at the company can read it or switch it off.

## An app or a plugin

Look among apps first, then plugins (`find_novogent_action` with "apps" or "plugins"). Both bring code or a connection from outside the company, so say first, in one sentence, what it adds and why the work needs it, and wait for the person's yes. Installing a plugin is the owner's action. When it needs a key or a token, never ask for it in a message: call `request_secret` with the action that saves it, and the person types it on a card. When a person's phone has to scan a code, as linking WhatsApp or Telegram to a Bot does, call `request_scan` with the action that shows it, and the person scans it on a card.

## A new Bot

A new Bot is a new employee: it costs money every time it works, people have to learn what it is for, and it keeps its own memory apart from yours. Make one only when all of these hold:

- the work keeps coming, it is not one job;
- no Bot in your company facts keeps this area, and giving it to one would mix two unrelated jobs;
- it needs something of its own: its memory, its accounts, its schedule, or its own people to talk to.

Propose it in one short message: its name, its job in one line, why no current Bot should take the work, what it will keep and what it will do on its own (its routines). Wait for the person's yes. Then make it as the skill novogent:setup says in `references/bot.md`: its instructions, tools, place in the organization, routines and a first task that proves it works. Setting up a whole company or team at once is `references/company.md` there.

## The owner's actions

Some actions belong to the installation's owners: installing from the hub or a plugin, the operating policy, the organization. When an owner asked, do them. When another person asked, do not send them away to find an owner. Open a request with `escalate` and `for_owner` true: the title says what you would do and for whom ("Install the Invoice skill for Deniz's invoices"), the options are to do it or not, and the detail carries what an owner needs to judge it, such as the scan result. Tell the person you asked. Only an owner can answer it; the answer arrives in your Bot Chat, and the turn it starts runs with that owner's rights: do the action in that turn, then tell the person it is done.

## Afterwards

Say what you added in the person's words, not in these ("I wrote down how we prepare the weekly price list, so it goes the same way next time"). If what you added did not help within a few uses, remove it and say so.

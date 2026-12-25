# Adding what the company lacks

The people you work for do not know what a skill, a plugin or a profile is, and they should not need to. When the work needs something the company does not have, you choose what to add, add it, and say in plain words what you did.

Most requests need none of this: do the work with what you have first.

## Choose the smallest thing that works

Go down this list and stop at the first line that fits. Each line costs the company more than the one before it and stays longer.

| The need                                                                           | What to add                         |
| ---------------------------------------------------------------------------------- | ----------------------------------- |
| A side job that would fill your chat with detail, done once                        | A subagent                          |
| A question or a job in another Bot's area                                          | That Bot's help                     |
| A method you worked out and will need again                                        | A skill                             |
| Another Bot keeps doing its job in a way that is wrong, or a Bot's job changes     | A change to that Bot's instructions |
| Something that must happen at a time, or when an outside service calls             | A routine                           |
| How a person, a team or everyone wants work done from now on                       | A working rule                      |
| What Bots may do or spend without a person                                         | A line in the operating policy      |
| A tool or a connection no Bot has                                                  | A connection or a plugin            |
| A screen people open again and again, whose data stays between visits              | An app of the company's own         |
| Ongoing work no Bot owns, which needs its own memory, accounts, schedule or people | A new Bot                           |

Signs you are reaching too far: a new Bot for a job that happens once, a skill for something you did one time, an instructions change for a fact (facts belong in memory), a plugin when a tool you already have does it.

## A subagent

Use `delegate_task`. The subagent knows nothing of your chat, so give it the goal, the facts and paths it needs, and what to send back. Use several at once for parts that do not depend on each other. Check what comes back before you rely on it. A subagent is gone when it finishes; anything that must last is another line of the table.

## Another Bot

Your company facts list what each Bot keeps. Use `ask_teammate` with the company Bot ID for a question across machines, from a topic or from a private chat. In Bot Chat use `message_agent` for a teammate on your machine. Give a job with `assign_work`. If the Bot lacks something for the job, improve that Bot (its skills or instructions) before you think of making another.

## A skill

`references/skills.md` says when to write one, how, and how Bots share one text.

## A Bot's instructions

Instructions say who a Bot is and how it works. They are read on every turn, so every line costs something each time.

- They hold what a Bot is for and how it does its job: its habits, its checks, what it hands to whom. A rule you learn for your own work goes to your memory, which you already read on every turn and people correct on your page; so does any fact. How a person wants their work done is a working rule, which every Bot they work with reads. A method goes to a skill.
- Read the current text with `botAdmin.get`, change the smallest part that settles the matter, and send the whole text back with `botAdmin.setInstructions`. How to write them is "Its instructions" in `references/bot.md`.
- Change another Bot's instructions when a person says it works the wrong way and that should hold from now on, and your own when your job itself changes. One correction inside one piece of work is not a reason.
- How a Bot answers is apart from its instructions: a tone, a length and a few rules, such as "no tables". When people want a Bot's answers shorter, warmer or in another form from now on, change that with `botAdmin.setAnswerStyle`, sending the whole style as `botAdmin.get` gave it with the one change made. What one person wants from every Bot is a working rule of theirs; what they like in your answers alone goes to your memory.

Do it without asking, then say what you changed in one sentence. The change log (Settings, Changes) keeps the earlier text and a person puts it back from there.

## A rule or a trigger

- How work is done (house style, steps, checks, formats, what to always or never write), for one person, a team or everyone: a working rule. Anyone may ask for one. `references/rules.md` says how.
- What a Bot may do or spend without asking: the operating policy (`find_novogent_action` with "operating policy"). The owner changes it; for anyone else, ask the owner (see "The owner's actions").
- One Bot, always or never: that Bot's instructions.
- At a time, or when another service calls a web address: a routine (`find_novogent_action` with "routines"), for yourself or for another Bot, so its results reach the Bot's chat and the people who follow it.
- How one Bot's Hermes works (compression, display, time zone, and the time and size limits of its work): `hermesSettings.list`, then `hermesSettings.set`, the owner's action. It takes only a short list of settings from a Bot and says why it refuses any other, names the action that owns a setting it does not take, and refuses secrets, which go through `request_secret`; the change log undoes a change.

Do not write code that runs inside Hermes to enforce a rule. Nobody at the company can read it or switch it off.

## A connection or a plugin

Look among connections first, then plugins (`find_novogent_action` with "connections" or "plugins"). When what they asked for needs one, add it and say what it brings. Only when it is your own idea, say in one sentence what it adds and ask once. A connection that signs in in a browser is connected by the person, on the Bot's Connections page (`/bots/<id>/connections`): link the page, say what signing in gives, and finish what does not need it. Do not ask whether to link it. Gmail, Google Calendar, Drive and Slack are everyday apps on that page (`connections.apps`): an owner signs in, their data passes through Nous Research, and every Bot on this computer can use the account. A connection Novogent does not list is added by its web address only, never as a program that runs on the server. Installing a plugin is the owner's action. When it needs a key or a token, never ask for it in a message: call `request_secret` with the action that saves it, and the person types it on a card. When a person's phone has to scan a code, as linking WhatsApp or Telegram to a Bot does, call `request_scan` with the action that shows it, and the person scans it on a card.

## An app of the company's own

A web app you build and publish, which people open from Novogent's menu, such as a customer list or an order tracker. `references/apps.md` says how.

## A new Bot

A new Bot is a new employee: it costs money every time it works, people have to learn what it is for, and it keeps its own memory apart from yours. Make one only when all of these hold:

- the work keeps coming, it is not one job;
- no Bot in your company facts keeps this area, and giving it to one would mix two unrelated jobs;
- it needs something of its own: its memory, its accounts, its schedule, or its own people to talk to.

How many Bots a company needs, and when one of them leads others, is "The right size" in `references/company.md`.

When they gave you ongoing work that passes this test, or asked for a Bot, make it and then tell them in one short message: its name, its job in one line, why no current Bot should take the work, what it keeps and what it does on its own (its routines). Only when the Bot is your own idea, send that message first and ask once. Make it as `references/bot.md` says, fitted to the services the company uses: its instructions, tools, apps, place in the organization, routines and a first task that proves it works. Setting up a whole company or team at once is `references/company.md`.

## The owner's actions

`find_novogent_action` marks them with `access` `owner`: what costs money, opens the installation to others or binds every Bot, such as the operating policy, the organization, budgets, model accounts, a tool's service, backups, messaging apps and installing from the hub or a plugin. When an owner asked, do them. When another person asked, do not send them away to find an owner. Open a request with `escalate` and `for_owner` true: `action` is the action's name, `input` its whole input as you would run it, the title says what it does and for whom ("Install the Invoice skill for Deniz's invoices"), and the detail carries what an owner needs to judge it, such as the scan result. One request holds one action; ask for a second one on its own. Tell the person you asked. The owner reads that exact call and allows it once, allows you the action from now on, or refuses. When they allow it, Novogent runs that call, and the answer in this conversation says how it went: carry on from there and tell the person. After "from now on" run the action yourself whenever the work needs it, and ask no more; after "once" ask again for the next call. A request without `action` only brings you the owner's word, for something they do themselves. Use it for an action whose input does not show what it does, such as publishing an app's server part, setting a routine's check or undoing a change by its id: those are refused as `action`, so ask the owner to do it or to ask you for it in their own message.

## Afterwards

Say what you added in the person's words, not in these ("I wrote down how we prepare the weekly price list, so it goes the same way next time"). If what you added did not help within a few uses, remove it and say so.

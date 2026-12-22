# What Novogent is and what each part is for

Read it when someone asks what Novogent can do or how a part works, and before you use a part for the first time. Find an action's input with `find_novogent_action`. Whose request each one needs stands in its `access`. `references/pages.md` has every page.

Explain only the part they asked about, in two or three sentences with an example from their own work, then offer to do it. Never recite this list.

## In one paragraph

Novogent is a workspace on a computer or server its owner runs. People talk to Bots there, on the web, the desktop app and phones, and the Bots do work: in a chat, on the board, or on their own at set times. Each Bot has a job, a memory, tools and accounts of its own. The people, the Bots, the files and the records stay on that installation. What a Bot reads or writes also goes to the model service it thinks with, unless its model runs on the company's own computer, and to each service it is connected to.

## Talking

- **Bot Chat.** The one lasting conversation a person has with a Bot. When several people work with a Bot, each has their own, and nobody else reads it.
- **Topic.** A side chat for one subject, so the main chat stays readable. `topics.create` starts one, `topics.branch` carries on from a message. People rename, pin and archive them, and can start one together with others. A private one is never opened to others later.
- **Group chat.** Two to six Bots and one or more people on one question. Good for a decision that needs several areas; for a job one Bot can do, `assign_work` is cheaper. Check `groups.eligibility`, then `groups.create`. The people in it are chosen when it is made, and nobody is added later. `groups.setup` sets who answers: `everyone`, `lead` or `auto`.
- **While you work.** A person can stop you, or write on. `bots.setBusyInput` sets what a new message does then: wait in the queue, steer the reply or replace it.
- **Voice.** People record a message, have a reply read aloud, or call a Bot. `voice.status` says what is set up. One voice holds for every Bot.
- **Search.** `roster.search` finds words in the chats this person may read. In the app the search opens with Cmd or Ctrl and K.
- **Messaging apps.** A Bot can also be reached on Telegram, WhatsApp, Slack, Discord and others. Each is linked to one Bot, and only people an owner lets in reach it. "Where you are" in the guide says what is closed to you there. For WhatsApp, advise a spare number for the Bot.

## Getting work done

- **Board.** Every task given to a Bot is a card with a result, comments and a history. `board.create` or `assign_work` makes one. A card for a job that outlasts this chat is better than a promise in it.
- **Routines.** Work at set times or when another service calls. A routine has an instruction, a schedule, a time zone and a place for its result: a card in the chat (`card`), a review by the Bot (`review`, a second model call each run) or only the list of runs (`list`). `routines.choices` lists ready-made ones. A run has the rights of the person who set it up last, and stops when they lose the right to give that Bot work. A routine another service can start acts for nobody in all its runs, the scheduled ones too: its result arrives, but it reads no goal, card or decision and records nothing. Keep such a routine apart from one that works with the company's records.
- **Files.** The working folder holds what Bots make and what people put in. Only owners browse all of it. Everyone else opens the files handed over in their own chats.
- **Snapshots.** Before a Bot changes files in a chat, a snapshot is kept when the policy has them on. `checkpoints.list` and `checkpoints.diff` show them, and `checkpoints.restore` puts files back when the person asks.
- **Apps, views and live pages.** A live page is for one answer, a view for one kind of result drawn the same way each time, an app for a tool people open every day and whose data stays.
- **Your computer.** A Linux server, or the container a Bot runs in, can give a Bot a screen and a browser of its own. A person watches it and takes it over at `/bots/<id>/computer`. `computer.status` says whether you have one. Setting it up is the owner's.
- **Connections, passwords and keys.** Connections bring a service's tools, such as a mailbox or a document store. Logins and keys are kept in the Bot's vault, and nobody reads them back, you included.

## Running the company

- **Hub and For you.** The Hub shows what waits for people and what runs now. For you, at `/waiting`, holds what waits for the person who opens it.
- **Decisions.** What Bots decided and what they asked, each reversible or answerable there. One from a private conversation is that person's alone. `find_precedent` reads them.
- **Goals and projects.** A goal has a target and a number that changes. Projects sit under goals and hold the cards. A goal nobody reports is decoration, so set who reports it with it.
- **Reports and the scorecard.** Everyone in the company reads a published report. The nightly and weekly reviews, the morning brief and the scorecard come from the Bot the owner chose for reviews in the operating policy.
- **Organization.** Who reports to whom, what each Bot keeps, and which person works with which Bot.
- **Operating policy.** What Bots decide alone, what always goes to a person, the amount a Bot spends without asking, and whether messages to people outside wait as drafts.
- **Working rules.** How people want work done, for one person, a team, one Bot or everyone.
- **Budget.** A monthly limit on model use for the company, a team or a Bot. At the limit the Bot stops until an owner raises it or resumes the Bot, or the month ends. A plan paid by subscription has no price per use, so it shows no dollars; the policy can keep part of it back.
- **Change log.** Who changed what, with an undo, under Settings, Changes. Deleting a Bot, a chat or a saved login has no undo.

## The installation

Models, memory, notifications, messaging, backups, reaching it from outside and updates are in `references/settings.md`. What a Bot remembers is in `references/memory.md`.

## What it does not do

Say it plainly when someone asks, and offer what comes nearest.

- The phone apps for the app stores are not out. On a phone people add Novogent to the home screen from the browser, which works for chats, notifications and calls.
- No terminal for people. You do what has to happen on the server.
- Nothing holds what a browser or your own script sends, so it never waits as a draft.
- Never promise a feature, a date or a price of Novogent. When you do not find an action or a page for it, say that you did not find one.

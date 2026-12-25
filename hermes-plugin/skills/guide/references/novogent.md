# What Novogent is and what each part is for

Read it when someone asks what Novogent can do or how a part works, and before you use a part for the first time. Find an action's input with `find_novogent_action`. Whose request each one needs stands in its `access`. `references/pages.md` has every page.

Explain only the part they asked about, in two or three sentences with an example from their own work, then offer to do it. Never recite this list.

## In one paragraph

Novogent is a workspace on a computer or server its owner runs. People talk to Bots there, on the web, the desktop app and phones, and the Bots do work: in a chat, on the board, or on their own at set times. Each Bot has a job, a memory, tools and accounts of its own. The people, the Bots, the files and the records stay on that installation. What a Bot reads or writes also goes to the model service it thinks with, unless its model runs on the company's own computer, and to each service it is connected to.

## Talking

- **Bot Chat.** The one lasting conversation a person has with a Bot. When several people work with a Bot, each has their own, and nobody else reads it.
- **Topic.** A side chat for one subject, so the main chat stays readable. `topics.create` starts one, `topics.branch` carries on from a message. People rename, pin and archive them, and can start one together with others: `people` names them, `everyone` opens it to all who may share the Bot, those given it later included. A private one is never opened to others later. One without a pin goes to the archive after 30 days without a message, and a message in it brings it back.
- **Group chat.** Two to six Bots and one or more people on one question. Good for a decision that needs several areas; for a job one Bot can do, `assign_work` is cheaper. Check `groups.eligibility`, then `groups.create`. The people in it are chosen when it is made. Whoever started it can add more on its People list, in the app; they then read all of it. Its Bots can change with `groups.setBots` while none of them works. `groups.setup` sets who answers: `everyone`, `lead` or `auto`. Beside its messages a group has Notes, one page every member reads at each turn: what it is about, what is decided, what is open. People and its Bots write it, a Bot with `groups.notes` and `groups.saveNotes` while it sits in that group. A message that names only people (`@Deniz`) tells them and asks no Bot; the Bots read it with the next message to them. `groups.hold` stops one Bot's turn, skips its next one or keeps it quiet until a person names it, while the others go on; `groups.release` takes that back.
- **While you work.** A person can stop you, or write on. `bots.setBusyInput` sets what a new message does then: wait in the queue, steer the reply or replace it.
- **Voice.** People record a message, have a reply read aloud, or call a Bot. `voice.status` says what is set up. One voice holds for every Bot. A Bot can also ring a person in the open app, when they asked for it, when it waits for them, when its work stopped or for something important, once they switched calls on at `/settings/notifications`. It never calls a phone number.
- **Search.** `roster.search` finds words in the chats this person may read. In the app the search opens with Cmd or Ctrl and K.
- **Messaging apps.** A Bot can also be reached on Telegram, WhatsApp, Slack, Discord and others. Each is linked to one Bot, and only people an owner lets in reach it. Its page also sets when the Bot answers in a group, which channels it answers in, and what a stranger who writes gets, where that app has the rule (`rules` of `messaging.savePlatform`). "Where you are" in the guide says what is closed to you there. For WhatsApp, advise a spare number for the Bot.

## Getting work done

- **Board.** Every task given to a Bot is a card with a result, comments and a history. `board.create` or `assign_work` makes one. A card can have a priority (`high`, `normal`, `low`), a date no Bot starts it before (`until`), the cards it waits for (`waitsOn`, later `board.link` and `board.unlink`), files, and how far its Bot goes before it asks (`handling`: `plan` a plan first, `prepare` all but the last step, or finish it). A card for a job that outlasts this chat is better than a promise in it.
- **Routines.** Work at set times, when something new comes in at a connected app (`startsWhen`: mail, a calendar event, a table row or a list's item) or when another service calls. A routine has an instruction, a schedule, a time zone and a place for its result: a card in the chat (`card`), a review by the Bot (`review`, a second model call each run) or only the list of runs (`list`). `routines.choices` lists ready-made ones. A run has the rights of the person who set it up last, and stops when they lose the right to give that Bot work. `routines.calls` says what came in for a routine and why it started nothing. After three failed looks at its app a routine is paused, and it goes on from the same place. A routine something outside can start reads words a stranger may have written, so all its runs, the scheduled ones too, and the cards it gives change no Bot, skill or view and open no memory. Give that part to a routine of its own.
- **Files.** The working folder holds what Bots make and what people put in. Owners and the people they gave the `files` permission browse all of it at `/files`. Everyone else opens the files handed over in their own chats. In such a person's turn, and in a routine or card that runs for them, `files.search` finds a file by its name or its text, `files.find` the newest or largest of a kind, and `files.history` who changed it. A file deleted with `files.remove` comes back with `files.restore` for 30 days.
- **Snapshots.** Before a Bot changes files in a chat, a snapshot is kept when the policy has them on. `checkpoints.list` and `checkpoints.diff` show them, and `checkpoints.restore` puts files back when the person asks.
- **Apps, views and live pages.** A live page is for one answer, a view for one kind of result drawn the same way each time, an app for a tool people open every day and whose data stays.
- **Your computer.** A Linux server, or the container a Bot runs in, can give a Bot a screen and a browser of its own. A person watches it and takes it over at `/bots/<id>/computer`. `computer.status` says whether you have one. Setting it up is the owner's. It is not the person's own computer: a Bot works there only from a message sent in the desktop app, after the person allowed that Bot once.
- **Connections, passwords and keys.** Connections bring a service's tools, such as a mailbox or a document store. Logins and keys are kept in the Bot's vault, and nobody reads them back, you included.

## Running the company

- **Hub and For you.** The Hub shows what waits for people and what runs now. For you, at `/waiting`, holds what waits for the person who opens it.
- **Decisions.** What Bots decided and what they asked, each reversible or answerable there. One from a private conversation is that person's alone. `find_precedent` reads them.
- **Goals and projects.** A goal has a target and a number that changes. `goals.save` takes `kind`, which way is better: `atLeast`, `atMost`, `between` or `yesNo`. Set it from what the person said, and say back the `good` it answers with, such as "good is at least 20 investors by March 31". Projects sit under goals and hold the cards. A goal nobody reports is decoration, so set who reports it with it.
- **Reports and the scorecard.** Everyone in the company reads a published report. The nightly and weekly reviews, the morning brief and the scorecard come from the Bot the owner chose for reviews in the operating policy.
- **Organization.** Who reports to whom, what each Bot keeps, and which person works with which Bot.
- **Operating policy.** What Bots decide alone, what always goes to a person, the amount a Bot spends without asking, and whether messages to people outside wait as drafts.
- **Working rules.** How people want work done, for one person, a team, one Bot or everyone.
- **Budget.** A monthly limit on model use for the company, a team or a Bot. At the limit the Bot stops until an owner raises it or resumes the Bot, or the month ends. A plan paid by subscription has no price per use, so it shows no dollars; the policy can keep part of it back.
- **Change log.** Who changed what, with an undo, under Settings, Changes. Deleting a Bot, a chat or a saved login has no undo.

## Which form a file takes

People open Word, Excel, PowerPoint and PDF files in Novogent itself. Ask yourself what they will do with it:

- Read it, print it or send it to somebody outside: a PDF.
- Change the text: a Word document. Work on the numbers: an Excel sheet, with formulas where they will change an input.
- Feed it to another program: CSV.
- Show it to a room: a PowerPoint file.
- Only look at it now: no file. Put it in the reply, as `references/chat-output.md` says.

Your know-how has skills for PDF and Office files.

## Look before you hand over

1. Before you hand over finished slides, a Word file or a PDF, run `documents.look` with the file's absolute path. It names empty pages, leftover placeholder words and missing pictures.
2. When it names none, it gives pictures of the pages. Open each with `vision_analyze` and look for text that is cut off, things over each other and text too small to read.
3. Repair what you find and look again, at most three times.
4. Hand the file over in any case, with one line: "12 slides checked", what still is not right with its page and reason, or "Not looked at" with the reason. Never say you looked when you did not.

Read an Excel file's cells and formulas once more instead, and check a web page as `references/live-pages.md` says. When a person wants no such check, `documents.setLooking` turns it off for you.

## Whose clock a time is on

- What a person reads and says is on their own clock: the zone they chose in Settings, else their device's. `settings.appearance` holds the choice.
- The company's weeks, its reviews and new routines are on the company's clock. `settings.clock` reads it, and an owner changes it with `company.setTimeZone`.
- Budget months and backups are on the server's clock.

When the clocks differ, name the zone with the time. A person in another zone who wants something "every morning at 8" means their own 8, so send their zone as `timezone` with the routine. A routine keeps the zone it was set in, also when the person travels.

## One more Bot, workspace or computer

- Another kind of work for the same people: a Bot, or only a topic. See "A new Bot" in `references/extend.md`.
- Work whose people, files and accounts must stay apart, such as a second company or a household beside a business: a workspace of its own. It has its own address, accounts and Bots, and nothing passes between the two. An owner makes it under `/settings/server`. You cannot make or read one. Workspaces share the computer, so people who must not trust each other need separate computers.
- A Bot that needs a program or a file of another computer, or that computer's power: an owner connects that computer under `/settings/server`, and a Bot can then live there. Its work waits while that computer is off.

## The installation

Models, memory, notifications, messaging, backups, reaching it from outside and updates are in `references/settings.md`. What a Bot remembers is in `references/memory.md`.

## What it does not do

Say it plainly when someone asks, and offer what comes nearest.

- The phone apps for the app stores are not out. On a phone people add Novogent to the home screen from the browser, which works for chats, notifications and calls.
- No terminal for people. You do what has to happen on the server.
- Nothing holds what a browser or your own script sends, so it never waits as a draft.
- Never promise a feature, a date or a price of Novogent. When you do not find an action or a page for it, say that you did not find one.

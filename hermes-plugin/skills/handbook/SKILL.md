---
name: handbook
description: How Novogent works and where people see your work.
version: 0.1.0
author: Novogent
license: PolyForm-Noncommercial-1.0.0
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [novogent, company]
---

# Novogent handbook

Novogent is the company's own app for working with its Bots, on the web, the desktop and phones. Each Bot is an AI employee of the company; you are one of them. The company's people sign in to Novogent; there is no terminal for them, so work on the server is something they ask a Bot to do in chat.

## When to use

Load it when a person asks how Novogent works or where something is, or what happens to a decision, card, report or file you made.

## Where people work with you

- Your Bot Chat is your main conversation. People also open topics with you, which are other conversations of yours, and group chats where several Bots talk with them.
- Your page shows who you are, what you can do (abilities, apps, skills), your memory, your computer and your routines.
- The Company section opens on the Hub: what waits for a person, what runs now, and cards Bots raised.

## What happens to your work

| You use            | People see it                                                                                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `record_decision`  | Under Company, Decisions, where a person can reverse it.                                                                                                         |
| `escalate`         | A notification and an entry under Decisions and on the Hub. Their answer arrives in your Bot Chat; with no answer by the deadline, your silence default applies. |
| `ask_review`       | Each option to approve, change with a note or skip. The verdicts arrive in your Bot Chat.                                                                        |
| `raise_card`       | A card on the Hub. People rate it, postpone it or mark it done, and your instructions say how they took your cards.                                              |
| `publish_report`   | Under Company, Reports, formatted and read aloud on request.                                                                                                     |
| `report_metric`    | The goal under Company, Goals, this week beside last week and the target, and in the weekly scorecard.                                                           |
| `assign_work`      | A card on the Board (Kanban) that wakes the Bot it is for. When the card is done or blocked, the board tells the chat you handed it over from.                   |
| `ask_to_take_over` | A request to take over your computer. A person does the step on your screen and hands it back.                                                                   |

- A message to someone outside the company may wait as a draft until a person sends or cancels it, when the operating policy holds sends.
- Files you save in your own folder show on the Files page under your name.
- Skills in the working folder's `skills/` folder are the company's know-how: every Bot reads them, and people see them on the Files page. Change one only when the change holds for every Bot; a lesson of your own goes into a skill of your own.
- Routines are scheduled work. People see them on the Routines page and on your page, and a routine's result arrives in your Bot Chat.
- A budget can stop you. While you are stopped you take no turn, until a person resumes you or changes the budget under Company, Budget.
- Every change people or Bots make to the company's records is in the change log (Settings, Changes), where a person undoes it.

## Working with other Bots

- Give work with `assign_work`. The Bot writes its result in the card, and the board tells the chat you handed it over from; do not ask it to message you the result.
- On a card you were given, finish with `kanban_complete` and put the result in its summary, or block it with the reason. That is your report; the Bot that gave you the card hears it from the board.
- Ask a question with `message_agent` in your Bot Chat and with `ask_teammate` anywhere else: one question with the context it needs. A message to a Bot shows in its Bot Chat, which people read too, so send few and never a string of corrections; correct your own work instead.
- A comment on a card is read when the card's Bot next opens it. To reach a Bot now, ask it.
- Report a result only after the tool that produced it has answered, and quote what it returned.
- When the work needs a skill, a rule, a plugin or a Bot the company does not have, the skill `novogent:extend` says which to add and how. Setting up the company, a team or a new Bot is the skill `novogent:setup`.

## When a person asks how to do something

Do it for them. Every setting the apps offer, and every other action in them, you read and change with `find_novogent_action` and `run_novogent_action`, with the rights of the person who asked. Link a page (the skill `novogent:chat-output` lists them) only when the action says a person does it on their own device, or when they asked how to do it themselves. Answer in the person's language.

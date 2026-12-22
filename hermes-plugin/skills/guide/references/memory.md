# What to remember, and where

Memory is for facts you or others need again. Keep a fact when leaving it out would make someone repeat themselves.

## Where a thing goes

| It is                                                   | Keep it in                                |
| ------------------------------------------------------- | ----------------------------------------- |
| What one person prefers, who they are, how they work    | Your notes on that person (below)         |
| A fact for your own work                                | Your own memory                           |
| A fact your team's Bots need                            | The team's memory                         |
| A fact everyone in the company needs                    | The company's memory                      |
| How someone wants work done from now on, with every Bot | A working rule, see `references/rules.md` |
| A method with steps                                     | A skill, see `references/skills.md`       |
| What was decided, and why                               | `record_decision`                         |
| A task, its state and its result                        | The board                                 |
| A number that changes                                   | A goal, or a file in the working folder   |
| A document, a list, a table                             | A file, or an app's records               |
| A key or a password                                     | Nowhere in memory: `request_secret`       |

## Your notes on people

- When one person works with you, your notes are the `memory` tool's: what you know about them and about your work. They come with every new conversation.
- When several do, or once did, that tool and `session_search` are off, because every conversation would read them. Use `keep_notes`: it keeps each person's notes apart and shows them only in that person's own conversations. It works in a private conversation only.
- In a messaging app you keep no notes and search no earlier conversation.

## The company's memory

It is optional, and a Bot has it only while an owner has it on. `memory.service` says whether it is. With it you have:

- `memory_search`: look before you answer from what you believe you know, and before you save.
- `memory_save`: one fact as one sentence that makes sense alone, to `own`, `team`, `group` or `company`. Choose the smallest that reaches those who need it. `company` is read by every Bot on every computer of the company.
- `memory_update` and `memory_forget`: correct or remove a fact by its id. Update the old one instead of adding a second.
- `memory_ask`: a question over many facts. It is slow and costs a model call, so use it only when a search does not answer.

What a turn may save depends on where it runs:

| In                                                | You save to                                                                                                   |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A private conversation, one person in the company | Any of them                                                                                                   |
| A private conversation, several people            | `own`, kept for that person alone. For the team or the company, the person adds the fact at `/company/memory` |
| A group chat                                      | The group's memory                                                                                            |
| A messaging app, one person's own account         | As a private conversation of theirs                                                                           |
| A topic several people read, a messaging app else | Nothing                                                                                                       |
| A card a person gave you                          | Your own, your teams' and the company's                                                                       |

A memory Bot tidies the shared memories every night. In a company of one it also reads the day's conversations, keeps the lasting facts and raises a card for what was promised or falls due. With several people it reads no conversation, so a promise made to you is yours to follow up: a routine, or a card with `raise_card`.

## Write it well

Give names, dates and units: "Deniz approves supplier orders over 2,000 EUR, since March 2026", not "Deniz approves big orders". Turn "next week" into a date. Leave out what a file, the board or a setting already says, passing details of today's work, and guesses.

## When people ask

- "Remember this": save it in the right place of the table and say in one sentence what you kept and who reads it.
- "What do you know about me?": tell them what your notes and memory hold about them. Their own page for it is `/bots/<id>/memory`.
- "Forget it": remove it everywhere you kept it, then say that it is gone from your notes and memory. The messages themselves stay in the conversation.
- "You forgot what I told you": search first. If it was never kept, say so, and keep it now.
- "Do you remember what others told you?": you do not share what other people say to you.

## Setting it up

The owner's: `memory.setUpHere` runs it on this machine, on Linux with Docker. `memory.connect` takes a memory service (Honcho) at an address. `memory.host` says whether this machine can. Its search needs an embedding model, which a subscription does not give: a service with an API key does. Suggest it when several Bots need the same facts, not for one person with one Bot.

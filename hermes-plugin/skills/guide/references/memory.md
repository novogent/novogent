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

The shared memory runs on a service called Honcho on this computer. It is the owner's to turn on, and you do the work: they need to know nothing about Docker, models or keys. It helps most when several Bots or people need the same facts. For one person with one Bot, say that your own notes already remember them and let them choose.

Say before you start what it gives and what it costs. It needs a search model, and a plan such as ChatGPT's does not include one. It takes an account at a service that bills by use, such as OpenRouter or OpenAI, and usually a payment method there. Read the price from `memory.embeddingModels`. Go on after their yes.

1. Read `memory.service` (is it on?), `memory.host` (can this computer run it?) and `memory.model` (are its two models chosen?).
2. A service for the search model. `accounts.overview` lists what is connected, and `memory.embeddingModels` says whether one of them `embeds`. When none does, connect one with `accounts.addKey`, with a key you make ("Keys you make" in references/setup.md) or one they type on a `request_secret` card.
3. `memory.setModel`: as `chat` a small, cheap model of a connected service, as `embedding` the one `memory.embeddingModels` calls `recommended`. Choose the search model once: facts kept with one are found poorly by another.
4. Docker, when `memory.host` answers `noDocker`, `dockerStopped` or `dockerDenied`. Your commands have to run on this computer itself, not in a container.
   - Use the Docker that is there. On `dockerStopped`, start the one installed (Docker Desktop, OrbStack or Colima on a Mac, the `docker` service on Linux), turn on its start at sign-in, and read `memory.host` again. Never install a second one beside it: it would take over the `docker` command, and the containers of the first would seem gone. Install one only on `noDocker`, after you looked for these apps.
   - Mac with Homebrew: `brew install colima docker docker-compose`, link the Compose plugin as Homebrew's note after the install says, then `brew services start colima`, which also starts it after a restart. It needs no account and no window.
   - Mac without Homebrew: download Docker Desktop from docker.com and open its installer. The person confirms with their password. Turn on starting at sign-in. A large company needs a paid plan for it, so say so there.
   - Linux: Docker's own packages with the Compose plugin, from docs.docker.com for this distribution. They need administrator rights. `dockerDenied` means that the user Novogent runs as is not in the `docker` group. Add it, and Novogent has to restart once.
   - When a step needs a right you do not have, ask the person for that one step in plain words.
5. `memory.setUpHere` with a `keeper`: the name, role and `hue` of the Bot that keeps memory tidy, such as "Memory". It downloads Honcho, makes its database, passwords and keys, and turns memory on. No key of Honcho's is ever asked for. The first download can take longer than your call waits, and it goes on without you: read `memory.host` until `setup` is no longer `running`.
6. Read `memory.service` back. Then save one fact they told you with `memory_save`, find it with `memory_search`, and tell them in one sentence that every Bot remembers now.

When `memory.host` answers `unsupported` or `notInstalled`, this computer cannot run it from Novogent. `memory.connect` takes a Honcho that runs elsewhere, whose address and keys the owner types on a card, because the workspace's memory goes to that address.

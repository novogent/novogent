# Product

Novogent is a system a person installs on their own computer or server to run a company with AI employees. The employees are **Bots**: each has a name, a face, a title, memory, tools, routines and a working environment, and the person works with them the way they would in a messaging app. Bots work in the background, hand work to each other and decide according to the company's goals; a person receives only what is really theirs to decide.

This page describes the product: who it serves, the layers a person sees and the principles that shape every feature. Architecture decisions live as records in the [decision catalog](../../.agents/README.md#decision-catalog).

## Who it is for

The owner of a one-person or small company, including someone who is not technical. Installation is one command; everything after that happens inside the app, mostly as a conversation with a Bot.

## Layers

A company has one server, one workspace and one main Bot. Its Bots can belong to different Hermes installations under [ADR-005](../../.agents/skills/novogent/decisions/005-self-hosted-installation-per-company.md). The owner connects additional installations in Settings, Server. Bots keep their identity when another installation uses the same profile name. Work that requires an unavailable machine waits for it.

| Layer   | What a person sees                                                                                                                                          |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bots    | A roster like a contact list, one chat and one page per Bot, an avatar whose motion shows the Bot's state, voice, content as cards, routines set up by chat |
| Company | Organization, context carried from goals to tasks, budgets and stopping, wake-ups, conflict-free task claiming, decisions, an audit record, templates       |
| Board   | Bots take work like teammates, comment on it and report blockers                                                                                            |

## Actors

- **The company owner** installs Novogent, gives Bots their work and receives the closed list of risks and the inputs only a person can give.
- **People on the team** work beside the Bots with the access the owner gives them.
- **Bots** are Hermes Agent profiles. They do the work, coordinate among themselves and escalate only what the company's operating policy reserves for a person.

## Principles that shape every feature

These principles shape every feature, and the ones agents meet most often are enforced in [AGENTS.md](../../AGENTS.md):

- Bots, not sessions: the main object is the Bot, and a Bot's main conversation is its one Bot Chat; a person can keep topics beside it.
- Work that was given is done: minimum verification is the default, and safety comes from records and easy undo.
- Ask less of the person: every feature is tested by whether it helped them hand work off or gave them one more thing to manage.
- State shows in the face, detail on request.
- The interface is Novogent's, the capability is Hermes's, in the order Hermes API, Hermes catalog plugin, Novogent's Hermes plugin, Novogent server, shared client code, platform code.
- The company server keeps the company records. Enrolled machines keep their local profiles, credentials and conversations. Owners can collect encrypted backups.
- A general core, companies through templates: nothing company-specific is written into Novogent.
- Native feel on every platform, the same day everywhere: a feature is not done until it passes on web, iOS and Android.
- Simple and elegant, with human words on main screens.

## Concepts and their Hermes counterparts

The [glossary](../glossary.md) gives the adopted English terms and links their implementation owners.

## Ideas

[Product ideas](ideas/README.md) holds proposals that are not yet part of the product. An idea there promises nothing until the maintainer accepts it.

## Status

The [feature status](../../README.md#feature-status) table in the repository README marks each capability and platform as done, in progress or planned, with what is not verified yet. The [workspace reference](../reference/workspace.md) lists what exists in the repository today.

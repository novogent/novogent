# Product

Novogent is a workspace people install on their own computer or server. They work with one or more **Bots** through chat. Each Bot has its own identity, memory, tools, routines and working environment. Bots can work in the background, hand tasks to each other and bring decisions to people.

This page describes the product: who it serves, the layers a person sees and the principles that shape every feature. Architecture decisions live as records in the [decision catalog](../../.agents/README.md#decision-catalog).

## Who it is for

One person can use a Bot for daily tasks, study or project work. A team can share the same tools to run a company. Every workspace offers the same capabilities under its access rules. A main Bot with no additional Bots, goals or routines is a complete setup.

On a fresh installation the owner names the main Bot. With a model, the owner can then pick a starting point or skip the choice. A choice suggests a menu and directs the main Bot's first question. It never sets an account type. The owner sees the first plan once and agrees to it before application. After that a request is the agreement, and Bots ask only for critical matters: the policy's closed list, a loss nobody can undo, and their own ideas that cost money or open access. The templates remain available later.

Each person's menu follows them across devices in this workspace. Chats stays first. For you, Board, Routines and Files are the standard pins. More holds unpinned pages, apps and views as well as pins that do not fit. The workspace logo opens the account and quick settings, including the workspace list on desktop when there is more than one. Settings stays on the rail. On web and desktop a person drags pages and groups on the menu itself, including out of More and back into it, and each drop is saved with an undo. Edit menu, which also names, adds and removes groups, opens from More, from the account's Appearance group in Settings or from search. A person can ask a Bot to change their menu, and can undo the latest save. Hiding an item leaves its permissions and data intact.

## Layers

A server can host multiple workspaces. Each has its own address, database, accounts, files and main Bot. The implementation uses `company` for this boundary. Its Bots can belong to different Hermes installations under [ADR-005](../../.agents/skills/novogent/decisions/005-self-hosted-installation-per-company.md). The owner connects additional installations in Settings, Server. Bots keep their identity when another installation uses the same profile name. Work that requires an unavailable machine waits for it.

| Layer     | What a person sees                                                                                                                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bots      | A roster like a contact list, one chat and one page per Bot, an avatar whose motion shows the Bot's state, voice, content as cards, routines set up by chat                                           |
| Workspace | Organization, context carried from goals to tasks, budgets and stopping, wake-ups, conflict-free task claiming, decisions, working rules, reports, the company's own apps, an audit record, templates |
| Board     | Bots take work like teammates, comment on it and report blockers                                                                                                                                      |

## Actors

- **The company owner** installs Novogent, gives Bots their work and receives the closed list of risks and the inputs only a person can give.
- **People on the team** work beside the Bots with the access the owner gives them: for each Bot, whether they talk with it, bring it into a shared conversation, give it work or manage it. An account alone opens no Bot, and a title, a place in the chart or being the main Bot gives no right. When access ends, the person's open chat closes, their waiting messages are taken back and the work they gave the Bot is parked. A Bot several people use keeps what each told it apart, in its chats and in what it remembers: it keeps notes for each person, which only that person's own conversations read. This covers what Novogent opens and what it hands the Bot, not commands: a Bot that runs commands on the server itself can be asked to read anything the server's user can, other people's chats and notes included. Give such a Bot a container or a sandbox to work in, on its Computer page, before more people use it ([ADR-029](../../.agents/skills/novogent/decisions/029-access-to-each-bot-per-person.md)).
- **Bots** are Hermes Agent profiles. They do the work, coordinate among themselves and escalate only what the company's operating policy reserves for a person. They work on the workspace's computers. In the desktop app a person can also let a Bot work on their own computer: the app asks once for each Bot, only messages sent from that app in a conversation of their own count, and an owner can turn this off for the workspace ([ADR-031](../../.agents/skills/novogent/decisions/031-a-bot-on-the-persons-computer.md)).

## Principles that shape every feature

These principles shape every feature, and the ones agents meet most often are enforced in [AGENTS.md](../../AGENTS.md):

- Bots, not sessions: the main object is the Bot, and each person has one main conversation with a Bot, which nobody else reads, and can keep topics beside it.
- Work that was given is done: minimum verification is the default, and safety comes from records and easy undo.
- Ask less of the person: every feature is tested by whether it helped them hand work off or gave them one more thing to manage.
- State shows in the face, detail on request.
- The interface is Novogent's, the capability is Hermes's, in the order Hermes API, Hermes catalog plugin, Novogent's Hermes plugin, Novogent server, shared client code, platform code.
- The company server keeps the company records. Enrolled machines keep their local profiles, credentials and conversations. Owners can collect encrypted backups.
- Templates adapt the shared features to the work each person or team wants to do.
- Native feel on every platform, the same day everywhere: a feature is not done until it passes on web, iOS and Android. While the phone app is being built, web and desktop come first and the missing phone half is named as a gap.
- Simple and elegant, with human words on main screens.

## Concepts and their Hermes counterparts

The [glossary](../glossary.md) gives the adopted English terms and links their implementation owners.

## Ideas

[Product ideas](ideas/README.md) holds proposals that are not yet part of the product. An idea there promises nothing until the maintainer accepts it.

## Status

[Features](features.md) describes what the product does, area by area. The [feature status](feature-status.md) table marks each capability and platform as done, in progress or planned, with what is not verified yet. The [workspace reference](../reference/workspace.md) lists what exists in the repository today.

# ADR-008: A Bot is a Hermes profile with one Bot Chat

> Status: Accepted
> Date: 2026-12-20
> Basis: Bots run on Hermes Bot Mode, each with one main chat and the topics a person opens beside it.
> Evidence: Source review; contract check against Hermes 0.23.4

## Context

Novogent's main object is the Bot, not the session. Hermes Bot Mode already makes every profile a Bot with one persistent chat, an avatar, routines and messaging between Bots. A second Novogent model of Bots or chats would diverge from what Hermes and its other clients show. A person also needs to keep separate pieces of work with one Bot apart, which one chat cannot do; Hermes keeps any number of sessions per profile with their own titles, pins and archive state.

## Decision

- Bind one opaque company Bot ID to one verified installation and one profile. Enforce uniqueness for the active pair. Resolve it before entering Hermes and validate the raw profile name before command execution. A home-qualified name addresses the profile, never a global company record.
- Each home may expose `default`. Exactly one binding is the company main Bot. Enrollment cannot replace it. A display change preserves the ID. Accept a profile rename only with proof of continuity. Retire a deleted binding, preserve historical references, and issue a new ID on name reuse or import. Restore an ID only after verifying the original binding and excluding concurrent ownership. A Bot deleted in Novogent keeps its profile for 30 days and returns under its ID by the proof of that profile; a new Bot that asks for its profile name meanwhile gets a numbered one ([ADR-024](024-company-layer-on-hermes.md)).
- A Bot made by chat starts on a placeholder profile name and takes the one that goes with its name once it has named itself. Novogent renames the profile through Hermes while the Bot is at rest, never during its turn. The ID, the chats and the addresses stay. A Bot keeps the placeholder while a webhook address, an open card or a group seat carries it, because Hermes's rename leaves those behind.
- Scope topics, events, requests, caches, links, and files by company and Bot. Scope rooms, jobs, and cards by their owning installation. Never resolve a missing or ambiguous target by selecting another machine.
- A Bot's conversation is the profile's one session titled exactly `Bot Chat`. The title is the identity: it is found by exact title through `session.list` on every open, and created through `session.create` only when none exists.
- A session id is never stored or returned as a Bot's identity. A runtime session id is used only for the current connection's submits, interrupts and events.
- Beside the Bot Chat a person can open **topics**: other sessions of the same profile from a person's source (`local`, `cli`, `tui`, `desktop`, `gui`), never titled `Bot Chat`. A topic's id is its stored session id, which Hermes keeps through compression and resets; it names a conversation, not the Bot. Topics are listed from both of Hermes's listings (the live one and the stored one, which holds the topics closed by their last viewer or left unrestored by a restart), and their title, pin and archive state are Hermes's own session metadata (`session.mutate` `rename`, `sidebar`, `archive`). Hermes keeps titles unique in a profile and hands a taken one to its newest writer, so Novogent numbers a title another conversation has, and refuses one a main chat is found by.
- The Bot Chat is one person's. Everyone else who may talk with the Bot has a main conversation of their own, a session Hermes finds by the title `Private chat <16 hex digits>`, made from the Bot and the account so that two first opens get one session. Whose each session is, Novogent records ([ADR-029](029-access-to-each-bot-per-person.md)).
- Opening the Bot Chat or a topic takes the `message` right on the Bot ([ADR-029](029-access-to-each-bot-per-person.md)). A Bot shared by two people is still one profile.
- Routine runs, messaging chats, group seats and tool runs are never topics; an id that is not one of the Bot's topics is refused before it is opened, renamed or archived.
- A Bot's name and avatar come from the profile (`display_name`, `profiles.get_asset`); its title and colour are kept beside it ([data](../references/data.md)).
- Routines, group chats and Bot-to-Bot messages are Hermes's (cron, `groups.*`, `message_agent`); Novogent shows them and does not reimplement them. `message_agent` exists only in the Bot Chat, so a message from another Bot always lands there.

## Alternatives and consequences

| Option                                    | Benefit                                                                   | Cost or reason not selected                                                |
| ----------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Profile plus Bot Chat by title (selected) | Same Bot and chat as every Hermes client; survives restarts and archives. | A lookup on every open; a race with other clients before the title is set. |
| Novogent stores the session id per Bot    | One request fewer.                                                        | Breaks when Hermes retires or compacts the chat; diverges from Bot Mode.   |
| One Novogent session per conversation     | Familiar chat lists.                                                      | Contradicts "Bots, not sessions"; Bot-to-Bot messages go to the Bot Chat.  |
| Topics as Novogent records                | A topic list Novogent controls.                                           | A second copy of what Hermes's session list, titles and archive hold.      |

## Implementation and evidence

[BotDirectory](../../../../packages/api/src/company/bindings.ts) binds a company Bot ID to an installation and a verified profile. [Identity resolution](../../../../packages/api/src/company/identity.ts) uses the binding interval for historical messages. Two installations can both have an `ada` profile and a `Bot Chat`.

[connection.ts](../../../../packages/hermes/src/connection.ts) defines `BOT_CHAT_TITLE`, validates the profile name, finds the chat with `session.list` (exact match, hidden chats included) and creates it with `session.create`. The [API schema](../../../../packages/api/src/schemas/bots.ts) validates the opaque `botId` separately from the local `profileName`. [hub.ts](../../../../packages/hermes/src/hub.ts) lists Bots through `profiles.list`. The shared gateway writes the title of a titled `session.create` in the same locked step that creates the session, so a new Bot Chat is found by title before its first message and concurrent creators from any client converge on it. The contract script checks that a reopen finds the same stored Bot Chat, and that two clients opening a new profile's Bot Chat at once get one Bot Chat, found by title before its first message. [chats.ts](../../../../packages/hermes/src/chats.ts) owns what a topic is (`isTopicRow`, `topicTitle`); `BotConnection` opens a chat with `open(topic)`, tells events apart with `belongsTo(event, topic)` and lists, creates, renames, pins and archives topics. The [topics router](../../../../packages/api/src/routers/topics.ts) exposes them, and every chat procedure of the bots router takes an optional `topic`.

## Verification

The contract check opens a Bot Chat, sends a prompt, closes the connection and requires the same stored Bot Chat on reopen. It starts a topic, requires it to open under its own id, answer apart from the Bot Chat and keep its message out of the Bot Chat's history, refuses the title `Bot Chat` for it, and renames, pins, archives and brings it back. Reject malformed or unknown company IDs at the API boundary and invalid local names before attach. Verify distinct chat history for two same-named profiles. Delete and recreate one in a disposable fixture and verify an old link cannot reach the replacement. No table, response or log carries a session id as a Bot's identity.

## Revisit conditions

Revisit if Hermes changes how Bot Mode identifies the canonical chat (for example a flag instead of the title), stops treating profiles as Bots, or lets `message_agent` run outside the Bot Chat.

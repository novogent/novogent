# ADR-029: Each person is given each Bot by an owner

> Status: Accepted
> Date: 2026-12-21
> Basis: A company reserves some Bots for some people, two people use one Bot without reading each other's conversations, and a workspace of one person works without setting anything up. Plan `whp0uduc`.
> Evidence: Source review; API tests against a real database without Hermes

## Context

A Bot holds conversations, files, memory, connected accounts and work. Membership of a workspace says only that a person may sign in ([ADR-023](023-invite-only-accounts-with-a-first-superadmin.md)); titles and reporting lines describe the company and are edited as such ([ADR-024](024-company-layer-on-hermes.md)). Neither can decide who opens a Bot. Hermes has no notion of a company's people, so the decision is Novogent's (rung 4, the Novogent server; no Hermes API or catalog plugin holds it).

## Decision

- **Four rights.** An owner gives a person rights on one Bot: `message` (their own conversation with it, its screen and calls), `share` (bring it into a conversation with other people), `assign` (give it tasks and routines) and `manage` (change its settings). No right implies another. Any right makes the Bot visible; without one the Bot does not exist for that person. A missing row is no access, and membership, a title, a reporting line or a choice of primary Bot grants nothing.
- **Owners.** An owner always holds `manage` on every Bot, so a Bot nobody was given stays reachable. That opens no conversation: an owner reads only the chats they take part in. An owner who wants to talk with a Bot gives themselves `message`, which the change log shows.
- **Who changes access.** Only an owner signed in on their own device, never a Bot acting for one. A change names the rights the owner saw, and is refused when they changed since. Every change is an entry in the change log with its undo; the undo checks the account and the Bot again.
- **Invitations.** An owner picks the rights on each Bot when inviting somebody. The account gets them once, in the transaction that records it on the invitation, if the inviter is still an owner and the Bot still stands; anything else is left out for an owner to set later. The page an invitation opens names no Bot.
- **The Bot a home opens on.** A person chooses one among the Bots they may talk to; without a choice it is the company's main Bot, or the only one they have, and with several the home asks. The choice gives no right, changes nobody else's home and is forgotten when `message` on that Bot is taken away.
- **A company of one.** While the only account is an owner's, it receives every right on each Bot nobody has decided on yet, recorded as the server's change. A Bot whose access the owner ever changed is left alone. Once a second account exists nothing is given by itself.
- **Links between Bots.** Whether one Bot may write to another is a right of its own, kept as one row per direction. The way back needs its own row, and a reporting line gives none. An owner changes a link under the same rules as a person's access. In a company of one, a new Bot starts linked both ways with the Bots already there, as parts of the change that gave the owner the Bot; in a company of several people it starts with no link.
- **One decision for every call.** Every registered procedure has a policy in one table typed to the router, so a new procedure does not compile without one, and one that slips through answers nobody. The shared builder applies the policy before the input is validated and before any handler, for a person, a Bot and a procedure called by another. The account and its rights are read from the database for each call, because a socket outlives the sign-in that opened it.
- **What a refusal says.** A Bot the caller does not see answers `NOT_FOUND` with the words of a Bot that never existed. A visible Bot without the needed right answers `FORBIDDEN`. A name that is not a company Bot ID, a missing Bot, an account that is gone and a Bot whose binding or home is retired are refused.
- **Lists.** Where Bots are in the stored records rather than the input, the handler filters before it sorts, pages, counts or adds up, so a count does not reveal what is hidden. A card belongs to its Bot's `assign`; a card no Bot holds is everyone's, so work is never lost. A total is the sum of what the reader sees.
- **A Bot's own calls.** A Bot acts with the rights of the person whose message started its turn, while that person may still talk with it. A turn nobody asked for reaches only the Bot itself.
- **The working folder.** Every Bot on a server writes to one folder, and nothing in it says whose conversation a file came from, so only an owner browses it. Others open a file through the chat that handed it over.

## Alternatives and consequences

| Option                                    | Benefit                                                               | Cost or reason not selected                                                                            |
| ----------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Four rights per person and Bot (selected) | Each need of a team has one switch; a list of rows an owner can read. | An owner sets each pair; department rules and temporary access are not covered.                        |
| Roles (viewer, user, manager)             | One choice per person.                                                | Giving work without opening the chat, or managing without reading, needs a role for every combination. |
| Access from reporting lines               | Nothing to set.                                                       | Moving a box in the chart would open private conversations.                                            |
| Owners read everything                    | No lock-out question.                                                 | Nobody could talk with a Bot privately.                                                                |
| A check inside each handler               | No shared machinery.                                                  | One forgotten check opens a Bot, and nothing would notice.                                             |

## Implementation and evidence

[bot-access.ts](../../../../packages/auth/src/bot-access.ts) is the one writer of the `bot_access`, `bot_link` and `primary_bot` tables ([schema](../../../../packages/db/src/schema/access.ts)). [access.ts](../../../../packages/api/src/access/access.ts) answers what a caller may do, [policies.ts](../../../../packages/api/src/access/policies.ts) classifies every procedure, [enforce.ts](../../../../packages/api/src/access/enforce.ts) applies it from the shared builder and [filters.ts](../../../../packages/api/src/access/filters.ts) narrows the records that hold several Bots. An owner reads and changes access and links in Organization, from the person's or the Bot's end ([bot-access.tsx](../../../../apps/web/src/components/company/bot-access.tsx)).

Paths that do not pass the router ask the same owner:

| Path                               | Decided by                                                                                                                               |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `live.watch` over `/rpc/socket`    | `rosterFor` and `groupsFor`, read again for each event and each change of access                                                         |
| `/screen/<bot>` and `/voice/<bot>` | `message` on opening, on each change of access and with the session check ([media-relay.ts](../../../../apps/server/src/media-relay.ts)) |
| `/bot-images/<bot>`                | Any right on the Bot ([bot-image.ts](../../../../packages/api/src/bot-image.ts))                                                         |
| `/files/raw`                       | Owner ([raw.ts](../../../../packages/api/src/files/raw.ts))                                                                              |
| Push notes                         | `hearsOf`, read as the note leaves ([notifier.ts](../../../../packages/api/src/push/notifier.ts))                                        |
| The plugin's `run_novogent_action` | The same policy, with the Bot as the caller ([bot-calls.ts](../../../../packages/api/src/bot-calls.ts))                                  |

Conversations are not yet separate per person: whoever holds `message` on a Bot reads its Bot Chat and topics. The plugin's own tools, Hermes's `message_agent`, scheduled runs and shared Bot memory do not ask for a person's right yet, and no message between Bots is checked against a link yet. The tasks of the plan close each of these.

## Verification

[access.test.ts](../../../../packages/api/src/access/access.test.ts) requires a policy for every registered procedure and refuses one without; requires each policy's Bot field in the procedure's input; shows each right alone; sends to an unassigned Bot and finds the refusal of an unknown one with nothing asked of Hermes; takes an owner's flag and an account away under an open session; and runs a Bot for a person and for nobody. [grants.test.ts](../../../../packages/api/src/access/grants.test.ts) covers a company of one, the second account that ends it, a refused edit over a newer one and an undo that touches one grant, and the same for a link in one direction. [organization.spec.ts](../../../../tooling/e2e/specs/smoke/organization.spec.ts) gives and links Bots from both ends in the browser, and takes one away from a member. [sign-up.test.ts](../../../../packages/api/src/sign-up.test.ts) races two sign-ups for one invitation's Bots and uses invitations whose Bot or inviter is gone; [invitations.spec.ts](../../../../tooling/e2e/specs/smoke/invitations.spec.ts) follows a member from the invitation to a chosen home Bot and through losing it. Each path of the table above has a denial test beside its owner: [for-caller.test.ts](../../../../packages/api/src/live/for-caller.test.ts), [media-relay.test.ts](../../../../apps/server/src/media-relay.test.ts), [raw.test.ts](../../../../packages/api/src/files/raw.test.ts), [notifier.test.ts](../../../../packages/api/src/push/notifier.test.ts) and [bot-calls.test.ts](../../../../packages/api/src/bot-calls.test.ts).

## Revisit conditions

Revisit when a company needs rules for groups of people, access that ends by itself, a choice per tool, or when Hermes carries the person of a turn to its tools and sessions.

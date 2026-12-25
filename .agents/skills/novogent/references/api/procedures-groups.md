# API procedures: groups and shared conversations

The [API architecture](architecture.md) holds the builders these procedures name, the error contract and the server mount.

| Procedure | Builder | Input | Output | Owner it calls |
| --- | --- | --- | --- | --- |
| `groups.eligibility` | protected | none | unavailable and unsupported Bot ids for group membership | [groups](../../../../../packages/api/src/routers/groups.ts) |
| `groups.get` / `.create` / `.history` / `.events` | protected | room, new room details or history cursor | room details, new id, history or live events | [groups](../../../../../packages/api/src/routers/groups.ts) |
| `groups.send` / `.stop` / `.continue` / `.approve` / `.retry` | protected | room and message, discussion, approval or retry id | sequence or acknowledgement | [groups](../../../../../packages/api/src/routers/groups.ts) |

A message of `groups.send` that names readers (`@Deniz`) tells each of them. One that names readers and no Bot is kept beside Hermes's log, because a room takes no message that asks nobody; it starts no turn, carries no files, and goes to the Bots in front of the next message that asks one ([group-lines.ts](../../../../../packages/api/src/company/group-lines.ts)).

| Procedure | Builder | Input | Output | Owner it calls |
| --- | --- | --- | --- | --- |
| `groups.attach` / `.file` | signed-in, protected (`file`) | room, `id` of the message to come, `file` (15 MB) / room, `messageId`, `fileId` | the file `groups.send` takes in `files` (8 a message, 25 MB together) / its bytes, for whoever takes part; `PRECONDITION_FAILED` for a group with a Bot on another computer | [groups](../../../../../packages/api/src/routers/groups.ts) |
| `groups.setBots` | protected | room and `botIds`, exactly the 2 to 6 it has from now on | acknowledgement; a new Bot reads the last 24 messages at most. 409 when nothing changed: `GROUP_BUSY`, `GROUP_CHANGED`, `GROUP_LEAD`, `GROUP_ELSEWHERE`, `GROUP_FILES` (a file lies among those messages) or `PERSON_NOT_ALLOWED` | [room-members.ts](../../../../../packages/api/src/company/room-members.ts) |
| `groups.rename` / `.setup` | protected | room and new name or configuration | acknowledgement | [groups](../../../../../packages/api/src/routers/groups.ts) |
| `groups.notes` / `.saveNotes` / `.undoNotes` | protected; `.notes` and `.saveNotes` also for a Bot in its own turn in the group (policy `seat`) | room; for a write the `version` it was written on, `text` (4,096 bytes in Hermes) | the text with its version, size and last change; `CONFLICT` once somebody else changed it, `PAYLOAD_TOO_LARGE` | [group notes](../../../../../packages/api/src/routers/group-notes.ts) |
| `groups.hold` / `.release` | protected | room, `botId`, `hold` (`stop`, `skip`, `quiet`; `.release` takes no `stop`) | acknowledgement; `TURN_MOVED` (409) for a stop of a Bot that runs no turn or a skip of one that does, `PRECONDITION_FAILED` for a Bot on another computer. The status names the holds, and the conversation says a stop once Hermes ended the turn | [group-turns](../../../../../packages/api/src/routers/group-turns.ts) |
| `groups.tell` | signed-in | room, `botId`, message id, `text`, the readers' `audience` | the message's place; the Bot's running turn reads it at its next step. `TURN_MOVED` when the turn no longer took it, and nothing is kept | [group-turns](../../../../../packages/api/src/routers/group-turns.ts) |
| `groups.remove` | protected | room | removal receipt, only while a person asks: whoever started the group, or an owner too once one of its Bots is gone; `FORBIDDEN` for another person in it, `NOT_FOUND` for anyone else | [groups](../../../../../packages/api/src/routers/groups.ts) |
| `shared.people` | protected | Bots | the people who may be brought into a conversation with all of them | [shared](../../../../../packages/api/src/routers/shared.ts) |
| `shared.addable` / `.add` | signed-in | group or shared topic; `.add` the people | the people its host may still add / adds them, who read all of it; `FORBIDDEN` for anyone but the host, `PERSON_NOT_ALLOWED` for somebody without `share` on every Bot that was ever in it | [shared](../../../../../packages/api/src/routers/shared.ts) |
| `shared.remove` | signed-in | group or shared topic, person | takes a person out, or leaves it | [shared](../../../../../packages/api/src/routers/shared.ts) |

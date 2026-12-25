# API procedures: a Bot's mail address

The [API architecture](architecture.md) holds the builders these procedures name, the error contract and the server mount. [ADR-029](../../decisions/029-access-to-each-bot-per-person.md) ("Mail to a Bot's address") decides whose mail starts work, and the [mailbox routes](../hermes/mail-address.md) read and send it. `MailDesk` is [desk.ts](../../../../../packages/api/src/mail/desk.ts).

| Procedure | Builder | Input | Output | Owner it calls |
| --- | --- | --- | --- | --- |
| `mail.address` | protected, `see` on the Bot | `botId` | `{ address, lookedAt, trouble, mine }`, for an owner also `mailbox`; `trouble` is why the mailbox could not be read (`signIn`, `unreachable`, `channel` while Hermes's email channel reads it, `missing`) and `mine` the caller's confirmed addresses | `MailDesk.box` |
| `mail.setUp` / `.turnOff` | superadmin | `botId`, `mailbox`, `password` (secret), `imap`, `smtp`, `address` when people write to another one / `botId` | `{ ok }` after a sign-in to both servers, or `MAIL_REFUSED`, which leaves an address in use as it was, with a trouble, `receiver` (no sender could be told from a forger yet) or `taken` / `{ ok }` | `setUpMailbox`, `clearMailbox` |
| `mail.others` / `.deleteOther` / `.addSender` | signed-in owner, never a Bot | `botId` / with `id` / with `id` and `userId` | the mails that started nothing with `reason`, newest first / `{ moved }`, false where the mailbox has no bin / `{ ok }`, a link mailed to the sender for that person to open, or `LINK_REFUSED` | `MailDesk` |
| `mail.mine` / `.addMine` / `.removeMine` / `.confirm` | signed-in, never a Bot | none / `address` / `address` / the link's `key` | the caller's addresses with `confirmed` / `{ ok }` or `LINK_REFUSED` (`noMailbox`, `tooMany`, `taken`, `unsent`) / `{ ok }` / `{ address }`, `LINK_EXPIRED` (410) for a link of another account too | `MailDesk` |
| `mail.notices` / `.seeNotice` | signed-in, never a Bot | none / `id` | mails in the caller's name that started nothing or whose answer did not go, with `what` and the topic / `{ ok }` | `MailDesk` |

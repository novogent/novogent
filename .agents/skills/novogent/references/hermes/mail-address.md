# The mailbox behind a Bot's mail address

`dashboard/mail_routes.py` in Novogent's Hermes plugin reads and answers it; [mail-address.ts](../../../../../packages/hermes/src/mail-address.ts) calls the routes, and [desk.ts](../../../../../packages/api/src/mail/desk.ts) on the server decides whose mail becomes work ([ADR-029](../../decisions/029-access-to-each-bot-per-person.md)).

## Why it is rung 3

Hermes's email channel (rung 1) keeps one conversation for each sender, knows no account of the company, drops what it does not take without a trace and reads a forwarded mail as the sender's words. The routes reuse that channel's connection, its check of senders and its rules for automated mail.

## The account

The mailbox's sign-in is Hermes's own `EMAIL_*` settings in the Bot's profile, with the email channel written as off. An explicit off wins over the settings, so Hermes does not start the channel. While the channel is on, every route answers `channel`, because both would answer the same mail.

## Routes

Every one takes `profile` and answers `trouble`: null, `signIn`, `unreachable`, `channel` or `missing`.

- `POST /mail/learn` (`mailbox`, `password`, `imap`, `smtp`) runs before the account is saved, so a refused one changes nothing. It signs in both ways and finds the name the mailbox's server signs its checks of senders with (`receiver`), or null while no mail in the mailbox shows it.
- `POST /mail/look` (`address`, `receiver`, `validity` and `after`, the mailbox's numbering and the last mail looked at) gives the heads of at most 25 newer mails to that address, each with `automated` and `proven`, and `more` when newer ones wait, so the server looks again at once. A mail that cannot be read is left out and holds up none behind it. A proven mail also names the address in its one To or Cc line, covered by every signature it bears, or comes straight from the sender's own mailbox (an aligned SPF pass whose envelope names no other one), because anybody who got a signed mail can send the same one on. It is at most 60 days old and has one Message-ID. Without `after` it only says where the mailbox stands, so older mail is never worked on.
- `POST /mail/take` (`uid`, `receiver`, `sender`) checks one mail again and gives what the person wrote apart from what they forwarded. Its files go into Hermes's document cache.
- `POST /mail/send` sends one plain-text mail to one address in its thread. An error after the mail was handed over leaves open whether it went, so nobody repeats the call.
- `POST /mail/delete` moves one mail to the mailbox's own bin and says whether there was one.

Nothing is marked as read.

# The notes of a Google Meet call

`meetings.py` and `dashboard/meeting_routes.py` in Novogent's Hermes plugin run one call; [meetings.ts](../../../../../packages/hermes/src/meetings.ts) starts it and calls the routes, and [meetings.ts](../../../../../packages/api/src/company/meetings.ts) on the server follows it and keeps what comes of it ([ADR-024](../../decisions/024-company-layer-on-hermes.md)).

## Which rungs

Hermes's official plugin `google-meet` (rung 2) joins a call in a browser of its own and reads Google's captions. It tells nobody in the call and has no way to write in the chat. So `meetings.py` (rung 3) runs that plugin's bot and holds it: no caption is read until the notice is seen in the call's chat, and the Bot leaves when the notice cannot be sent.

`PARTS` in `meetings.py` lists what the hold needs of the plugin's bot. A version without one of them answers `unfit`, and no call is joined. Look at that list after every update of the plugin.

## The command

The server starts `hermes -p <profile> novogent-meeting run <id>` as a process of its own, with the link, the guest name, the notice and the language on stdin. `hermes -p <profile> novogent-meeting check` prints whether the profile can take notes: `ready`, `missing` (a set-up brings it) or `unfit`. The set-up is Hermes's own `plugins install google-meet --enable --yes-deps` and `meet install`, which fetches the browser.

`meet_join`, `meet_say` and the same work through a command line are refused to Bots, because they would join without the notice.

## Routes

Every one is a `POST` under `/meetings` and takes `profile`.

- `state` and `leave` (`meeting`) give `starting`, `waiting`, `joined`, `noting`, `ended` with its reason, or `gone`. `leave` before the process began keeps it from joining.
- `words` (`meeting`, `after`) gives the words from that line on in parts, and `forget` deletes the call's folder. It leaves the mark of a call that was left before its process began, or that process would join after all.
- `sweep` deletes the calls nobody fetched for 30 days. The server asks every Bot's computer once a day.
- `write` (`job`, `language`, `words`) has the Bot's own model service write the notes, `written` gives them, `drop` ends or forgets the job.
- `upcoming` (`alias`) reads the calls of the next day from one connected Google calendar with Hermes's read-only connector call.

## Traps

- Meet may turn away a server in a data center, and a host has to let a guest in. Both end the call with their own reason.
- Somebody who joins later does not see earlier chat messages. The name the Bot shows in the call says what it does.
- The Bot's computer keeps the words until the server fetched them, and at most 30 days.
- A restart of the Novogent service ends a call.

# API procedures: the notes of a call

The [API architecture](architecture.md) holds the builders these procedures name, the error contract and the server mount. [ADR-024](../../decisions/024-company-layer-on-hermes.md) ("Notes of a call") says what is kept and for whom, and the [plugin's routes](../hermes/meetings.md) run the call. The owner of every procedure is [meetings.ts](../../../../../packages/api/src/company/meetings.ts).

All of them are signed-in procedures, so no Bot calls one. A call of somebody else answers `NOT_FOUND`.

| Procedure | Right | Input | Output |
| --- | --- | --- | --- |
| `meetings.page` | `see` on the Bot | `botId` | `ready` (`ready`, `missing`, `settingUp`, `failed`, `unfit`, `away`), `setsUp`, `starts` and the caller's own calls with the Bot |
| `meetings.card` | `see` | `botId` | the caller's newest call with the Bot until `seen`, or null |
| `meetings.setUp` | owner | `botId` | `{ ok }`; `page` tells how it goes |
| `meetings.upcoming` | `assign` | `botId` | `connected` and the Google Meet calls of the next 24 hours, from a calendar that is the caller's own |
| `meetings.start` | `assign` | `botId`, `link`, `title`, `language` | `{ id, refused }`; `refused` is `link`, `busy` (one call at a time in the company), `held` or `notReady` |
| `meetings.leave` / `.seen` | the caller's call | `id` | `{ ok }` |
| `meetings.get` | the caller's call | `id` | the call with `summary`, `decisions`, `tasks` (`here` says whether a person of the workspace has that name) and `words` with `forgetAt`, null once they are gone |
| `meetings.write` | the caller's call, `assign` | `id` | `{ ok }`; writes the notes that failed while the words are kept |
| `meetings.addTasks` | the caller's call | `id`, `tasks` (places) | `{ ok }`; one card for each, on nobody, and never a second one |
| `meetings.forgetWords` / `.delete` | the caller's call | `id` | `{ ok }` |

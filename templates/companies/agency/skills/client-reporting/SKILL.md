---
name: client-reporting
description: "Writing a client's weekly report from the records: what changed, what it means and what comes next. Use for any client report or when a client asks how things are going."
---

# Client reporting

A report is `reports/clients/<client-id>/<day>.md`.

## Numbers, from the command

- Ads: `node company/bin/records.mjs report ads-pace --drift 0` lists every campaign against its budget; `node company/bin/records.mjs list ads` has each day.
- Search: `node company/bin/records.mjs list rankings --where client=<client-id>`.
- Content and posts: `node company/bin/records.mjs list content --where client=<client-id>`.
- Projects: `node company/bin/records.mjs list milestones`.

## Shape

1. One sentence: the week in the number this client cares about.
2. What we did, three to five lines, each with its result.
3. What we change next week, and who does it.
4. What we need from the client, if anything, with a day.

Never round a bad number into a good one; name the cause and the fix. Publish the summary of all clients with `publish_report` so the agency's people read it under Reports.

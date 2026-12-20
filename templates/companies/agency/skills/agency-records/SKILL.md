---
name: agency-records
description: "Where the agency keeps its facts and the records command that reads and adds them. Use before reading or writing any client, lead, time, campaign, search, content, project or invoice record."
---

# Agency records

Every fact the agency keeps is a record under `records/` in the working folder. Never keep one only in a chat.

## How records work

- A record is one JSON line in `records/<dataset>/<day>.jsonl`. A line is never edited or removed.
- Most datasets hold things with an `id`: the newest line of an id is how that thing stands. `time`, `ads` and `rankings` are logs: every line counts.
- `company/records.json` names every dataset, its fields, the reports and the goal numbers.

## The command

Run it from the working folder: `node company/bin/records.mjs help` lists what this company keeps.

| To                           | Run                                                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| See the clients              | `node company/bin/records.mjs list clients`                                                                                                 |
| See one client's content     | `node company/bin/records.mjs list content --where client=<client-id>`                                                                      |
| Change one thing of a record | `node company/bin/records.mjs set leads <id> '{"stage":"offer","nextOn":"YYYY-MM-DD"}'`                                                     |
| Log time                     | `node company/bin/records.mjs add time '{"who":"<your-id>","client":"<client-id>","role":"design","hours":2,"billable":true,"note":"..."}'` |
| Refresh the goal numbers     | `node company/bin/records.mjs goals`                                                                                                        |

A record the command refuses misses a field or names an unknown value; read its message and try again.

## Rules

- Log your own billable time the same day, one line per task. Roles are the ids in `node company/bin/records.mjs list rates`.
- A client id is the one in `clients`; never invent a second spelling.
- No personal data in a record: a contact is a role and a channel, never a name, phone number or email address.

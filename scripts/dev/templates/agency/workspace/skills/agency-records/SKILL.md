---
name: agency-records
description: "Northlight Studio's record store and the agency command: where every record lives, how to read and add one. Use before reading or writing any client, lead, time, ads, SEO, content, social, delivery or invoice record."
---

# Agency records

Every fact the agency keeps is a record under `records/` in the working folder. Never keep a fact only in a chat.

## Layout

- Daily datasets: `records/<dataset>/<day>.jsonl`, one JSON object per line, for `leads`, `time`, `ads`, `seo`, `content` and `social`. A line is never edited; a change is a new line with the same `id`, and the newest line is the record's state. The day is the file's name and is never a field.
- One file per thing: `records/clients/<client>.json`, `records/delivery/projects/<project>.json`, `records/invoices/<month>/<client>.json`, `records/rates.json`, `records/ads/campaigns.json`.

## The command

Run it from the working folder: `node company/bin/agency.mjs <command>`. `help` lists every command.

| To                            | Run                                                                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| See the clients               | `node company/bin/agency.mjs clients`                                                                                                                                          |
| Add a record to today's file  | `node company/bin/agency.mjs add leads '{"id":"L-0420","company":"...","source":"referral","service":"seo","stage":"new","owner":"sales","next":"...","nextOn":"YYYY-MM-DD"}'` |
| Log time                      | `node company/bin/agency.mjs add time '{"who":"dev","client":"atlas-logistics","project":"customer-portal","role":"development","hours":2,"billable":true,"note":"..."}'`      |
| Mark a project milestone done | `node company/bin/agency.mjs delivery done --project customer-portal --milestone "Beta to the client"`                                                                         |
| Refresh the goal numbers      | `node company/bin/agency.mjs goals`                                                                                                                                            |

`add` refuses a record that misses a required field or names an unknown stage; read its message and add the line again. Roles for time are the keys of `records/rates.json`.

## Rules

- Log your own billable time the same day, one line per task, with the client and project ids from the records.
- Client ids are the file names in `records/clients/`; never invent a new spelling.
- No real personal data in records: contacts are a role and a channel, never a name, phone number or email address.

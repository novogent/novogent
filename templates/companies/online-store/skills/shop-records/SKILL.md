---
name: shop-records
description: "Where the shop keeps its facts and the records command that reads and adds them. Use before reading or writing any product, order, question, campaign, content or bill record."
---

# Shop records

Orders, counts and questions the Bots work from are records under `records/` in the working folder. The shop system stays the truth for orders and stock; the records follow it every morning.

## How records work

- A record is one JSON line in `records/<dataset>/<day>.jsonl`. A line is never edited or removed.
- Things have an `id`: the newest line of an id is how that thing stands. `ads` is a log: every line counts.
- `company/records.json` names every dataset, its fields, the reports and the goal numbers.

## The command

Run it from the working folder: `node company/bin/records.mjs help` lists what this shop keeps.

| To                        | Run                                                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| See the products          | `node company/bin/records.mjs list products`                                                                                      |
| See orders not packed yet | `node company/bin/records.mjs list orders --where status=new`                                                                     |
| Add an order              | `node company/bin/records.mjs add orders '{"id":"1042","status":"new","placedOn":"YYYY-MM-DD","shipBy":"YYYY-MM-DD","total":48}'` |
| Correct a count           | `node company/bin/records.mjs set products <id> '{"stock":42}'`                                                                   |
| Refresh the goal numbers  | `node company/bin/records.mjs goals`                                                                                              |

A record the command refuses misses a field or names an unknown value; read its message and try again.

## Rules

- A customer is an order number, never a name, address, phone number or email address.
- A product id is the shop's own code; never invent a second one.

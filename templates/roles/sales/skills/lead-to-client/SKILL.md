---
name: lead-to-client
description: "Taking a lead from first contact to a customer: qualifying, discovery, offer, handover. Use for any new request or when a lead's next step is due."
---

# Lead to client

## Stages

`new` -> `discovery` -> `offer` -> `won` or `lost`. A lead changes with `node company/bin/records.mjs set leads <id> '{"stage":"offer","next":"Call about the offer","nextOn":"YYYY-MM-DD"}'`. Every open lead has `next` and `nextOn`.

## Steps

1. See what is due: `node company/bin/records.mjs report leads-due`.
2. New lead: add it with `node company/bin/records.mjs add leads '{"id":"<short-name>","company":"...","source":"...","need":"...","stage":"new","next":"...","nextOn":"YYYY-MM-DD"}'`. Check that the company offers what they need and that the job is worth taking; if not, the lead is `lost` with the reason in `note`.
3. Discovery: write the questions for the call into `next`, and the answers into `offers/<lead-id>-discovery.md`.
4. Offer: write `offers/<lead-id>.md` with the company's own prices. A price, discount or date the company has not set: decide it from its prices and earlier offers and `record_decision`, or `escalate` with the price, the reason and your recommendation when the operating policy leaves it to a person.
5. Won: hand the customer to whoever does the work with `assign_work`, with what was agreed and the file of the offer.
6. No answer: follow up twice, a week apart, with something new in each. Then the lead is `lost` with "no answer" in `note`.

## Sending

A message to someone outside the company waits as a draft for a person when the company holds sends. Write it ready to send; do not ask whether to write it.

---
name: lead-to-client
description: "Taking a lead from first contact to a signed client: qualifying, discovery, proposal, onboarding. Use for any new business work or when a lead's next step is due."
---

# Lead to client

## Stages

`new` -> `discovery` -> `proposal` -> `won` or `lost`. Each change is a new line with `add leads`, carrying the new `stage`, the `next` step in a few words and the day it is due in `nextOn`.

## Steps

1. Find what is due: `node company/bin/agency.mjs leads due --days 1`.
2. New lead: qualify it on budget, start date and service. Our minimum is 1,500 USD a month; below it the lead is `lost` with the reason in `next`.
3. Discovery: write the questions for the call into the lead's `next`, and the answers into `proposals/<lead-company>-discovery.md`.
4. Proposal: write `proposals/<client-id>.md` from the rate card (`records/rates.json`) and the services asked for. A price outside the rate card is a person's decision: use `escalate` with the price, the reason and your recommendation.
5. Won: create `records/clients/<client-id>.json` with the same fields as the other clients, status `onboarding`, then hand the kick-off to the lead Bot of the service with `assign_work` (delivery for software, growth for marketing).

## Sending

A message to someone outside the company waits as a draft for a person when the company holds sends. Write it ready to send; do not ask whether to write it.

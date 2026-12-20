---
name: billing
description: "Invoices, bills and the month's end: finding work not billed yet, drafting invoices, reminding late payers. Use for any invoice, payment, rate or bill question."
---

# Billing

## What is due

`node company/bin/records.mjs report invoices-late` lists invoices past their day, `node company/bin/records.mjs report bills-due` the bills to pay in the next three days. A bill goes to the person who pays with its amount, day and where to pay it; you never pay one.

## Month's end

1. `node company/bin/records.mjs report unbilled` lists billable hours no invoice covers, by client and month.
2. Draft each past month: `node company/bin/records.mjs invoice <client-id> <YYYY-MM>`. It adds the client's monthly fee to the hours at the rates in `records/rates`.
3. Read the draft against the client's record. A wrong line is fixed in the time records with a new line, then the draft is made again.
4. Sending an invoice is a message outside the company: it waits for a person when the company holds sends. Once it is out, `node company/bin/records.mjs set invoices <id> '{"status":"sent","sentOn":"YYYY-MM-DD","dueOn":"YYYY-MM-DD"}'`, with 14 days to pay unless the client's record says otherwise. When it is paid, `paid` and `paidOn`.

## Late payers

First reminder the day after `dueOn`, friendly, with the invoice attached. Second one a week later with a new date. After that, decide the next step (a call, a pause on new work, a collection service) and `record_decision`, or `escalate` with the client, the amount, the days late and what you recommend when the operating policy leaves it to a person.

## Rules

A discount, a rate outside `records/rates` or a write-off gives up the company's money: within the operating policy's spending limit decide it and `record_decision`, above it `escalate`.

---
name: billing
description: "Time, invoices and the month-end close: finding unbilled time, drafting invoices from the rate card, and what goes to a person. Use for any invoice, payment, rate or time question."
---

# Billing

## Month-end

1. `node company/bin/agency.mjs time unbilled` lists billable time no invoice covers, by client and month.
2. Draft each past month's invoice: `node company/bin/agency.mjs invoice draft --client <id> --month YYYY-MM`. It adds the retainer from the client's record to the hours at the rate card and writes `records/invoices/<month>/<client>.json` with status `draft`.
3. Read every draft against the client's record. A line that looks wrong is fixed in the time records, then the draft is made again.
4. Sending an invoice is a message to the client and waits as a draft for a person when the company holds sends. After it goes, set the invoice's `status` to `sent` and add `sentOn`; when it is paid, `paid` and `paidOn`.

## Rules

- The rate card is `records/rates.json`. A discount or a rate outside it is a person's decision: `escalate`.
- An invoice not paid 30 days after `sentOn` goes on the Hub with `raise_card` as a follow-up.

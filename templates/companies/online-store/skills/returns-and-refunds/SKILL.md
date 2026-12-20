---
name: returns-and-refunds
description: "The shop's rules for returns, refunds, replacements and damaged parcels, and who decides what. Use for every return, refund, complaint about a product or parcel, and returned goods."
---

# Returns and refunds

## The rules

| Case                            | What we do                                              | Who decides          |
| ------------------------------- | ------------------------------------------------------- | -------------------- |
| Returned within 30 days, unused | Full refund once it arrives; the customer pays the post | You                  |
| Arrived broken or wrong         | New one or full refund, no return needed under 30 USD   | You                  |
| Late by more than a week        | Shipping fee back                                       | You                  |
| Above 100 USD, or after 30 days | Nothing promised                                        | A person: `escalate` |

## Steps

1. Find the order and its days before you answer.
2. Say what happens in one message: what they get, when, and what they need to do.
3. Record it: the question with `node company/bin/records.mjs set tickets <id>`, and the order with `node company/bin/records.mjs set orders <id> '{"status":"returned"}'`.
4. Returned goods: back into the count only when they can be sold again.

Ask why once and write it into the order's `note`. Three returns of one product for one reason is a fault to pass on, not a customer problem.

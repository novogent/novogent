# Example: a ceramics studio that sells online

## What the owner said

One person makes about forty products by hand and sells them in their own shop and on one marketplace. Twenty orders a week, more before holidays. Customers write by email, two or three a day, mostly "when will it arrive" and "is it dishwasher safe". Nothing is bought in; what sells out is made again in three weeks. Refunds are always fine within 14 days. They want 6,000 USD a month and hate looking at two order lists.

## The adapted plan

Team now: `stock` alone, who also answers customers. Later: `support`, `marketing`, `catalog`. Removed: `finance`.

| Part                                     | Change                                                                                 | Reason given to the owner                                           |
| ---------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `bots.support`                           | Added later, when more than ten questions come a day                                   | Two or three questions a day do not fill a Bot.                     |
| `bots.stock`                             | Title "Orders and customers", with the `customer-answers` skill and the customer keeps | It already knows where each parcel is, which is what customers ask. |
| `routines.tickets-due`                   | Given to `stock`, three times a day at most                                            | You promise an answer the same day, not within two hours.           |
| `skills.stock-and-orders`                | "Reorder" became "make again": a card for you three weeks before it runs out           | You make everything yourself.                                       |
| `records` products                       | Field `supplier` removed, `batch` day added                                            | Nothing is bought in; the batch says when the next ones are ready.  |
| `skills.returns-and-refunds`             | 14 days; a broken piece is replaced without asking                                     | Your rules.                                                         |
| `goals.sales`                            | Target 6,000 USD                                                                       | Your number.                                                        |
| `goals.answered-on-time`, `bots.finance` | Removed                                                                                | You named one number, and the shop settles the payments.            |
| `routines.shop-sync`                     | Reads the marketplace too and marks each order with its channel                        | You asked for one list instead of two.                              |

Result: 1 Bot, about 47 routine runs a week, 13 of them always wake a Bot.

## What made it good

The plan got smaller. One Bot with two jobs that belong together beat two Bots that would ask each other where a parcel is.

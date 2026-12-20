# Example: a skincare brand that advertises

## What the owner said

Three people, eighteen products made by a contract maker that needs six weeks, 400 orders a week, 9,000 USD of ads a month on two platforms. Questions come by email and social messages, about thirty a day, many about ingredients and skin problems. The owner signs off every claim. A refund is fine up to 60 USD. They want 80,000 USD a month and never to run out of the three products that bring most of it.

## The adapted plan

Team now: `support`, `stock`, `marketing`. Later: `finance`, `catalog`.

| Part                         | Change                                                                                                                               | Reason given to the owner                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `bots.marketing`             | Starts now                                                                                                                           | You already spend 9,000 USD a month.                                        |
| `records` products           | Limits set to ten weeks of sales for the three best sellers, seven for the rest                                                      | The maker needs six weeks, and you never want those three to run out.       |
| `policy.closedList`          | "Any sentence on what a product does to skin" added                                                                                  | You sign off every claim.                                                   |
| `bots.support`               | Instructions: ingredients come from the maker's sheet word for word; a skin problem gets a doctor's advice as the answer, never ours | Many of your questions are about skin, and a wrong answer can hurt someone. |
| `routines.tickets-due`       | Every hour                                                                                                                           | Thirty questions a day come in faster than every two hours.                 |
| `skills.returns-and-refunds` | Refund limit 60 USD                                                                                                                  | Your rule.                                                                  |
| `goals.sales`                | Target 80,000 USD                                                                                                                    | Your number.                                                                |
| `goals.in-stock`             | Added: share of products above their limit, reported by `goal-numbers`                                                               | You asked never to run out; now it is a number someone reports.             |
| `bots.catalog`               | `when` changed to "five questions a week about the same product"                                                                     | Eighteen pages are few; the questions say which of them is weak.            |

Result: 3 Bots, about 241 routine runs a week, 13 of them always wake a Bot.

## What made it good

A worry ("never run out") became a goal, a limit and a routine instead of a sentence in someone's instructions.

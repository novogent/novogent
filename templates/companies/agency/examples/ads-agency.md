# Example: an ads agency with twelve accounts

## What the owner said

Five people, twelve clients, only paid ads. Clients pay a monthly fee of 8% of their ad spend, about 140,000 USD of spend a month together. The team looks at spend every morning by hand. They want a return of at least 3.5 on every account. Budget moves inside a client's total are fine; nothing above it. Reports go out on Mondays.

## The adapted plan

Team now: `ops`, `growth`, `ads`. Later: `sales`, `content`. Removed: `seo`, `social`, `delivery`, `design`, `dev`, `qa`.

| Part                                                    | Change                                                                   | Reason given to the owner                                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `bots.ads`                                              | Starts now                                                               | Twelve accounts and 140,000 USD a month are far past the point where one Bot should only watch spend. |
| `bots.sales`                                            | Added later, when three requests are open at once                        | You said new clients come by referral, one or two a quarter.                                          |
| `routines.ads-pace`                                     | Every two hours, drift 10%                                               | At this spend, 15% off for a day is about 700 USD.                                                    |
| `routines.client-reports`                               | Monday 09:00                                                             | Your clients expect it on Monday morning.                                                             |
| `goals.ad-return`                                       | Target 3.5                                                               | Your number.                                                                                          |
| `records`                                               | Report `ads-weak` added: campaigns whose daily return is under 2         | You asked for the return on every account, not only the average.                                      |
| `policy.closedList`                                     | "Spending above a client's approved monthly total" in place of `release` | Your rule, in your words.                                                                             |
| `budgets`                                               | `ads` gets its own limit of 180 USD                                      | It runs twelve times a day; the limit shows early if a routine goes wrong.                            |
| `bots.delivery`, `design`, `dev`, `qa`, `seo`, `social` | Removed with their routines, views and groups                            | You sell ads only.                                                                                    |

Result: 3 Bots, about 108 routine runs a week, 6 of them always wake a Bot.

## What made it good

The plan is smaller than the template and stricter where the money is. The check of spend runs more often, and still wakes a Bot only when something is off.

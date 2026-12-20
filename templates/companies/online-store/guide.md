# Setting up an online store

## How a shop works

Products have a count, orders take from it, parcels leave, customers ask. Money follows when those four run well. Most complaints are about two things: where the parcel is, and what the product really is.

## Choosing the starting team

Start with `support` and `stock`. Change that only for a reason the owner gave:

| They                                 | Do                                                                                           |
| ------------------------------------ | -------------------------------------------------------------------------------------------- |
| Have a supplier who ships for them   | Keep `stock` for the orders, without counts: remove `stock-low` and the `stock` view         |
| Get fewer than three questions a day | Let `stock` answer customers too, with the `customer-answers` skill, and add `support` later |
| Spend on ads every month already     | Start `marketing` too, and tell it to stop ads for products that run out                     |
| Sell one product or make to order    | One Bot for orders and customers; remove the count and reorder limits                        |

## What to change, part by part

- **`company`**: one line with the shop's name, what it sells and to whom. Every Bot reads it in its instructions, so write it well.
- **`returns-and-refunds`**: the numbers in its table are examples. Replace each with the owner's rule, or ask. Answers go out without a person here, so an example left in place becomes a promise to a customer. The check refuses the plan until the skill is changed or its reason says the owner confirmed these numbers.
- **`shop-sync`**: name the shop system in the instruction and how the Bot reads it: its connection, an export file, or the shop's admin page. Once the way is known and steady, a script replaces the turn; say so in the plan's "What I will need from you".
- **Reorder limits**: the supplier's delivery time decides them. Ask for it per supplier, not per product.
- **`holdSends`** is off so customers get an answer at once. Turn it on when the owner wants to read answers for the first weeks.
- **Goals**: the owner's numbers. Without stock or parcels of their own, `shipped-on-time` still holds: measure the supplier with it.

## Mistakes seen before

- Starting with marketing. More orders into a shop that answers late makes more bad reviews.
- Keeping counts by hand in two places.
- Promising the template's 30 days when the shop's rule is 14.
- A Bot per marketplace. Orders and questions from all of them are the same work.

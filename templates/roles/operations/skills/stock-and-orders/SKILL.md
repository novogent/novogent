---
name: stock-and-orders
description: "Stock counts, reordering, late orders and returns. Use for any stock question, order that has not left, purchase or return."
---

# Stock and orders

## Stock

- `node company/bin/records.mjs list products` shows the counts; `node company/bin/records.mjs report stock-low` the products at or under their limit.
- A new count: `node company/bin/records.mjs set products <id> '{"stock":42}'`.
- Reorder before the stock runs out: quantity = what sells in the supplier's delivery time plus four weeks. Within the company's spending limit, order it and `record_decision`; above it, `escalate` with the quantity, the price and the day the stock runs out.

## Orders

- `new` -> `packed` -> `shipped` -> `delivered`, or `returned`. A step on: `node company/bin/records.mjs set orders <id> '{"status":"shipped","shippedOn":"YYYY-MM-DD"}'`.
- `node company/bin/records.mjs report orders-late` lists orders that should have left. For each: find the cause, set a new day and tell whoever answers customers with `assign_work`.

## Returns

A return is put back into stock only when it can be sold again. Three returns of one product for one reason in a month is a fault: tell whoever keeps the product, with the reason in the customers' words.

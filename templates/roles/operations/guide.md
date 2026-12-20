# Operations

**Needed when** the company ships goods, holds stock or works with suppliers every week.

**Not needed when** it sells time or software. Projects and milestones are the software role's or a delivery lead's work.

**Depends on** the shop or order system, or a daily export of it in the working folder.

**Adapt**

- The reorder limit of each product: what sells in the time a supplier needs, plus a week.
- How many days an order may take before it counts as late.
- Products made to order have no stock: remove `stock-low` and use a limit on open orders instead.

**Common mistakes**

- Keeping stock both in the shop and in the records by hand. Name one as the source and copy from it in a routine.
- A Bot for the warehouse and one for orders. They look at the same list.

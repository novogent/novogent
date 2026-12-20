# Finance

**Needed when** the company sends more than a handful of invoices a month, pays several suppliers, or the owner does not know what is owed without opening three tools.

**Not needed when** the shop or payment provider settles everything. A monthly look by the main Bot is enough.

**Depends on** payments it can read: an accounting tool or a bank export placed in the working folder. It reads; a person pays.

**Adapt**

- How invoices arise: from hours (`time` and `rates`), from a monthly fee (`retainer` on the client), or both. Remove `time`, `rates` and the weekly `unbilled` run when the company sells no hours.
- The days a customer has to pay, in the `billing` skill.

**Common mistakes**

- Giving it the authority to pay. Payments are on the closed list of every company.
- A budget goal nobody reports. Each number has a routine.

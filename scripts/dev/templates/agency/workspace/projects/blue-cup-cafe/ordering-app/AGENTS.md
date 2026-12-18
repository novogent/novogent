# Ordering and loyalty app for Blue Cup Cafe

Rules for every coding agent that works in this repository.

- JavaScript ES modules on Node 22. `node --test` passes before a change is reported as done.
- Money is counted in cents as whole numbers, never in floating-point dollars.
- A payment call is retried only with the same idempotency key, so a retry never charges twice.
- One branch per Kanban card, named `card/<card-id>`. Never push and never merge: the delivery lead reviews and pushes.
- The app is in QA: fix what the QA Bot reports, and add a test that fails without the fix.

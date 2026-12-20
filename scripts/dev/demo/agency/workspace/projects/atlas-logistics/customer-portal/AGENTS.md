# Customer portal for Atlas Logistics

Rules for every coding agent that works in this repository.

- JavaScript ES modules on Node 22, typed with JSDoc. No dependencies without the delivery lead's yes.
- `node --test` passes before any change is reported as done.
- One branch per Kanban card, named `card/<card-id>`. Commit there with a message that names the card. Never push and never merge: the delivery lead reviews and pushes.
- Shipment data comes from the client's API. Never commit a key or a real customer's data; tests use made-up shipments.

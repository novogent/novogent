import assert from "node:assert/strict";
import { test } from "node:test";

import { listShipments } from "../src/shipments.mjs";

const shipments = [
  { id: "S1", status: "delivered", bookedOn: "2026-01-02" },
  { id: "S2", status: "in-transit", bookedOn: "2026-01-05" },
  { id: "S3", status: "in-transit", bookedOn: "2026-01-03" },
];

test("filters by status and puts the newest first", () => {
  const page = listShipments(shipments, { status: "in-transit" });
  assert.deepEqual(
    page.items.map((s) => s.id),
    ["S2", "S3"],
  );
  assert.equal(page.total, 2);
});

test("an empty result still has one page", () => {
  assert.equal(listShipments([], {}).pages, 1);
});

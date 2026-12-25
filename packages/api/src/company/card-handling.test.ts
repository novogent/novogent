import assert from "node:assert/strict";
import { test } from "node:test";

import { createCompanyCard, editCard } from "./company-board";
import { joinBody, splitBody } from "./done-when";
import { reviewBoard } from "./review-board.fixtures";

test("how a card is handled is a line its Bot reads, and stays when only the words change", async (t) => {
  const { source, ada, detail } = await reviewBoard(t);
  const { id, handling, body } = await createCompanyCard(
    source,
    {
      botId: ada,
      title: "Supplier letter",
      body: "Ask for the new prices",
      goalMode: false,
      handling: "prepare",
      doneWhen: ["The letter names every item"],
    },
    null,
  );
  assert.deepEqual([handling, body], ["prepare", "Ask for the new prices"]);
  assert.match(
    detail(id).task.body ?? "",
    /prices\n\nHow to handle it: prepare it.*\n\nIt is done/s,
  );

  const reworded = await editCard(source, { id, body: "Ask for prices and dates" }, null);
  assert.deepEqual(
    [reworded.handling, reworded.body, reworded.doneWhen.length],
    ["prepare", "Ask for prices and dates", 1],
  );
  const free = await editCard(source, { id, handling: "handle" }, null);
  assert.deepEqual([free.handling, free.body], ["handle", "Ask for prices and dates"]);
  assert.doesNotMatch(detail(id).task.body ?? "", /How to handle it/);
});

test("words of a person's own that only mention handling stay words", () => {
  const words = "How to handle it: plan it with the person first.\nThat is the title of the book.";
  assert.deepEqual(splitBody(words), { body: words, doneWhen: [], handling: "handle" });
  assert.equal(splitBody(joinBody("", [], "plan")).handling, "plan");
});

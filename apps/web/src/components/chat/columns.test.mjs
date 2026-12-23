import assert from "node:assert/strict";
import { test } from "node:test";

import { columnsPlace, readBeside, replacedPlace, writeBeside } from "./columns.ts";

const bot = (digit) => ({ botId: "b~" + digit.repeat(32), topic: null });
const topic = (digit, id) => ({ ...bot(digit), topic: id });

test("the address keeps a Bot's chat and its topics beside one another", () => {
  const beside = [topic("1", "20261223_1.a"), bot("2")];
  assert.deepEqual(readBeside(writeBeside(beside)), beside);
  const place = columnsPlace(bot("1"), [...beside, bot("1"), bot("2")]);
  assert.equal(place.search.with, writeBeside(beside), "a chat stands once");
  const many = ["2", "3", "4", "5", "6"].map(bot);
  assert.equal(readBeside(columnsPlace(bot("1"), many).search.with).length, 4, "five at most");
});

test("what names no chat is left out of the address", () => {
  const { botId } = bot("1");
  assert.deepEqual(readBeside(`ada,${botId}/../x,${botId}/,${botId}/a/b`), []);
  assert.equal(writeBeside(readBeside(7)), undefined);
});

test("a chat opened in one column leaves the others", () => {
  const columns = [bot("1"), bot("2"), topic("1", "a")];
  assert.deepEqual(replacedPlace(columns, 1, topic("2", "b")).search, {
    with: writeBeside([topic("2", "b"), topic("1", "a")]),
  });
  const first = replacedPlace(columns, 0, topic("1", "a"));
  assert.deepEqual(first.search, { topic: "a", with: bot("2").botId });
});

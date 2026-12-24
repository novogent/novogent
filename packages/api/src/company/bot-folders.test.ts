import assert from "node:assert/strict";
import { test } from "node:test";

import { namingFolders } from "./bot-folders";

const ID = `b~${"a".repeat(32)}`;
const moved = new Map([["default", ID]]);

test("a text names a Bot's folder as it is now, from the root or relative to it", () => {
  assert.equal(
    namingFolders(
      "Read /srv/work/bots/default/stock.csv, then `bots/default`.",
      "/srv/work",
      moved,
    ),
    `Read /srv/work/bots/${ID}/stock.csv, then \`bots/${ID}\`.`,
  );
});

test("a web address, another folder and a longer name stay as they are", () => {
  const text =
    "https://shop.test/bots/default/x archive/bots/default/x /other/bots/default/x bots/default-2/x bots/ada/x";
  assert.equal(namingFolders(text, "/srv/work", moved), text);
});

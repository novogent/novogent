import assert from "node:assert/strict";
import { test } from "node:test";

import { findingsOf } from "./look";

test("code finds an empty page, words left from a template and a picture that is not there", () => {
  const pages = [
    { words: "Launch plan\nTODO", pictures: 0 },
    { words: " \n", pictures: 0 },
    { words: "", pictures: 1 },
    { words: "Hello {{customer}}", pictures: 0 },
  ];
  assert.deepEqual(
    findingsOf(pages, [{ page: 3, target: "ppt/media/image1.png" }]).map(({ page, what }) => [
      page,
      what,
    ]),
    [
      [1, "placeholder"],
      [2, "empty-page"],
      [4, "placeholder"],
      [3, "missing-picture"],
    ],
  );
});

test("a finished document has nothing to find", () => {
  const pages = [{ words: "Yapılacaklar [1] ve sonuç, para todo el equipo", pictures: 0 }];
  assert.deepEqual(findingsOf(pages, []), []);
});

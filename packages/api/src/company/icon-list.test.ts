import assert from "node:assert/strict";
import { test } from "node:test";

import { iconCategories } from "@novogent/i18n/icon-categories";

import { iconListSchema } from "../schemas/icons";
import { iconList } from "./icon-list";

test("every icon of the list has a drawing, stands in one category and is named in both languages", async () => {
  const names = iconCategories.flatMap(({ icons }) => Object.keys(icons));
  assert.equal(new Set(names).size, names.length);
  for (const language of ["en", "tr"] as const) {
    const listed = iconListSchema.parse(await iconList(language)).flatMap(({ icons }) => icons);
    assert.deepEqual(
      listed.map(({ name }) => name),
      names,
      "an icon the installed set no longer draws would be left out",
    );
    for (const { name, words } of listed) assert.ok(words.split(",", 1)[0]?.trim(), name);
  }
});

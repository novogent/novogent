import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { appPage } from "./pages.ts";

const PAGES = new URL(
  "../../../../hermes-plugin/skills/guide/references/pages.md",
  import.meta.url,
);

test("every page the guide tells a Bot to link opens in the app", () => {
  const paths = [...readFileSync(PAGES, "utf8").matchAll(/`(\/[^`\s]*)`/g)].map((match) =>
    (match[1] ?? "")
      .replace("<week>", "2026-01-05")
      .replace("<page>", "orders/42")
      .replace(/<[a-z]+>/, "g-team"),
  );
  assert.ok(paths.length > 20, "the reference lists the pages");
  assert.deepEqual(
    paths.filter((path) => appPage(path) === null),
    [],
  );
});

test("a page of one thing keeps its id, and an address with more to it opens nothing", () => {
  assert.deepEqual(appPage("/bots/ada/routines/r1"), {
    path: "/bots/ada/routines/r1",
    kind: "bot-routine",
    botId: "ada",
  });
  assert.equal(appPage("/company/reports/scorecard/2026-01-05")?.kind, "company-scorecard");
  assert.equal(appPage("/files/view?path=proposals%2Fa.md")?.kind, "file");
  for (const path of ["/bots/ada/memory/x", "/company/reports/a/b", "/board/a?b=c", "/files/view"])
    assert.equal(appPage(path), null, path);
});

test("an app link keeps its page and refuses paths outside the app", () => {
  const path = "/apps/shop-desk/orders/42";
  assert.deepEqual(appPage(path), { path, kind: "app", botId: null });
  assert.equal(appPage("/apps/shop-desk/../settings"), null);
  assert.equal(appPage("/apps/shop-desk/orders?query=1"), null);
});

test("a group chat opens as a group's page, and a malformed id opens nothing", () => {
  assert.deepEqual(appPage("/groups/g-team"), {
    path: "/groups/g-team",
    kind: "group",
    botId: null,
  });
  assert.equal(appPage("/groups/new")?.kind, "groups-new");
  assert.equal(appPage("/groups/-bad"), null);
});

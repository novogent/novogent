import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { appPage } from "./pages.ts";

const BOT = "b~0123456789abcdef0123456789abcdef";
const PAGES = new URL(
  "../../../../hermes-plugin/skills/guide/references/pages.md",
  import.meta.url,
);

test("every page the guide tells a Bot to link opens in the app", () => {
  const paths = [...readFileSync(PAGES, "utf8").matchAll(/`(\/[^`\s]*)`/g)].map((match) =>
    (match[1] ?? "")
      .replace("/bots/<id>", `/bots/${BOT}`)
      .replace("<lead>", `bot:${BOT}`)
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
  assert.deepEqual(appPage(`/bots/${BOT}/routines/r1`), {
    path: `/bots/${BOT}/routines/r1`,
    kind: "bot-routine",
    botId: BOT,
  });
  assert.equal(appPage("/bots/ada"), null);
  assert.equal(appPage("/company/memory/team/bot:ada"), null);
  assert.equal(appPage(`/company/memory/team/bot:${BOT}`)?.kind, "company-memory-team");
  assert.equal(appPage("/bots/ada/routines/r1"), null);
  assert.equal(appPage("/bots/new")?.kind, "bots-new");
  assert.equal(appPage("/routines?view=ready")?.kind, "routines-ready");
  assert.equal(appPage("/bots/from-link")?.kind, "bots-from-link");
  assert.equal(appPage("/company/reports/scorecard/2026-01-05")?.kind, "company-scorecard");
  assert.equal(appPage("/files/view?path=proposals%2Fa.md")?.kind, "file");
  for (const path of [
    `/bots/${BOT}/memory/x`,
    "/company/reports/a/b",
    "/board/a?b=c",
    "/files/view",
  ])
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

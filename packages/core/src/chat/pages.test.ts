import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { appPage } from "./pages.ts";

const SKILL = new URL("../../../../hermes-plugin/skills/chat-output/SKILL.md", import.meta.url);

test("every page the chat-output skill tells a Bot to link opens in the app", () => {
  const text = readFileSync(SKILL, "utf8");
  const section = text.slice(text.indexOf("## Linking a page"));
  const paths = [...section.matchAll(/`(\/[^`\s]*)`/g)].map((match) =>
    (match[1] ?? "").replace("<profile>", "ada").replace("<id>", "g-team"),
  );
  // A Bot's own pages are named after `/bots/<profile>`, as `/about`, `/memory` and the rest.
  const named = paths.map((path) =>
    /^\/[a-z]+$/.test(path) && !appPage(path) ? `/bots/ada${path}` : path,
  );
  assert.ok(named.length > 20, "the section lists the pages");
  assert.deepEqual(
    named.filter((path) => appPage(path) === null),
    [],
  );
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

import assert from "node:assert/strict";
import { test } from "node:test";

import { chatOnScreen, conversationOnScreen, noteOpeningOf } from "./opening.ts";

const device = "00000000-0000-4000-8000-000000000001";
const bot = "b~" + "1".repeat(32);

test("only the main chat reports presence, and a topic never falls back to a different chat", () => {
  const path = `/bots/${bot}`;
  assert.equal(chatOnScreen(path, "?row=27"), bot);
  assert.equal(chatOnScreen(path, "?topic=design"), null);
  assert.equal(chatOnScreen(path + "/about", ""), null);
  assert.equal(chatOnScreen("/bots/ada", ""), null);
  assert.equal(conversationOnScreen(path, "?topic=design"), `${bot}/design`);
  assert.equal(conversationOnScreen(path, "?topic=../"), null);
  assert.equal(conversationOnScreen("/groups/g-1", ""), "group/g-1");
  assert.equal(conversationOnScreen("/groups/new", ""), null);
  const tap = (href: string, at = Date.now()) =>
    noteOpeningOf({ id: "tap", href, at, device })?.href ?? null;
  for (const target of [
    path,
    path + "?topic=design&row=27",
    path + "/routines/job-1",
    path + "/connections?connection=work%20mail",
    "/waiting",
    "/board",
    "/company",
    "/company/budget",
    "/company/decisions",
    "/company/rules",
    "/groups/g-1",
    "/settings/notifications",
  ])
    assert.equal(tap(target), target);
  for (const target of [
    "/groups/../login",
    "/settings/security",
    "/company/plan",
    "//other.example",
    "/\\other.example",
    "/bots/ada",
    "/bots/ada/..//other.example",
    path + "/routines/..",
    path + "/connections?connection=mail&text=send",
    "/waiting?open=x",
    path + "?topic=../",
    path + "?topic=a&topic=b",
    path + "?text=send",
    path + "?row=oops",
    "/login?redirect=/company",
  ])
    assert.equal(tap(target), null);
  assert.equal(tap(path, Date.now() - 121_000), null);
});

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { z } from "zod";

import { READ_FIRST } from "./bot-action-lines";
import { actionsOf, findActions } from "./bot-calls";
import { appRouter } from "./routers";

// What Novogent's guide for Bots says, held to the app: a Bot acts on the names it reads there.

const GUIDE = new URL("../../../hermes-plugin/skills/guide/", import.meta.url);
const ROUTES = new URL("../../../apps/web/src/routeTree.gen.ts", import.meta.url);

const references = readdirSync(new URL("references/", GUIDE)).map((file) => `references/${file}`);
const texts = new Map(
  ["SKILL.md", ...references].map((path) => [path, readFileSync(new URL(path, GUIDE), "utf8")]),
);
const catalog = actionsOf(appRouter);
const runs = (name: string) => "action" in (catalog.get(name) ?? {});

test("every action the guide names is one a Bot can run", () => {
  const unknown = [...texts].flatMap(([path, text]) =>
    [...text.matchAll(/`([a-z]\w*(?:\.[a-z]\w*)+)`/g)]
      .map(([, name = ""]) => name)
      .filter((name) => name.split(".")[0]! in appRouter && !runs(name))
      .map((name) => `${path}: ${name}`),
  );
  assert.deepEqual(unknown, []);
});

test("an action's file to read first is in the guide, and a search names it", () => {
  for (const [name, path] of Object.entries(READ_FIRST)) {
    assert.ok(runs(name), `${name} is an action a Bot can run`);
    assert.ok(existsSync(new URL(path, GUIDE)), `${path} is there`);
  }
  const found = z
    .object({ actions: z.array(z.object({ name: z.string(), read: z.string().optional() })) })
    .parse(findActions({ words: "make a new bot" }, () => null));
  assert.equal(
    found.actions.find(({ name }) => name === "botAdmin.create")?.read,
    "references/bot.md",
  );
  // A service's name matches no action; the Bot must not take that for "it cannot be connected".
  const service = z
    .object({ actions: z.array(z.unknown()), message: z.string() })
    .parse(findActions({ words: "quickbooks" }, () => null));
  assert.deepEqual(service.actions, []);
  assert.match(service.message, /references\/connect\.md/);
});

test("a section the guide sends a Bot to is in the file it names", () => {
  for (const [path, text] of texts)
    for (const [, section = "", file = ""] of text.matchAll(
      /"([^"\n]+)" in `(references\/[\w-]+\.md)`/g,
    ))
      assert.match(
        texts.get(file) ?? "",
        new RegExp(`^#+ ${section.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"),
        `${path} names "${section}" in ${file}`,
      );
});

test("the guide's page list holds every page of the app, and no other", () => {
  // Signing in, the first welcome and a connection's return page are never linked from a chat.
  const unlinked = /^\/(?:login|device|welcome|connection-return)(?:\/|$)/;
  const tree = readFileSync(ROUTES, "utf8");
  const start = tree.indexOf("export interface FileRoutesByTo {");
  const pages = [...tree.slice(start, tree.indexOf("\n}", start)).matchAll(/^ {2}'([^']+)'/gm)]
    .map(([, path = ""]) => path.replace(/\$(?:\w+|$)/g, "<>"))
    .filter((path) => !unlinked.test(path));
  assert.ok(pages.length > 40, "the route tree was read");
  const listed = [...(texts.get("references/pages.md") ?? "").matchAll(/`(\/[^`\s]*)`/g)].map(
    ([, path = ""]) => path.replace(/\?.*$/, "").replace(/<[^>]+>/g, "<>"),
  );
  assert.deepEqual([...new Set(listed)].toSorted(), [...new Set(pages)].toSorted());
});

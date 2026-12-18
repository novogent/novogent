import assert from "node:assert/strict";
import { test } from "node:test";

import type { BotApp } from "@novogent/api/schemas/apps";

import { appInitial, appName, arrangeApps, nameFromAddress, type DescribedApp } from "./catalog.ts";

const app = (name: string, description = ""): DescribedApp => ({
  name,
  description,
  signIn: "browser",
});
const own = (name: string, enabled = true): BotApp => ({
  name,
  host: null,
  signIn: "browser",
  enabled,
  managed: false,
});

test("everyday apps lead in their own order and developer tools follow by name", () => {
  const catalog = [app("vercel"), app("linear"), app("notion"), app("cloudflare"), app("figma")];
  const arranged = arrangeApps(catalog, []);
  assert.deepEqual(
    arranged.everyday.map((a) => a.name),
    ["notion", "figma", "linear"],
  );
  assert.deepEqual(
    arranged.developer.map((a) => a.name),
    ["cloudflare", "vercel"],
  );
});

test("an app the Bot has is listed once, among its apps, not again in the catalog", () => {
  const arranged = arrangeApps([app("notion"), app("todoist")], [own("notion")]);
  assert.deepEqual(
    arranged.connected.map((a) => a.name),
    ["notion"],
  );
  assert.deepEqual(
    arranged.everyday.map((a) => a.name),
    ["todoist"],
  );
});

test("search matches the written name, the catalog name and the description, ignoring accents", () => {
  const catalog = [app("monday", "Boards and items"), app("notion", "Pages and databases")];
  assert.deepEqual(
    arrangeApps(catalog, [], "MONDAY.com").everyday.map((a) => a.name),
    ["monday"],
  );
  assert.deepEqual(
    arrangeApps(catalog, [], "databáses").everyday.map((a) => a.name),
    ["notion"],
  );
  assert.equal(arrangeApps(catalog, [], "nothing like it").everyday.length, 0);
});

test("names keep their own capitals, and an unknown app still reads as a name", () => {
  assert.equal(appName("wordpress-com"), "WordPress.com");
  assert.equal(appName("monday"), "monday.com");
  assert.equal(appName("brand_new-app"), "Brand new app");
  assert.equal(appInitial("monday"), "M");
  assert.equal(appInitial("wolfram"), "W");
});

test("an app added by its address gets a name from its host", () => {
  assert.equal(nameFromAddress("https://mcp.example.com/mcp"), "example");
  assert.equal(nameFromAddress("https://tools.acme.co.uk/sse"), "tools-acme-co");
  assert.equal(nameFromAddress("not a url"), "");
});

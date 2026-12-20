import assert from "node:assert/strict";
import { test } from "node:test";

import type { BotConnection } from "@novogent/api/schemas/connections";

import {
  arrangeConnections,
  connectionInitial,
  connectionName,
  nameFromAddress,
  type DescribedConnection,
} from "./catalog.ts";

const offered = (name: string, description = ""): DescribedConnection => ({
  name,
  description,
  signIn: "browser",
});
const own = (name: string, enabled = true): BotConnection => ({
  name,
  host: null,
  signIn: "browser",
  enabled,
  managed: false,
});

test("everyday connections lead in their own order and developer tools follow by name", () => {
  const catalog = [
    offered("vercel"),
    offered("linear"),
    offered("notion"),
    offered("cloudflare"),
    offered("figma"),
  ];
  const arranged = arrangeConnections(catalog, []);
  assert.deepEqual(
    arranged.everyday.map((a) => a.name),
    ["notion", "figma", "linear"],
  );
  assert.deepEqual(
    arranged.developer.map((a) => a.name),
    ["cloudflare", "vercel"],
  );
});

test("a connection the Bot has is listed once, among its connections, not again in the catalog", () => {
  const arranged = arrangeConnections([offered("notion"), offered("todoist")], [own("notion")]);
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
  const catalog = [offered("monday", "Boards and items"), offered("notion", "Pages and databases")];
  assert.deepEqual(
    arrangeConnections(catalog, [], "MONDAY.com").everyday.map((a) => a.name),
    ["monday"],
  );
  assert.deepEqual(
    arrangeConnections(catalog, [], "databáses").everyday.map((a) => a.name),
    ["notion"],
  );
  assert.equal(arrangeConnections(catalog, [], "nothing like it").everyday.length, 0);
});

test("names keep their own capitals, and an unknown connection still reads as a name", () => {
  assert.equal(connectionName("wordpress-com"), "WordPress.com");
  assert.equal(connectionName("monday"), "monday.com");
  assert.equal(connectionName("brand_new-service"), "Brand new service");
  assert.equal(connectionInitial("monday"), "M");
  assert.equal(connectionInitial("wolfram"), "W");
});

test("a connection added by its address gets a name from its host", () => {
  assert.equal(nameFromAddress("https://mcp.example.com/mcp"), "example");
  assert.equal(nameFromAddress("https://tools.acme.co.uk/sse"), "tools-acme-co");
  assert.equal(nameFromAddress("not a url"), "");
});

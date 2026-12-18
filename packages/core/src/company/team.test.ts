import assert from "node:assert/strict";
import { test } from "node:test";

import { teamOf } from "./team.ts";

const member = (key: string, reportsTo: string | null) => {
  const [kind, ref] = key.split(":") as ["person" | "bot", string];
  return { key, kind, ref, reportsTo };
};

test("a Bot's teams are its lead with its peers, and those who report to it", () => {
  const chart = [
    member("person:u1", null),
    member("bot:default", "person:u1"),
    member("bot:sales", "bot:default"),
    member("bot:ops", "bot:default"),
    member("bot:ada", "bot:sales"),
    member("person:u2", "bot:sales"),
  ];
  const sales = teamOf(chart, "sales");
  assert.equal(sales.lead?.key, "bot:default");
  assert.deepEqual(
    sales.peers.map((each) => each.key),
    ["bot:ops"],
  );
  assert.deepEqual(
    sales.members.map((each) => each.key),
    ["bot:ada", "person:u2"],
  );
  assert.equal(teamOf(chart, "default").lead?.key, "person:u1", "a person can lead a team");
  assert.deepEqual(teamOf(chart, "ada").members, [], "a Bot nobody reports to leads none");
  assert.deepEqual(teamOf(chart, "gone"), { lead: null, peers: [], members: [] }, "off the chart");
});

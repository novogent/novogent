import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { sectionPlacement, sectionList, type HermesHub } from "@novogent/hermes";
import { createRouterClient } from "@orpc/server";

import { enrollmentFixture } from "../company/enrollment.fixtures";
import { rosterRouter } from "../routers/roster";

function gateway(hub: HermesHub, marker: string) {
  const meta: Record<string, unknown> = {};
  const discover = hub.discover.bind(hub);
  hub.discover = async (names) => {
    const found = await discover(names);
    for (const bot of found.profiles) bot.profile.ui_meta = structuredClone(meta);
    return found;
  };
  let refused = false;
  Object.assign(hub.bot("default"), {
    call: async (method: string, input: { name?: string; ui_meta?: Record<string, unknown> }) => {
      if (method === "profiles.list")
        return {
          profiles: [{ name: "default", is_default: true, ui_meta: structuredClone(meta) }],
        };
      assert.equal(method, "profiles.configure");
      assert.equal(input.name, "default");
      if (refused) return { applied: { ui_meta: false } };
      Object.assign(meta, input.ui_meta);
      return { applied: { ui_meta: true } };
    },
  });
  Object.defineProperty(hub, "api", {
    value: {
      request: async (method: string, path: string, input: { profile: string }) => {
        if (path === "/api/plugins/novogent/search/passages")
          return {
            passages: [
              {
                id: "equal-id",
                title: "Bot Chat",
                source: "tui",
                snippet: "found >>>" + marker + "<<<",
                role: "assistant",
                at: 1_800_000_000,
                start: "found",
                submissions: [],
              },
            ],
          };
        assert.equal(method, "GET");
        assert.equal(input.profile, "default");
        if (path === "/api/sessions") return { sessions: [] };
        assert.equal(path, "/api/sessions/search");
        return {
          results: [
            {
              id: "equal-id",
              title: "Bot Chat",
              snippet: "found >>>" + marker + "<<<",
              role: "assistant",
            },
          ],
        };
      },
    },
  });
  return {
    refuse: () => {
      refused = true;
    },
    current: () => sectionPlacement({ ui_meta: meta }),
    sections: () => sectionList({ ui_meta: meta }),
  };
}

async function pair(t: TestContext) {
  const { db, owner, installations, second, connect, roster } = await enrollmentFixture(t);
  const local = gateway(await installations.resolve(), "north");
  const remote = gateway(second, "south");
  const id = await installations.attachRemote(connect());
  const [main, sibling] = await roster();
  assert.ok(main && sibling);
  const client = createRouterClient(rosterRouter, {
    context: {
      db,
      installations,
      hermes: installations.resolve,
      session: owner,
      trustedOrigins: [],
    },
  });
  return {
    local,
    remote,
    main: main.id,
    sibling: sibling.id,
    client,
    disconnect: () => installations.disconnect(id),
    reconnect: () => installations.attachRemote(connect(), id),
  };
}

test("a section spans namesakes, survives reconnection and undo leaves later moves in place", async (t) => {
  const {
    local,
    remote,
    main,
    sibling,
    client: { sections },
    disconnect,
    reconnect,
  } = await pair(t);
  const team = await sections.create({ name: "Team", botIds: [sibling, main, sibling] });
  assert.deepEqual(local.current(), team);
  assert.deepEqual(remote.current(), team);
  assert.deepEqual(local.sections(), [team]);
  assert.deepEqual(remote.sections(), []);
  await disconnect();
  await assert.rejects(sections.rename({ id: team.id, name: "away" }));
  assert.deepEqual(local.current(), team);
  await reconnect();
  const renamed = { ...team, name: "New" };
  await sections.rename(renamed);
  assert.deepEqual(local.current(), renamed);
  assert.deepEqual(remote.current(), renamed);
  const { undo } = await sections.remove({ id: team.id });
  assert.ok(undo);
  assert.deepEqual(new Set(undo.botIds), new Set([main, sibling]));
  assert.equal(local.current(), null);
  assert.equal(remote.current(), null);
  const later = await sections.create({ name: "Later", botIds: [sibling] });
  await sections.restore(undo);
  assert.deepEqual(local.current(), renamed);
  assert.deepEqual(remote.current(), later);
  assert.deepEqual(local.sections(), [renamed, later]);
  await sections.file({ botIds: [main], sectionId: null });
  assert.equal(local.current(), null);
  assert.deepEqual(remote.current(), later);
});

test("a companion conflict rolls back the acknowledged placement without publishing the section", async (t) => {
  const {
    local,
    remote,
    main,
    sibling,
    client: { sections },
  } = await pair(t);
  remote.refuse();
  await assert.rejects(sections.create({ name: "Team", botIds: [main, sibling] }), {
    code: "CONFLICT",
  });
  assert.equal(local.current(), null);
  assert.equal(remote.current(), null);
  assert.deepEqual(local.sections(), []);
});

test("identical session IDs on different homes keep their own search hits, offline results are partial", async (t) => {
  const { main, sibling, client, disconnect } = await pair(t);
  const first = await client.search({ query: "found" });
  assert.equal(first.partial, false);
  assert.deepEqual(
    new Map(first.matches.map((hit) => [hit.botId, hit.parts.find((part) => part.match)?.text])),
    new Map([
      [main, "north"],
      [sibling, "south"],
    ]),
  );
  await disconnect();
  const offline = await client.search({ query: "found" });
  assert.equal(offline.partial, true);
  assert.deepEqual(
    offline.matches.map((hit) => hit.botId),
    [main],
  );
});

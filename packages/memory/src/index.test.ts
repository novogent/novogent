import assert from "node:assert/strict";
import { test } from "node:test";

import { keyScopeProblem } from "./honcho.ts";
import { authorPeer, groupOfTitle, parseMemoryKey, peerOf, refOfPeer } from "./names.ts";
import { formatRecall } from "./recall.ts";

test("a group's Honcho name reads back as the same group", () => {
  const ref = { kind: "group", roomId: "room.7:a_b" } as const;
  const peer = peerOf(ref);
  assert.match(peer, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(refOfPeer(peer), ref);
});

test("a peer that is not one of Novogent's memories reads back as none, never as the company", () => {
  assert.equal(refOfPeer("guest-1a2b3c4d"), null);
  assert.equal(refOfPeer("bot-Not_A_Profile"), null);
  assert.equal(parseMemoryKey("bot:../etc"), null);
  assert.equal(parseMemoryKey("bot:ada"), null);
  assert.equal(parseMemoryKey("team:bot:ada"), null);
  assert.equal(refOfPeer("bot-ada"), null);
});

test("a turn's author writes as the person or Bot Novogent named, anyone else as a guest", () => {
  assert.equal(authorPeer({ id: "person:u1" }), "person-u1");
  const bot = `b~${"a".repeat(32)}`;
  const peer = authorPeer({ id: `bot:${bot}`, is_bot: true });
  assert.equal(peer, `bot-b_t${"a".repeat(32)}`);
  assert.deepEqual(refOfPeer(peer), { kind: "bot", profile: bot });
  assert.deepEqual(refOfPeer(peerOf({ kind: "team", lead: `bot:${bot}` })), {
    kind: "team",
    lead: `bot:${bot}`,
  });
  assert.match(authorPeer({ id: "bot:ada", is_bot: true }), /^guest-[0-9a-f]{8}$/);
  assert.match(authorPeer({ id: "telegram:42" }), /^guest-[0-9a-f]{8}$/);
  assert.equal(groupOfTitle("Group: r1"), "r1");
  assert.equal(groupOfTitle("Bot Chat"), null);
});

test("only a workspace-scoped key for the named workspace is accepted", () => {
  const token = (claims: object) => {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return `${part({ alg: "HS256" })}.${part(claims)}.sig`;
  };
  assert.equal(keyScopeProblem(token({ t: "", w: "w1" }), "w1"), null);
  assert.equal(keyScopeProblem(token({ t: "", ad: true }), "w1"), "admin");
  assert.equal(keyScopeProblem(token({ t: "", w: "w2" }), "w1"), "wrongWorkspace");
  assert.equal(keyScopeProblem(token({ t: "", w: "w1", p: "company" }), "w1"), "narrow");
  assert.equal(keyScopeProblem("not-a-jwt", "w1"), "malformed");
});

test("recall takes facts by rank across memories and stays within its budget", () => {
  const sections = [
    {
      title: "The company",
      facts: [
        { id: "c1", text: "Sells ceramics." },
        { id: "c2", text: "Ships from Izmir." },
      ],
    },
    { title: "Your own memory", facts: [{ id: "b1", text: "Writes the Monday report." }] },
  ];
  const all = formatRecall(sections, 10_000);
  assert.match(all, /Sells ceramics\. \[c1\]/);
  assert.match(all, /Writes the Monday report\. \[b1\]/);
  const tight = formatRecall(sections, 150);
  assert.ok(tight.length <= 150, `${tight.length} characters`);
  assert.match(tight, /c1/);
  assert.doesNotMatch(tight, /c2/);
  assert.equal(formatRecall([{ title: "The company", facts: [] }], 1000), "");
});

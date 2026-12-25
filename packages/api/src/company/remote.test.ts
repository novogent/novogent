import { publication } from "./publication";
import { DEFAULT_POLICY } from "./policy";
import { secretMark } from "./decision-mark";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { authoredSubmission, HermesHub } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { AsyncIteratorClass, createRouterClient } from "@orpc/server";

import { NOVOGENT_VERSION } from "../version";
import { BindingError, type BoundProfile } from "./bindings";
import {
  PEER_CONCURRENCY,
  PeerHost,
  peerRouter,
  peerRequest,
  type PeerClient,
  type PeerRequest,
  type PeerSession,
  type PeerResult,
} from "./peer";
import { CompanyHermes } from "./installations";
import { RemoteHome } from "./remote";

const session: PeerSession = {
  company: randomUUID(),
  connection: randomUUID(),
  version: NOVOGENT_VERSION,
  installation: "a".repeat(32),
  hermes: HERMES_MIN_VERSION,
};

const bot: BoundProfile = {
  installationId: randomUUID(),
  bindingId: randomUUID(),
  botId: "b~" + "1".repeat(32),
  main: false,
  profile: { name: "ada" },
  proof: "1:2:3",
};

function list(): Extract<PeerResult, { kind: "roster" }> {
  return {
    kind: "roster",
    capabilities: ["busyInput"],
    roster: {
      identity: session.installation,
      profiles: [
        { profile: { name: "default", is_default: true }, previousNames: [], proof: "1:1:2" },
        { profile: { name: "ada", is_default: false }, previousNames: [], proof: bot.proof },
      ],
    },
  };
}

type Event = { stamp: PeerSession & { operation: string }; result: PeerResult };
const reason = (why: BindingError["reason"]) => (error: unknown) =>
  error instanceof BindingError && error.reason === why;

function home(
  replies: (event: Event, command: PeerRequest) => AsyncGenerator<Event, void, unknown>,
  link = session,
) {
  const client: PeerClient = {
    presence: async () => {
      throw new Error("Unexpected roster stream");
    },
    callbacks: async () => {
      throw new Error("Unexpected subscription");
    },
    settle: async () => {
      throw new Error("Unexpected response");
    },
    run: async ({ stamp, command }) => {
      const source = replies({ stamp, result: list() }, peerRequest.parse(command));
      return new AsyncIteratorClass(
        () => source.next(),
        async () => {
          await source.return();
        },
      );
    },
  };
  return new RemoteHome(link, client, () => undefined);
}

test("a closing socket settles an in-flight call even when its abort frame is still encoding", async () => {
  const sent = Promise.withResolvers<void>();
  let sends = 0;
  class ClosingSocket extends EventTarget {
    readyState = 1;
    send() {
      sends++;
      sent.resolve();
    }
    close() {
      this.readyState = 2;
    }
  }
  const socket = new ClosingSocket();
  const remote = RemoteHome.connected(session, socket);
  const cancel = new AbortController();
  const pending = assert.rejects(remote.probe(cancel.signal), reason("unreachable"));
  await sent.promise;
  await new Promise<void>((done) => setImmediate(done));
  cancel.abort();
  remote.close();
  await pending;
  await new Promise<void>((done) => setImmediate(done));
  socket.dispatchEvent(new Event("close"));
  await assert.rejects(remote.probe(AbortSignal.timeout(1000)), reason("unreachable"));
  assert.equal(sends, 1);
});

test("an unavailable transport closes only its own pending calls", async () => {
  for (const loss of ["send", "malformed"]) {
    class BrokenSocket extends EventTarget {
      readyState = 1;
      send() {
        if (loss === "send") throw new Error("transport lost");
        this.dispatchEvent(new MessageEvent("message", { data: "invalid" }));
      }
      close() {
        this.readyState = 3;
        this.dispatchEvent(new Event("close"));
      }
    }
    const socket = new BrokenSocket();
    const remote = RemoteHome.connected(session, socket);
    await assert.rejects(remote.probe(AbortSignal.timeout(1000)), reason("unreachable"));
    assert.equal(socket.readyState, 3);
    assert.ok(remote.signal.aborted);
  }
});

test("usage replies must match the requested window, profile proof and operation exactly once", async () => {
  for (const defect of ["window", "proof", "duplicate"]) {
    const remote = home(async function* ({ stamp }, command) {
      assert.ok(command.kind === "usage");
      const result = { ...command, value: { days: [], routes: [] } };
      if (defect === "window") result.days = 30;
      if (defect === "proof") result.target = { ...command.target, proof: "2:3:4" };
      yield { stamp, result };
      if (defect === "duplicate") yield { stamp, result };
    });
    try {
      await assert.rejects(remote.usage(bot, 7), reason("mismatch"));
    } finally {
      remote.close();
    }
  }
});

test("a policy acknowledgement cannot name another revision or a Bot outside the destination", async () => {
  const request = publication.parse({
    kind: "publish",
    revision: randomUUID(),
    policy: DEFAULT_POLICY,
    goals: "",
    directory: "",
    never: '{"rules":[]}',
    zone: "UTC",
    members: [
      { name: bot.profile.name, proof: bot.proof, botId: bot.botId, role: null, ratings: null },
    ],
  });
  const other = "b~" + "2".repeat(32);
  assert.equal(
    publication.safeParse({ ...request, policy: { ...DEFAULT_POLICY, reviewBot: other } }).success,
    false,
  );
  assert.equal(
    publication.safeParse({ ...request, members: [...request.members, ...request.members] })
      .success,
    false,
  );
  for (const [revision, failed] of [
    [randomUUID(), []],
    [request.revision, [other]],
    [request.revision, [bot.botId, bot.botId]],
  ] as const) {
    const remote = home(async function* ({ stamp }) {
      yield {
        stamp,
        result: {
          kind: "publish",
          revision,
          applied: { written: true, everyBot: true, failed: [...failed] },
        },
      };
    });
    try {
      await assert.rejects(remote.publish(request), reason("mismatch"));
    } finally {
      remote.close();
    }
  }
});

test("a host exports only presentation fields for the verified installation", async () => {
  const hub = new HermesHub({
    install: { home: "unused", agentDir: "unused", bin: "unused", version: session.hermes },
  });
  hub.discover = async () => ({
    identity: session.installation,
    profiles: list().roster.profiles.map((row) => ({
      ...row,
      profile: {
        ...row.profile,
        ui_meta: { extra: { field: "unused" }, "hermes-bots": { title: "Ada", other: true } },
        provider: "unused",
      },
    })),
  });
  const lifetime = new AbortController();
  const host = new PeerHost(hub, session);
  const client = createRouterClient(peerRouter, {
    context: { session, host, lifetime: lifetime.signal },
  });
  const remote = new RemoteHome(session, client, () => lifetime.abort());
  try {
    const { profiles } = await remote.discover();
    assert.deepEqual(profiles[1]?.profile.ui_meta, { "hermes-bots": { title: "Ada" } });
    assert.ok(!("provider" in (profiles[1]?.profile ?? {})));
    const wrong = new RemoteHome({ ...session, company: randomUUID() }, client, () => undefined);
    await assert.rejects(wrong.discover(), reason("unreachable"));
    wrong.close();
  } finally {
    remote.close();
    await hub.close();
  }
});

test("a companion sends only the requested card and its mark from the stated topic", async () => {
  const hub = new HermesHub({
    install: { home: "unused", agentDir: "unused", bin: "unused", version: session.hermes },
  });
  hub.discover = async () => list().roster;
  const connection = hub.bot(bot.profile.name);
  const mark = secretMark({ call: "shared", outcome: "done", by: "Owner", labels: ["Key"] });
  connection.history = async (input) => {
    assert.equal(input?.topic, "room");
    assert.equal(input?.cursor, "older");
    return {
      rows: [
        { role: "user", text: "unrelated" },
        { role: "tool", tool_call_id: "shared", name: "other", text: "not a request" },
        { role: "tool", tool_call_id: "other", name: "request_secret" },
        {
          role: "tool",
          tool_call_id: "shared",
          name: "tool_call",
          args: { calls: [{ name: "request_secret", arguments: { action: "test" } }] },
          row_id: 9,
          timestamp: 12,
          text: "unrelated output",
        },
        { role: "user", text: mark + "\nprivate result" },
      ],
      nextCursor: "oldest",
    };
  };
  const lifetime = new AbortController();
  const host = new PeerHost(hub, session);
  const logged: string[] = [];
  const failed = (kind: string, error: unknown) => logged.push(`${kind}: ${String(error)}`);
  const client = createRouterClient(peerRouter, {
    context: { session, host, lifetime: lifetime.signal, failed },
  });
  const remote = new RemoteHome(session, client, () => lifetime.abort());
  try {
    assert.deepEqual(await remote.cardRows(bot, "room", "shared", "older"), {
      rows: [
        {
          role: "tool",
          name: "request_secret",
          args: { action: "test" },
          tool_call_id: "shared",
          row_id: 9,
          timestamp: 12,
        },
        { role: "user", text: mark },
      ],
      nextCursor: "oldest",
    });
    connection.history = () => Promise.reject(new Error("the store is locked"));
    await assert.rejects(remote.cardRows(bot, "room", "shared"), reason("unreachable"));
    assert.deepEqual(logged, ["cardRows: Error: the store is locked"]);
  } finally {
    remote.close();
    await hub.close();
  }
});

test("a card page from another topic or call is rejected even on the right connection", async () => {
  for (const change of [{ topic: "wrong" }, { callId: "different" }, { cursor: "stale" }]) {
    const remote = home(async function* ({ stamp }, command) {
      if (command.kind === "cardRows")
        yield { stamp, result: { ...command, ...change, page: { rows: [], nextCursor: null } } };
    });
    try {
      await assert.rejects(remote.cardRows(bot, null, "shared"), reason("mismatch"));
    } finally {
      remote.close();
    }
  }
});

test("matching local sessions cannot borrow a submission from another binding or socket", async () => {
  const author = { id: "person:test", name: "Owner" };
  let submission: string | null = null;
  const connect = () =>
    home(
      async function* ({ stamp }, command) {
        if (command.kind === "submit") {
          submission = authoredSubmission(command.author, stamp.operation);
          yield {
            stamp,
            result: {
              kind: "submit",
              target: command.target,
              session: "s1",
              stored: "stored",
              queued: false,
              admission: null,
            },
          };
        } else if (command.kind === "turn") {
          yield {
            stamp,
            result: { kind: "turn", target: command.target, session: command.session, submission },
          };
        }
      },
      { ...session, connection: randomUUID() },
    );
  const first = connect();
  const other = connect();
  try {
    await first.submit(bot, author, "Choose a colour", null);
    assert.ok(submission);
    assert.equal(await first.submission(bot, "s1"), submission);
    assert.equal(await first.submission(bot, "stored"), submission);
    assert.equal(await first.submission(bot, "s2"), null);
    assert.equal(await first.submission({ ...bot, bindingId: randomUUID() }, "s1"), null);
    assert.equal(await other.submission(bot, "s1"), null);
    first.close();
    assert.equal(await other.submission(bot, "s1"), null);
    await assert.rejects(first.submission(bot, "s1"), reason("unreachable"));
  } finally {
    first.close();
    other.close();
  }
});

test("another computer names a person's turn while it can run, and not after the next one or half a day", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const author = { id: "person:test", name: "Owner" };
  const sent: string[] = [];
  let running: string | null = null;
  const remote = home(async function* ({ stamp }, command) {
    if (command.kind === "submit") {
      sent.push(authoredSubmission(command.author, stamp.operation));
      const { target } = command;
      yield {
        stamp,
        result: {
          kind: "submit",
          target,
          session: "s1",
          stored: "stored",
          queued: false,
          admission: null,
        },
      };
    } else if (command.kind === "turn") {
      const { target, session: chat } = command;
      yield { stamp, result: { kind: "turn", target, session: chat, submission: running } };
    }
  });
  const named = (index: number, chat = "s1") => {
    running = sent[index] ?? assert.fail("Nothing was sent.");
    return remote.submission(bot, chat);
  };
  try {
    await remote.submit(bot, author, "First", null);
    await remote.submit(bot, author, "Queued behind it", null);
    assert.equal(await named(0), sent[0]);
    assert.equal(await named(0, "stored"), sent[0], "a turn is named as often as it asks");
    assert.equal(await named(1, "stored"), sent[1], "the queued message runs next");
    assert.equal(await named(0), null, "the first turn has ended");
    assert.equal(await named(1), sent[1]);
    t.mock.timers.tick(12 * 60 * 60 * 1000);
    assert.equal(await named(1), null, "asking again kept no grant alive");
  } finally {
    remote.close();
  }
});

test("incompatible peers cannot dispatch a call", () => {
  assert.throws(
    () => home(() => assert.fail("unexpected call"), { ...session, hermes: "0.1.0" }),
    reason("incompatible"),
  );
});

test("a foreign, superseded or malformed stream cannot replace a live roster", async () => {
  const edits: Array<(e: Event) => void> = [
    (e) => {
      e.stamp.company = randomUUID();
    },
    (e) => {
      e.stamp.connection = randomUUID();
    },
    (e) => {
      e.stamp.operation = randomUUID();
    },
    (e) => {
      e.stamp.installation = "b".repeat(32);
    },
    (e) => {
      e.stamp.hermes = "99.0.0";
    },
    (e) => {
      if (e.result.kind === "roster") e.result.roster.identity = "f".repeat(32);
    },
    (e) => {
      if (e.result.kind === "roster") e.result.roster.profiles.shift();
    },
    (e) => {
      if (e.result.kind === "roster")
        e.result.roster.profiles.forEach((row) => {
          row.proof = bot.proof;
        });
    },
  ];
  for (const edit of edits) {
    const remote = home(async function* (event) {
      edit(event);
      yield event;
    });
    await assert.rejects(remote.discover(), reason("mismatch"));
    remote.close();
  }
  const duplicate = home(async function* (event) {
    yield event;
    yield event;
  });
  await assert.rejects(duplicate.discover(), reason("mismatch"));
  duplicate.close();
});

test("a dropped acknowledgement is reconciled on the same binding without another write", async (t) => {
  const store = createTestDatabase();
  const first = new HermesHub({
    install: { home: "unused", agentDir: "unused", bin: "unused", version: session.hermes },
  });
  first.discover = async () => ({ ...list().roster, identity: "b".repeat(32) });
  const company = new CompanyHermes(store.db, async () => first);
  t.after(async () => {
    await company.close();
    store.close();
  });
  const writes: string[] = [];
  const receipts: string[] = [];
  const connect = () =>
    home(
      async function* (event, command) {
        switch (command.kind) {
          case "roster":
            yield event;
            return;
          case "set":
            writes.push(event.stamp.operation);
            throw new Error("transport lost after the write");
          case "receipt":
            receipts.push(command.write);
            yield { ...event, result: { ...command, mode: "queue" } };
            return;
          case "read":
            yield { ...event, result: { ...command, mode: "queue" } };
            return;
        }
      },
      { ...session, connection: randomUUID() },
    );
  const id = await company.attachRemote(connect());
  const bots = await company.remoteRoster(id);
  const target = bots?.bots.find((row) => row.profile.name === "ada");
  assert.ok(target);
  await assert.rejects(company.setRemoteBusyInput(target.botId, "queue"), reason("unreachable"));
  await company.disconnect(id);
  await company.attachRemote(connect(), id);
  assert.equal(await company.setRemoteBusyInput(target.botId, "queue"), true);
  assert.equal(writes.length, 1);
  assert.deepEqual(receipts, writes);
});

test("unsupported methods never reach the host", async () => {
  let requests = 0;
  const remote = home(async function* (event) {
    requests++;
    if (event.result.kind === "roster") event.result.capabilities = [];
    yield event;
  });
  await remote.discover();
  await assert.rejects(remote.setBusyInput(bot, "queue", randomUUID()), reason("unsupported"));
  assert.equal(requests, 1);
  remote.close();
});

test("late events cannot cross a reconnect or block the new home under load", async () => {
  const release = Promise.withResolvers<void>();
  const stale = home(async function* (event) {
    await release.promise;
    yield event;
  });
  const slow = Array.from({ length: PEER_CONCURRENCY }, () => stale.discover());
  await assert.rejects(stale.discover(), reason("unreachable"));
  stale.close();
  const replacement = home(
    async function* (event) {
      yield event;
    },
    { ...session, connection: randomUUID() },
  );
  const waiting = Promise.all(slow.map((call) => assert.rejects(call, reason("unreachable"))));
  assert.deepEqual(await replacement.discover(), list().roster);
  await waiting;
  release.resolve();
  replacement.close();
});

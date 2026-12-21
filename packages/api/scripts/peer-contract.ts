import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { IncomingMessage } from "node:http";

import { profiles, type HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/ws";
import { WebSocketServer } from "ws";

import { directoryOf } from "../src/company/identity";
import type { CompanyHermes } from "../src/company/installations";
import { PeerHost, peerRouter, type PeerSession } from "../src/company/peer";
import { RemoteHome } from "../src/company/remote";
import type { Context } from "../src/context";
import { appRouter } from "../src/routers/index";
import { NOVOGENT_VERSION } from "../src/version";

// This isolated loopback socket tests the transport after authentication. It admits one test client.
export async function checkPeer(
  company: CompanyHermes,
  context: Context,
  remote: HermesHub,
  id: string,
  botId: string,
  checkSetting: () => Promise<void>,
) {
  const grant = randomUUID();
  let admitted = false;
  const server = new WebSocketServer({
    host: "127.0.0.1",
    port: 0,
    maxPayload: 1 << 20,
    verifyClient: ({ req }: { req: IncomingMessage }) => {
      if (admitted || req.headers["sec-websocket-protocol"] !== grant) return false;
      admitted = true;
      return true;
    },
  });
  const lifetime = new AbortController();
  try {
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const { identity } = await remote.discover();
    const version = remote.install.version;
    assert.ok(version);
    const session: PeerSession = {
      company: randomUUID(),
      installation: identity,
      connection: randomUUID(),
      version: NOVOGENT_VERSION,
      hermes: version,
    };
    const handler = new RPCHandler(peerRouter);
    const host = new PeerHost(remote, session);
    server.on("connection", (peer) => {
      peer.once("close", () => lifetime.abort());
      void handler.upgrade(peer, { context: { host, session, lifetime: lifetime.signal } });
    });
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}`, grant);
    await once(socket, "open", { signal: AbortSignal.timeout(10_000) });
    const home = RemoteHome.connected(session, socket);
    assert.equal(await company.attachRemote(home, id), id);
    const list = () => call(appRouter.bots.list, undefined, { context });
    const bots = await list();
    assert.equal(bots.filter((bot) => bot.profileName === "ada").length, 2);
    assert.ok(bots.some((bot) => bot.profileName === "ada" && bot.id === botId && !bot.isDefault));
    const watching = new AbortController();
    const signal = AbortSignal.any([watching.signal, AbortSignal.timeout(30_000)]);
    try {
      const open = async () => {
        const events = await call(appRouter.bots.events, { botId }, { context, signal });
        const first = await events.next();
        assert.equal(first.done, false);
        assert.equal(first.value?.type, "sync");
        return events;
      };
      const [one, two] = await Promise.all([open(), open()]);
      const [a, b] = await Promise.all(
        [0, 1].map(() => call(appRouter.bots.history, { botId }, { context, signal })),
      );
      assert.ok(a && b);
      assert.deepEqual(
        a.items.map((item) => item.kind),
        b.items.map((item) => item.kind),
      );
      const connection = remote.bot("ada");
      const [left, right] = await Promise.all([connection.open(null), connection.open(null)]);
      assert.equal(left.sessionId, right.sessionId);
      const topics = await call(appRouter.topics.list, { botId }, { context, signal });
      assert.deepEqual(
        topics.map((topic) => topic.id).sort(),
        (await connection.listTopics({ archived: false })).map((topic) => topic.id).sort(),
      );
      watching.abort();
      await Promise.all([one.return?.(), two.return?.()]);
    } finally {
      watching.abort();
    }
    const options = await call(appRouter.models.options, { botId }, { context });
    const fake = options.groups.find((service) => service.service === "novogent-fake");
    assert.ok(fake?.models.some(({ id }) => id === "novogent-fake-free"));
    await checkSetting();
    const roster = await directoryOf(context.db).refresh(id, home, home.signal);
    const target = roster.bots.find((row) => row.botId === botId);
    assert.ok(target);
    const verified = await home.readBusyInput(target);
    const operation = randomUUID();
    const changed = verified === "queue" ? "steer" : "queue";
    try {
      await home.setBusyInput(target, changed, operation);
      assert.equal(await home.receipt(target, operation), changed);
      assert.equal(await profiles.readBusyInput(remote, "ada"), changed);
      // A repeated request must acknowledge the original change without undoing a later one.
      await home.setBusyInput(target, verified, randomUUID());
      await home.setBusyInput(target, changed, operation);
      assert.equal(await home.receipt(target, operation), changed);
      assert.equal(await home.readBusyInput(target), verified);
      assert.equal(await home.receipt(target, randomUUID()), null);
    } finally {
      if ((await profiles.readBusyInput(remote, "ada")) === changed)
        await profiles.setBusyInput(remote, "ada", verified);
      assert.equal(await profiles.readBusyInput(remote, "ada"), verified);
    }
    await company.disconnect(id);
    assert.ok(home.signal.aborted);
    const offline = await list();
    assert.equal(offline.find((bot) => bot.id === botId)?.machine?.state, "offline");
    assert.equal(offline.find((bot) => bot.isDefault)?.machine?.state, "online");
    await assert.rejects(
      call(appRouter.bots.history, { botId }, { context }),
      (error: unknown) => error instanceof ORPCError && error.code === "SERVICE_UNAVAILABLE",
    );
    console.log(
      "peer: verified roster, isolated setting, paired chat streams, history, topics and disconnect across a loopback socket",
    );
  } finally {
    lifetime.abort();
    for (const socket of server.clients) socket.terminate();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await remote.close();
  }
}

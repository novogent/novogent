import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { enrollmentFixture } from "@novogent/api/company/enrollment.fixtures";
import { WebSocket } from "ws";

import { trustedProxies } from "./client-address";
import { PEER_PATH } from "./peer-socket";
import { socketUpgrade } from "./sockets";

const HOST = "company.example";
const PROXY = "203.0.113.7";

test("machines behind a proxy the server trusts are counted apart, and behind any other as one", async (t) => {
  const { db, installations } = await enrollmentFixture(t);
  /** How many of twelve machines, each at its own address behind `PROXY`, the server holds. */
  const heldBy = async (configured: string) => {
    const server = createServer();
    server.on(
      "upgrade",
      socketUpgrade(
        [],
        {
          server: { db, installations, hermes: installations.resolve, trustedOrigins: [] },
          markdown: () => ({ html: [], previews: [], pictures: [], widgets: [], views: [] }),
          viewNamed: async () => null,
        },
        {
          handler: async () => new Response(null, { status: 404 }),
          getSession: async () => null,
        },
        `https://${HOST}`,
        trustedProxies(configured),
      ),
    );
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const machines = await Promise.all(
      Array.from({ length: 12 }, async (_, index) => {
        const socket = new WebSocket(`ws://127.0.0.1:${address.port}${PEER_PATH}`, {
          headers: {
            Host: HOST,
            "X-Forwarded-Proto": "https",
            "X-Forwarded-For": `192.0.2.${index + 1}, ${PROXY}`,
          },
        });
        socket.on("error", () => undefined);
        await once(socket, "open");
        return socket;
      }),
    );
    await delay(200);
    const held = machines.filter(({ readyState }) => readyState === WebSocket.OPEN).length;
    for (const socket of machines) socket.terminate();
    server.close();
    return held;
  };
  assert.equal(await heldBy(PROXY), 12);
  assert.equal(await heldBy(""), 8);
});

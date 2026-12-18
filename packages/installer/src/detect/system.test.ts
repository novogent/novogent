import assert from "node:assert/strict";
import { createServer, type Server } from "node:net";
import { test } from "node:test";

import { installationPort } from "./system.ts";

function listen(): Promise<{ server: Server; port: number }> {
  return new Promise((done) => {
    const server = createServer();
    server.listen({ port: 0, host: "127.0.0.1" }, () => {
      const address = server.address();
      done({ server, port: typeof address === "object" && address ? address.port : 0 });
    });
  });
}

async function freeOne(): Promise<number> {
  const { server, port } = await listen();
  await new Promise((done) => server.close(done));
  return port;
}

test("a reinstall keeps the port its own server holds", async () => {
  const held = await listen();
  try {
    assert.equal(await installationPort(await freeOne(), held.port, async () => true), held.port);
  } finally {
    held.server.close();
  }
});

test("a reinstall moves off a port another program holds", async () => {
  const held = await listen();
  try {
    const preferred = await freeOne();
    assert.equal(await installationPort(preferred, held.port, async () => false), preferred);
  } finally {
    held.server.close();
  }
});

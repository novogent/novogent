import assert from "node:assert/strict";
import { chmod, mkdtemp, realpath, rm } from "node:fs/promises";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { reloadPlugins } from "./control";

// A stand-in for the gateway's control socket, answering one request line with one reply line as
// Hermes 0.23.6's `GatewayControlServer` does; `pnpm hermes:contract` asks the real gateway.

const homes: string[] = [];
after(() => Promise.all(homes.map((home) => rm(home, { recursive: true, force: true }))));

async function homeWithSocket(reply: (request: unknown) => object, mode = 0o600) {
  // The request names the canonical home, and macOS reaches its temporary folder through a symlink.
  const home = await realpath(await mkdtemp(join(tmpdir(), "ng-ctl-")));
  homes.push(home);
  const requests: unknown[] = [];
  const server: Server = createServer((socket) => {
    socket.once("data", (chunk) => {
      const request: unknown = JSON.parse(chunk.toString("utf8"));
      requests.push(request);
      socket.end(`${JSON.stringify(reply(request))}\n`);
    });
  });
  const path = join(home, "gateway.sock");
  await new Promise<void>((resolve) => server.listen(path, resolve));
  await chmod(path, mode);
  after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return { home, requests };
}

test("the gateway serving the main Bot is asked to load its plugins again", async () => {
  const { home, requests } = await homeWithSocket(() => ({
    ok: true,
    protocol: 1,
    id: 1,
    result: { reloaded: true, home: "x", plugins: ["novogent"], activations: [] },
  }));
  assert.equal(await reloadPlugins({ home }, "default"), "reloaded");
  assert.deepEqual(requests, [{ protocol: 1, id: 1, verb: "reload-plugins", params: { home } }]);
});

test("no gateway is absent, and a control socket others may open is not used", async () => {
  const empty = await mkdtemp(join(tmpdir(), "ng-ctl-"));
  homes.push(empty);
  assert.equal(await reloadPlugins({ home: empty }, "default"), "absent");
  const { home, requests } = await homeWithSocket(
    () => ({ ok: true, result: { reloaded: true } }),
    0o666,
  );
  assert.equal(await reloadPlugins({ home }, "default"), "failed");
  assert.deepEqual(requests, []);
  await assert.rejects(reloadPlugins({ home }, "../ada"));
});

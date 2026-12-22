import assert from "node:assert/strict";
import { once } from "node:events";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, get } from "node:http";
import { connect, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

import { listeningFile, waitForServer } from "./finish.ts";
import { layoutOf, serverSocket, type Layout } from "./layout.ts";
import { announceServer, borrowedPort, closeWays, restartServer } from "./listening.ts";
import { securePrivate, writeState, type InstallState } from "./state.ts";
import { serviceName, type Services } from "./steps/service.ts";

const posix = { skip: process.platform === "win32" };

async function answering(t: TestContext) {
  let asked = 0;
  const server = createServer((_request, response) => {
    asked += 1;
    response.end(JSON.stringify({ version: "1.2.3" }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  return { port: (server.address() as AddressInfo).port, asked: () => asked };
}

function installation(
  t: TestContext,
  port: number,
  access: InstallState["access"],
  service: InstallState["service"] = "none",
): Layout {
  // A short path: a socket's own has a limit near a hundred bytes.
  const home = mkdtempSync(join(process.platform === "darwin" ? "/tmp" : tmpdir(), "ng-listen-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const layout = layoutOf(home);
  securePrivate(layout);
  mkdirSync(layout.current);
  const now = new Date().toISOString();
  writeState(layout, {
    schema: 1,
    version: "1.2.3",
    language: "en",
    port,
    workspace: join(home, "workspace"),
    hermes: {
      mode: "separate",
      bin: "hermes",
      agentDir: home,
      home: layout.hermesHome,
      lockDir: null,
      version: null,
    },
    node: { source: "system", folder: "/usr/bin", version: "24.15.0" },
    access,
    service,
    gatewayService: false,
    installedAt: now,
    updatedAt: now,
  });
  return layout;
}

/** Stand-ins ahead of every program on PATH that write down how they were called. */
function programs(t: TestContext, home: string, names: string[]) {
  const file = join(home, "calls");
  writeFileSync(file, "");
  for (const name of names)
    writeFileSync(join(home, name), `#!/bin/sh\necho "${name} $*" >> "${file}"\n`, { mode: 0o755 });
  const path = process.env.PATH;
  process.env.PATH = [home, path].join(delimiter);
  t.after(() => (process.env.PATH = path));
  return {
    note: (line: string) => appendFileSync(file, `${line}\n`),
    calls: () => readFileSync(file, "utf8").split("\n").filter(Boolean),
  };
}

const health = (from: { socketPath: string } | { port: number }) =>
  new Promise<string>((done, fail) => {
    get({ host: "127.0.0.1", ...from, path: "/api/health", agent: false }, (response) => {
      let text = "";
      response.setEncoding("utf8").on("data", (chunk: string) => (text += chunk));
      response.once("end", () => done(text));
    }).once("error", fail);
  });

test("only the process that proves itself is taken for the installation's server", async (t) => {
  const { port, asked } = await answering(t);
  const layout = installation(t, port, { kind: "local" });
  assert.equal(await waitForServer(layout, port, 10), null);
  // A server that was killed leaves its record, and somebody else took both of its ports.
  const proof = { port, key: "0".repeat(64) };
  writeFileSync(listeningFile(layout.home), JSON.stringify({ port, proof }));
  assert.equal(await waitForServer(layout, port, 10), null);
  assert.equal(asked(), 0);
  const end = await announceServer(layout, port, () => undefined);
  assert.equal(await waitForServer(layout, port, 1_000), "1.2.3");
  end();
  assert.equal(await waitForServer(layout, port, 10), null);
});

test(
  "the private socket carries visitors only until the server leaves its port",
  posix,
  async (t) => {
    const { port, asked } = await answering(t);
    const layout = installation(t, port, { kind: "local" });
    const problems: string[] = [];
    const end = await announceServer(layout, port, (line) => problems.push(line));
    t.after(end);
    assert.deepEqual(problems, []);
    const socketPath = serverSocket(layout);
    assert.ok(socketPath);
    assert.equal(await health({ socketPath }), '{"version":"1.2.3"}');
    const lent = new AbortController();
    t.after(() => lent.abort());
    const borrowed = await borrowedPort(layout, port, lent.signal);
    assert.notEqual(borrowed, port);
    assert.equal(await health({ port: borrowed }), '{"version":"1.2.3"}');

    const visitor = connect(socketPath);
    await once(visitor, "connect");
    const cut = once(visitor, "close");
    const before = asked();
    end();
    // Whoever holds the port now, a visitor who stayed or comes back does not reach them.
    await cut;
    await assert.rejects(health({ socketPath }));
    await assert.rejects(health({ port: borrowed }));
    assert.equal(asked(), before);
  },
);

test(
  "a restart closes Tailscale's way to the port until the server listens again",
  posix,
  async (t) => {
    const { port } = await answering(t);
    const layout = installation(t, port, { kind: "tailscale", url: "https://a.example.ts.net" });
    // A workspace nobody can read costs the others nothing.
    const id = `ws-${"a".repeat(32)}`;
    mkdirSync(join(layout.home, "workspaces", id), { recursive: true });
    writeFileSync(join(layout.home, "workspaces", id, "install.json"), "{");
    writeFileSync(
      join(layout.home, "workspaces.json"),
      JSON.stringify({
        schema: 1,
        primary: "main",
        workspaces: [{ id, name: "Studio", port: 5841 }],
      }),
    );
    const { calls, note } = programs(t, layout.home, ["tailscale"]);
    const problems: string[] = [];
    const end = await announceServer(layout, port, (line) => problems.push(line));
    t.after(end);
    assert.equal(problems.length, 1);
    assert.match(problems[0] ?? "", /install\.json cannot be read/);
    while (calls().length === 0) await sleep(20);
    const refuse = () => Promise.reject(new Error("no other call expected"));
    const services: Services = {
      manager: "systemd",
      render: () => "",
      install: refuse,
      restart: refuse,
      logs: refuse,
      recent: refuse,
      uninstall: refuse,
      status: () => Promise.resolve({ installed: true, running: true, detail: "" }),
      start: (part) => Promise.resolve(note(`start ${part}`)),
      stop: (part) => Promise.resolve(note(`stop ${part}`)),
    };
    await restartServer(services, layout);
    assert.deepEqual(calls(), [
      `tailscale serve --bg --https=443 http://127.0.0.1:${port}`,
      "tailscale serve --https=443 off",
      "stop server",
      "start server",
    ]);
  },
);

test("a tunnel that needs the port runs only while the server holds it", posix, async (t) => {
  const { port } = await answering(t);
  const access = { kind: "cloudflare-token", url: "https://a.example.com" } as const;
  const layout = installation(t, port, access, "systemd");
  const units = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = layout.home;
  t.after(() => {
    if (units === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = units;
  });
  const { calls } = programs(t, layout.home, ["systemctl", "cloudflared"]);
  const end = await announceServer(layout, port, (line) => assert.fail(line));
  end();
  const unit = `${serviceName("tunnel", layout)}.service`;
  assert.deepEqual(calls(), [
    "systemctl --user daemon-reload",
    `systemctl --user disable ${unit}`,
    `systemctl --user restart ${unit}`,
    `systemctl --user stop ${unit}`,
  ]);
  // An installation only this computer reaches has nothing to close.
  await closeWays(installation(t, port, { kind: "local" }, "systemd"));
  assert.equal(calls().length, 4);
});

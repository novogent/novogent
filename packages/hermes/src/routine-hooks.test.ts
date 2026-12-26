import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { z } from "zod";

import { HermesHub } from "./hub";
import {
  HookRefused,
  listenerAddress,
  openListener,
  readListener,
  removeHook,
  mayBeSigned,
  sampleCall,
  SIGNERS,
  saveHook,
  setHookOn,
} from "./routine-hooks";

const storeSchema = z.record(z.string(), z.record(z.string(), z.unknown()));

/** A home whose `hermes` writes a subscription as the real one does and notes its command line. */
async function subscriber(t: TestContext, cronJob = "$7") {
  const root = await mkdtemp(join(tmpdir(), "novogent-hook-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bin = join(root, "hermes");
  const store = join(root, "webhook_subscriptions.json");
  await writeFile(
    bin,
    `#!/bin/sh
printf '%s\\n' "$@" > '${join(root, "argv")}'
printf '{"other":{"secret":"kept"},"ada-job2":{},"ada-job3":{},"%s":{"description":"%s","profile":"%s","cron_job":"%s","secret":"made"}}' "$3" "\${11}" "$5" "${cronJob}" > '${store}'
`,
    { mode: 0o755 },
  );
  const hub = new HermesHub({ install: { bin, home: root, agentDir: "unused" } });
  t.after(() => hub.close());
  return {
    hub,
    store,
    argv: () => readFile(join(root, "argv"), "utf8"),
    held: async () => storeSchema.parse(JSON.parse(await readFile(store, "utf8"))),
  };
}

test("a webhook's secret reaches Hermes's own file and never a command line", async (t) => {
  const { hub, store, argv, held } = await subscriber(t);
  const secret = randomBytes(24).toString("hex");
  await saveHook(hub, "ada", "job1", { signer: "github", events: [], secret });
  const line = await argv();
  assert.equal(line.includes(secret), false);
  assert.match(line, /Anyone may have written the text in it/);
  const hooks = await held();
  assert.equal(hooks["ada-job1"]?.secret, secret);
  assert.equal(hooks.other?.secret, "kept");
  assert.equal((await stat(store)).mode & 0o777, 0o600);
  // Without a new secret, the one the route has stays.
  await saveHook(hub, "ada", "job1", { signer: "github", events: [] });
  assert.equal((await held())["ada-job1"]?.secret, "made");
});

test("a webhook's conditions stand on its route as Hermes's filters", async (t) => {
  const { hub, argv, held } = await subscriber(t);
  const rules = [{ field: "status", test: "is" as const, values: ["done"] }];
  await saveHook(hub, "ada", "job1", { signer: "github", events: [], rules, perHour: 4 });
  assert.match(await argv(), /--batch-window\n5\n--batch-max\n20/);
  const route = (await held())["ada-job1"];
  assert.deepEqual(route?.filters, [{ field: "status", regex: "(?i)^\\s*(?:done)\\s*$" }]);
  assert.deepEqual(route?.novogent, { rules, perHour: 4 });
  assert.equal(route?.secret, "made");
});

test("a trial call is signed with the route's own secret and names its event where the service would", async (t) => {
  const { hub } = await subscriber(t);
  await saveHook(hub, "ada", "job1", { signer: "github", events: ["push"] });
  const mac = (text: string) => createHmac("sha256", "made").update(text).digest("hex");
  const push = await sampleCall(hub, "ada", "job1", "github", "push", { ref: "main" });
  assert.equal(push.headers["x-github-event"], "push");
  assert.equal(push.headers["x-hub-signature-256"], `sha256=${mac(push.body)}`);
  assert.equal(JSON.parse(push.body).ref, "main");
  const again = await sampleCall(hub, "ada", "job1", "github", "push", { ref: "main" });
  assert.notEqual(again.body, push.body, "Hermes drops a body it has seen");
  const plain = await sampleCall(hub, "ada", "job1", "standard", "done", {});
  assert.equal(JSON.parse(plain.body).event_type, "done");
  assert.equal(
    plain.headers["x-webhook-signature-v2"],
    mac(`${plain.headers["x-webhook-timestamp"]}.${plain.body}`),
  );
  await assert.rejects(sampleCall(hub, "ada", "job2", "github", "push", {}), HookRefused);

  const signed = ({ headers, body }: typeof push, text = body) =>
    mayBeSigned(hub, "ada", "job1", { headers, body: Buffer.from(text) });
  for (const signer of SIGNERS)
    assert.equal(await signed(await sampleCall(hub, "ada", "job1", signer, "push", {})), true);
  const id = { "webhook-id": "m1", "webhook-timestamp": "1" };
  const proof = createHmac("sha256", "made").update("m1.1.{}").digest("base64");
  const standard = { headers: { ...id, "webhook-signature": `v1,old v1,${proof}` }, body: "{}" };
  assert.equal(await signed(standard), true);
  assert.equal(await signed(standard, "{ }"), false);
  assert.equal(await signed(push, `${push.body} `), false);
  assert.equal(await signed({ headers: {}, body: "{}" }), false);
});

test("a webhook turned off or removed while another is saved stays so", async (t) => {
  const { hub, store, held } = await subscriber(t);
  // Hermes's own answer to each change: it reads the store, changes one route and writes it back.
  hub.api.request = async (method, path, { schema }) => {
    if (method === "GET")
      return schema.parse({
        subscriptions: [
          {
            name: "ada-job2",
            description: "Starts routine job2 of ada (Novogent)",
            secret_set: true,
            signature: "github",
          },
        ],
      });
    const hooks = await held();
    const name = path.split("/")[3] ?? "";
    if (method === "DELETE") delete hooks[name];
    else hooks[name] = { ...hooks[name], enabled: false };
    await writeFile(store, JSON.stringify(hooks));
    return schema.parse({ ok: true });
  };
  const secret = randomBytes(24).toString("hex");
  const saving = saveHook(hub, "ada", "job1", { signer: "github", events: [], secret });
  await Promise.all([saving, setHookOn(hub, "ada", "job3", false), removeHook(hub, "ada", "job2")]);
  const hooks = await held();
  assert.equal(hooks["ada-job1"]?.secret, secret);
  assert.deepEqual(hooks["ada-job3"], { enabled: false });
  assert.equal(hooks["ada-job2"], undefined);
});

test("a secret is never written to a route that starts something else", async (t) => {
  const { hub, held } = await subscriber(t, "another");
  const secret = randomBytes(24).toString("hex");
  await assert.rejects(
    saveHook(hub, "ada", "job1", { signer: "github", events: [], secret }),
    HookRefused,
  );
  assert.equal((await held())["ada-job1"]?.secret, "made");
});

const pin = z.object({
  config: z.object({
    platforms: z.object({
      webhook: z.object({
        extra: z.object({ host: z.literal("127.0.0.1"), port: z.int().positive() }),
      }),
    }),
  }),
});

function home(t: TestContext) {
  const hub = new HermesHub({ install: { bin: "unused", home: "unused", agentDir: "unused" } });
  t.after(() => hub.close());
  const state = {
    host: "127.0.0.1",
    port: 0,
    base: "",
    enabled: false,
    starts: 0,
  };
  hub.api.request = async (method, path, input) => {
    assert.equal(input.profile, "default");
    if (path === "/api/status")
      return input.schema.parse({
        gateway_running: true,
        gateway_platforms: { webhook: { state: "connected", listener_base: state.base } },
      });
    if (path === "/api/webhooks/enable") {
      state.starts++;
      state.enabled = true;
      return input.schema.parse({ restart_started: true });
    }
    assert.equal(path, "/api/config");
    if (method === "PUT") {
      state.port = pin.parse(input.body).config.platforms.webhook.extra.port;
      return input.schema.parse({ ok: true });
    }
    const extra = state.port ? { host: state.host, port: state.port } : {};
    return input.schema.parse({ platforms: { webhook: { enabled: state.enabled, extra } } });
  };
  return { hub, state };
}

test("a configured port is private and must match this gateway's live binding", async (t) => {
  const { hub, state } = home(t);
  state.port = 5735;
  state.enabled = true;
  state.base = "http://127.0.0.1:5736";
  assert.equal(await listenerAddress(hub), null);
  state.base = "http://127.0.0.1:5735";
  assert.equal(await listenerAddress(hub), state.base);
  for (const host of ["0.0.0.0", "::", "example.test", "127.0.0.1@example.test"]) {
    state.host = host;
    assert.equal(await listenerAddress(hub), null);
  }
  state.host = "::1";
  state.base = "http://[::1]:5735";
  assert.equal(await listenerAddress(hub), state.base);
});

test("two homes cannot share an occupied or pending port and concurrent profiles start once", async (t) => {
  const occupied = createServer();
  occupied.listen(0, "127.0.0.1");
  await once(occupied, "listening");
  t.after(() => {
    occupied.close();
  });
  const address = occupied.address();
  assert.ok(address && typeof address !== "string");
  const a = home(t);
  const b = home(t);
  assert.deepEqual(
    await Promise.all([
      openListener(a.hub, "ada", address.port),
      openListener(a.hub, "default", address.port),
    ]),
    ["starting", "starting"],
  );
  assert.equal(a.state.starts, 1);
  const first = await readListener(a.hub);
  assert.equal(first.host, "127.0.0.1");
  assert.notEqual(first.port, address.port);
  assert.equal(await openListener(b.hub, "default", first.port), "starting");
  const second = await readListener(b.hub);
  assert.notEqual(second.port, first.port);
  assert.notEqual(second.port, address.port);
});

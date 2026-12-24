import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { HermesApi } from "./api.ts";

test("closing the API host waits until it ends, and kills one that ignores SIGTERM", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "novogent-api-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  // Stands in for `hermes serve`: it reports ready on a port nothing serves and ignores SIGTERM.
  const bin = join(home, "hermes");
  writeFileSync(
    bin,
    "#!/bin/sh\ntrap '' TERM\necho 'HERMES_BACKEND_READY port=9'\nwhile :; do sleep 1; done\n",
  );
  chmodSync(bin, 0o755);
  const api = new HermesApi({ install: { bin, agentDir: home, home }, stopTimeoutMs: 300 });

  await assert.rejects(api.fetch("GET", "/api/status", { timeoutMs: 2_000 }));
  const records = join(home, "novogent", "api-hosts");
  const [record] = readdirSync(records);
  assert.ok(record, "the host is recorded while it runs");
  const pid = Number.parseInt(record, 10);

  await api.close();
  assert.throws(() => process.kill(pid, 0), "the host has ended when close resolves");
  assert.equal(existsSync(join(records, record)), false, "an ended host is forgotten");
});

test("Novogent's plugin is never asked with a profile, which Hermes serves from another process", async () => {
  const api = new HermesApi({
    install: { bin: "/nowhere", agentDir: "/nowhere", home: "/nowhere" },
  });
  await assert.rejects(
    api.fetch("POST", "/api/plugins/novogent/audio/transcribe", { profile: "ada" }),
    /in the body/,
  );
});

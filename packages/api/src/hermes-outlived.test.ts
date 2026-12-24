import assert from "node:assert/strict";
import {
  appendFileSync,
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { HermesHub } from "@novogent/hermes";

import { lookForOldGateway, outlivedSince } from "./hermes-outlived";

test("a gateway older than the installed Hermes restarts at the second look, once no Bot works", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "ng-outlived-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const calls = join(folder, "calls");
  const state = join(folder, "state");
  const bin = join(folder, "hermes");
  writeFileSync(calls, "");
  // Hermes refuses a restart without a terminal while a session is live.
  writeFileSync(
    bin,
    `#!/bin/sh
echo "$*" >> "${calls}"
. "${state}"
case "$*" in
  *ensure*) echo "{\\"state\\":\\"ready\\",\\"client_code_sha\\":\\"new\\",\\"endpoint\\":{\\"code_sha\\":\\"$CODE\\"}}" ;;
  *restart*) [ "$BUSY" = 1 ] && exit 1; echo "CODE=new" >> "${state}" ;;
esac
`,
  );
  chmodSync(bin, 0o755);
  writeFileSync(state, "CODE=old\nBUSY=1\n");
  const hub = new HermesHub({ install: { bin, agentDir: folder, home: folder } });
  t.mock.method(hub.api, "request", async () => {
    throw new Error("no messaging here");
  });
  const restarts = () => readFileSync(calls, "utf8").split("restart --detach").length - 1;
  const look = () => lookForOldGateway(hub, () => {});

  assert.equal(await look(), true);
  assert.equal(restarts(), 0, "Hermes's own update may still restart it");
  assert.ok(outlivedSince(hub));
  assert.equal(await look(), true, "a Bot works");
  assert.equal(restarts(), 1);
  appendFileSync(state, "BUSY=0\n");
  assert.equal(await look(), false);
  assert.equal(outlivedSince(hub), null);
  assert.equal(await look(), false);
  assert.equal(restarts(), 2, "a current gateway is left alone");
});

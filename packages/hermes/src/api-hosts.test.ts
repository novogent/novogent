import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { recordHost, stopOrphanedHosts } from "./api-hosts.ts";

// Stands in for `hermes serve --isolated`: a detached process whose command line reads like one.
function fakeHost() {
  return spawn(
    process.execPath,
    ["-e", "setInterval(() => {}, 1000)", "serve", "--isolated", "x"],
    {
      detached: true,
      stdio: "ignore",
    },
  );
}

test("a host whose server is gone is stopped, and one whose server runs is left alone", async () => {
  const home = mkdtempSync(join(tmpdir(), "novogent-api-hosts-"));
  const orphan = fakeHost();
  const kept = fakeHost();
  try {
    const gone = spawn(process.execPath, ["-e", ""]);
    await once(gone, "exit");
    recordHost({ home }, orphan.pid ?? 0);
    recordHost({ home }, kept.pid ?? 0);
    // The orphan's record names a server that already exited; the other names this test.
    const records = join(home, "novogent", "api-hosts");
    writeFileSync(join(records, `${orphan.pid}.json`), JSON.stringify({ owner: gone.pid }));

    const stopped = once(orphan, "exit");
    stopOrphanedHosts({ home });
    await stopped;
    assert.equal(existsSync(join(records, `${orphan.pid}.json`)), false);
    assert.equal(kept.exitCode, null);
    assert.equal(existsSync(join(records, `${kept.pid}.json`)), true);
  } finally {
    orphan.kill("SIGKILL");
    kept.kill("SIGKILL");
    rmSync(home, { recursive: true, force: true });
  }
});

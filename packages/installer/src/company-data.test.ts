import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";

import {
  dataFolderIn,
  holdInstallation,
  isStartRefused,
  markCompanyStarted,
  requireCompanyData,
} from "./company-data.ts";
import { layoutOf } from "./layout.ts";

function folder(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), "novogent-data-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const { database, secret } = layoutOf(home);
  mkdirSync(join(home, "data"));
  return { home, database, secret, url: `file:${database}` };
}

/** A database with the accounts table, and an account in it when `account` says so. */
function makeDatabase(file: string, account: boolean) {
  const database = new DatabaseSync(file);
  database.exec('CREATE TABLE "user" (id TEXT PRIMARY KEY)');
  if (account) database.exec("INSERT INTO \"user\" VALUES ('one')");
  database.close();
}

const refusal = (part: string) => (error: unknown) =>
  isStartRefused(error) && error.message.includes(part);

test("a company that had an account never starts empty, unless the owner asks for it", (t) => {
  const { home, database, url } = folder(t);
  makeDatabase(database, true);
  markCompanyStarted(home);
  assert.deepEqual(requireCompanyData({ home, url }), []);

  rmSync(database);
  assert.throws(() => requireCompanyData({ home, url }), refusal("it does not exist"));
  assert.equal(existsSync(database), false, "the check makes no database");
  makeDatabase(database, false);
  assert.throws(() => requireCompanyData({ home, url }), refusal("no account"));
  assert.match(requireCompanyData({ home, url, startNew: "yes" }).join(), /makes a new company/);
});

test("a first start that stopped half way starts again, and an older installation's kept copy stops one", (t) => {
  const { home, database, secret, url } = folder(t);
  writeFileSync(secret, "made by the start that stopped");
  writeFileSync(join(home, "workspaces.json"), '{"schema":1,"primary":"main","workspaces":[]}');
  makeDatabase(database, false);
  assert.deepEqual(requireCompanyData({ home, url }), []);

  // Something that may be a company's only tells the log.
  writeFileSync(join(home, "backup.json"), "{}");
  assert.match(requireCompanyData({ home, url }).join(), /backup\.json/);

  const kept = `${database}.before-update`;
  makeDatabase(kept, true);
  assert.throws(() => requireCompanyData({ home, url }), refusal(kept));
});

test("a second server waits, refuses while the first runs, and starts once it is killed", async (t) => {
  const { home } = folder(t);
  const file = join(home, "server.lock");
  const first = spawn(process.execPath, [
    "-e",
    `const { DatabaseSync } = require("node:sqlite");
     const db = new DatabaseSync(process.argv[1]);
     db.exec("BEGIN EXCLUSIVE");
     console.log("held");
     setInterval(() => db, 1000);`,
    file,
  ]);
  t.after(() => first.kill("SIGKILL"));
  await once(first.stdout, "data");
  await assert.rejects(
    holdInstallation(home, () => undefined, 0),
    refusal("another Novogent server is already running"),
  );
  const waiting = holdInstallation(home, () => undefined, 20_000);
  first.kill("SIGKILL");
  await waiting;
});

test("a container's data folder is kept on a named volume or host folder and lost elsewhere", () => {
  const root = "700 600 0:55 / / rw,relatime - overlay overlay rw,lowerdir=/a";
  const mount = (source: string, point: string, type = "ext4") =>
    `701 700 8:1 ${source} ${point} rw,relatime shared:1 - ${type} /dev/sda1 rw`;
  const at = (...lines: string[]) =>
    dataFolderIn([root, ...lines].join("\n"), "/opt/data/.novogent");
  assert.equal(
    at(mount("/var/lib/docker/volumes/novogent_novogent-data/_data", "/opt/data")),
    "kept",
  );
  assert.equal(at(mount("/srv/my\\040company", "/opt/data")), "kept");
  assert.equal(at(), "lost");
  assert.equal(at(mount(`/var/lib/docker/volumes/${"0a".repeat(32)}/_data`, "/opt/data")), "lost");
  assert.equal(at(mount("/", "/opt/data", "tmpfs")), "lost");
  assert.equal(dataFolderIn("", "/opt/data/.novogent"), "unknown");
});

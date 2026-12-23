import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { createClient } from "@libsql/client";

import { takeTurns } from "./turns.ts";

test("writes that meet an open transaction wait for it, and a read does not", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "novogent-wait-"));
  const client = takeTurns(createClient({ url: `file:${join(dir, "wait.db")}` }));
  t.after(() => {
    client.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const count = async () => (await client.execute("select * from note")).rows.length;
  await client.execute("create table note (text text)");

  const first = await client.transaction("write");
  await first.execute("insert into note values ('first')");
  const others = Promise.all([
    client.execute("insert into note values ('second')"),
    client.batch(["insert into note values ('third')"], "write"),
    client.transaction("deferred").then(async (open) => {
      await open.execute("insert into note values ('fourth')");
      await open.commit();
    }),
  ]);
  assert.equal(await count(), 0);
  await first.commit();
  await others;
  assert.equal(await count(), 4);

  // A write that fails gives its turn on.
  await assert.rejects(client.execute("insert into nowhere values (1)"), /no such table/);
  const undone = await client.transaction("write");
  await undone.rollback();
  await client.execute("insert into note values ('fifth')");
  assert.equal(await count(), 5);
});

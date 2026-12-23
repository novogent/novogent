import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { Hono } from "hono";

import { serveWebApp } from "./web-app";

test("the web app's files name no date a proxy could take for an unchanged file", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "novogent-web-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "assets"));
  writeFileSync(join(root, "index.html"), "<!doctype html><title>app</title>");
  writeFileSync(join(root, "sw.js"), "self.version = 1;");
  writeFileSync(join(root, "assets", "shell-abc.js"), "export {};");
  const app = new Hono();
  // The server's own middleware sets headers before a file answers, as cross-origin rules do.
  app.use(async (c, next) => {
    c.res.headers.set("vary", "Origin");
    await next();
  });
  serveWebApp(app, root);

  const worker = await app.request("/sw.js");
  assert.equal(worker.status, 200);
  assert.equal(worker.headers.get("last-modified"), null);
  assert.equal(worker.headers.get("cache-control"), "no-cache");
  assert.equal(worker.headers.get("vary"), "Origin");
  assert.equal(await worker.text(), "self.version = 1;");

  const asset = await app.request("/assets/shell-abc.js");
  assert.equal(asset.headers.get("last-modified"), null);
  assert.match(asset.headers.get("cache-control") ?? "", /immutable/);

  assert.equal((await app.request("/assets/gone.js")).status, 404);
  assert.match(await (await app.request("/bots/ada")).text(), /<title>app<\/title>/);
});

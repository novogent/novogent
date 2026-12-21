import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { HermesHub } from "@novogent/hermes";

import { AppRefused } from "../apps/refusal";
import { APP_BACKEND_LIMITS, APP_BUILD_LIMITS, APP_MANIFEST } from "../schemas/apps";
import {
  appSourceAction,
  appSourceResult,
  executeAppSource,
  unpackSource,
} from "./app-source-actions";

const action = { op: "pack", folder: "apps/notes" } as const;
const manifest = { name: "notes", title: "Notes", backend: "server" };
const index = { path: "index.html", base64: "SGk=" };
const entry = { path: "app.py", base64: "Cg==" };
const archive = { op: "pack", ok: true, manifest, built: [index], server: [entry] };

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "novogent-source-"));
  const cwd = join(root, "workspace");
  const hub = new HermesHub({ cwd, install: { home: root, agentDir: root, bin: "/nonexistent" } });
  t.after(async () => {
    await hub.close();
    await rm(root, { recursive: true, force: true });
  });
  const source = join(cwd, action.folder);
  const build = join(source, "dist");
  await mkdir(build, { recursive: true });
  await mkdir(join(source, "server"), { recursive: true });
  await writeFile(join(source, APP_MANIFEST), JSON.stringify(manifest));
  await writeFile(join(build, index.path), "Hi");
  await writeFile(join(source, "server", entry.path), "\n");
  return { source, build, hub };
}

test("the source host packs only the build and declared server files, in path order", async (t) => {
  const { source, build, hub } = await fixture(t);
  const bytes = Buffer.from([255, 0, 1]);
  await writeFile(join(build, "asset.bin"), bytes);
  await writeFile(join(build, "asset.map"), "map");
  await writeFile(join(build, ".hidden"), "private");
  await writeFile(join(source, "server", "cache.pyc"), "cache");
  const reply = await executeAppSource(hub, "ada", action);
  assert.ok(reply.ok);
  assert.deepEqual(reply.built, [{ path: "asset.bin", base64: bytes.toString("base64") }, index]);
  assert.deepEqual(reply.server, [entry]);
  const unpacked = unpackSource(JSON.parse(JSON.stringify(reply)));
  assert.equal(unpacked.manifest.build, "dist");
  assert.deepEqual(unpacked.built[0]?.bytes, bytes);
  assert.deepEqual(unpacked.server[0]?.bytes, Buffer.from("\n"));
});

test("a source refusal never returns the folder, manifest text or a linked file", async (t) => {
  const { source, build, hub } = await fixture(t);
  const marker = randomUUID();
  await writeFile(join(source, "private"), marker);
  await symlink(join(source, "private"), join(build, "link"));
  const linked = await executeAppSource(hub, "ada", action);
  assert.deepEqual(linked, { op: "pack", ok: false, reason: "invalidSource" });
  await writeFile(join(source, APP_MANIFEST), marker);
  const malformed = await executeAppSource(hub, "ada", action);
  assert.deepEqual(malformed, { op: "pack", ok: false, reason: "invalidManifest" });
  assert.throws(() => unpackSource({ ...malformed, field: marker }), AppRefused);
  assert.equal(appSourceResult.safeParse({ ...malformed, message: source }).success, false);
  assert.equal(appSourceAction.safeParse({ ...action, profile: "other" }).success, false);
  assert.equal(appSourceAction.safeParse({ ...action, folder: "../outside" }).success, false);
});

test("unpacking rejects malformed manifests, paths, duplicates and noncanonical bytes", () => {
  for (const patch of [
    { manifest: { ...manifest, build: "../outside" } },
    { manifest: { ...manifest, backend: "dist/private" } },
    { manifest: { ...manifest, bot: "ada" } },
    { manifest: { ...manifest, additional: true } },
    { built: [] },
    { built: [index, index] },
    { built: [index, { ...index, path: "before.js" }] },
    { built: [index, { ...index, path: "index.html/file" }] },
    { built: [{ ...index, symlink: "other" }] },
    { built: [{ ...index, base64: "SGk" }] },
    { built: [{ ...index, base64: "SGn=" }] },
    { built: [{ ...index, base64: "!!!!" }] },
    { manifest: { name: "notes", title: "Notes" } },
    { server: [] },
    { server: [entry, { ...entry, path: "manifest.json" }] },
    { server: [entry, { ...entry, path: "novogent_entry.py" }] },
    { server: [entry, { ...entry, path: "bin/cache.pyc" }] },
  ]) {
    assert.throws(() => unpackSource({ ...archive, ...patch }), AppRefused);
  }
  for (const path of [
    "/outside",
    "../outside",
    "a\\b",
    "a/.env",
    "a//b",
    "a/./b",
    "a.map",
    "__proto__",
  ]) {
    const built = [index, { path, base64: "" }].sort((a, b) => (a.path < b.path ? -1 : 1));
    assert.throws(() => unpackSource({ ...archive, built }), AppRefused, path);
  }
});

test("the receiving host enforces counts, per-file bytes and combined bytes", () => {
  for (const [part, limits, required] of [
    ["built", APP_BUILD_LIMITS, index],
    ["server", APP_BACKEND_LIMITS, entry],
  ] as const) {
    const files = Array.from({ length: limits.files }, (_, i) => ({
      path: `z${String(i).padStart(4, "0")}`,
      base64: "",
    }));
    assert.throws(() => unpackSource({ ...archive, [part]: [required, ...files] }), AppRefused);
  }
  const large = Buffer.alloc(APP_BACKEND_LIMITS.fileBytes + 1).toString("base64");
  assert.throws(
    () => unpackSource({ ...archive, server: [{ ...entry, base64: large }] }),
    AppRefused,
  );
  const full = Buffer.alloc(APP_BACKEND_LIMITS.fileBytes).toString("base64");
  const server = [
    entry,
    ...Array.from(
      { length: APP_BACKEND_LIMITS.totalBytes / APP_BACKEND_LIMITS.fileBytes },
      (_, i) => ({ path: `z${i}`, base64: full }),
    ),
  ];
  assert.throws(() => unpackSource({ ...archive, server }), AppRefused);
});

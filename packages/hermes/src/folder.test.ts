import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { z } from "zod";

import { HermesApiError } from "./api";
import {
  erase,
  FolderRefused,
  FolderUnavailable,
  list,
  readPage,
  readText,
  saveOnce,
  TextChanged,
  versionOnDisk,
  writeText,
} from "./folder";

// The API host's answers as Hermes 0.23.4 gives them for `/api/files` with
// HERMES_DASHBOARD_FILES_ROOT set, and as Novogent's plugin gives them under /files.

const ROOT = "/srv/company";

/** A stand-in for the API host: `answer` is what it sends for the path, parsed by the caller's schema. */
function host(answer: (path: string, query: Record<string, unknown>) => unknown) {
  const calls: { path: string; query: Record<string, unknown> }[] = [];
  return {
    calls,
    api: {
      request<T>(
        _method: string,
        path: string,
        request: { schema: z.ZodType<T>; query?: Record<string, unknown> },
      ): Promise<T> {
        const query = request.query ?? {};
        calls.push({ path, query });
        return Promise.resolve()
          .then(() => answer(path, query))
          .then((json) => request.schema.parse(json));
      },
      fetch: () => Promise.reject(new Error("not used")),
    },
  };
}

const refused = (status: number, detail: string) => () => {
  throw new HermesApiError(`Hermes API GET answered ${status}: ${detail}`, status, { detail });
};

const managed = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  path: `${ROOT}/docs/${name}`,
  is_directory: false,
  size: 12,
  mtime: 1_800_000_000.5,
  mime_type: "text/plain",
  ...extra,
});

test("an open file's version is read from the disk, and a missing one is told apart", async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "novogent-version-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "plan.md"), "plan");
  const api = { filesRoot: root };
  const { mtimeMs } = await stat(join(root, "plan.md"));
  assert.deepEqual(await versionOnDisk(api, "plan.md"), { at: Math.round(mtimeMs), size: 4 });
  await assert.rejects(
    versionOnDisk(api, "none.md"),
    (error) => error instanceof FolderRefused && error.reason === "missing",
  );
});

test("a recording is erased past the trash, and a folder is never erased", async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "novogent-erase-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "uploads"));
  await writeFile(join(root, "uploads", "job.mp4"), "frames");
  const api = { filesRoot: root };
  await assert.rejects(erase(api, "uploads"), FolderRefused);
  await erase(api, "uploads/job.mp4");
  assert.deepEqual(await readdir(root, { recursive: true }), ["uploads"]);
});

test("a folder lists from Hermes, as paths inside the working folder without broken links", async () => {
  const { api, calls } = host((path) =>
    path === "/api/files"
      ? {
          path: `${ROOT}/docs`,
          parent: ROOT,
          entries: [
            managed("drafts", { is_directory: true, size: null }),
            managed("Plan.md"),
            managed("gone.txt", { broken_link: true, size: null, mtime: null }),
          ],
          root: ROOT,
          locked_root: ROOT,
          can_change_path: false,
        }
      : { counts: { drafts: 3 } },
  );
  assert.deepEqual(await list(api, "docs"), [
    {
      path: "docs/drafts",
      name: "drafts",
      folder: true,
      size: null,
      at: 1_800_000_000_500,
      items: 3,
    },
    {
      path: "docs/Plan.md",
      name: "Plan.md",
      folder: false,
      size: 12,
      at: 1_800_000_000_500,
      items: null,
    },
  ]);
  assert.deepEqual(calls, [
    { path: "/api/files", query: { path: "docs" } },
    { path: "/api/plugins/novogent/files/counts", query: { path: "docs" } },
  ]);
});

test("a Hermes without a working folder has no files to list", async () => {
  const { api } = host(() => ({ path: "/", entries: [], root: null }));
  await assert.rejects(list(api, ""), FolderUnavailable);
});

test("a folder Hermes refuses for a link leading out of it lists through the plugin", async () => {
  const { api, calls } = host((path) => {
    if (path === "/api/files") return refused(403, "Path outside managed files root")();
    // A count that fails leaves the folders uncounted but the listing whole.
    if (path.endsWith("/counts")) return refused(500, "Internal Server Error")();
    return {
      entries: [
        { path: "docs/old", name: "old", folder: true, size: null, mtime: 1.5 },
        { path: "docs/Plan.md", name: "Plan.md", folder: false, size: 12, mtime: 1.5 },
      ],
    };
  });
  assert.deepEqual(await list(api, "docs"), [
    { path: "docs/old", name: "old", folder: true, size: null, at: 1500, items: null },
    { path: "docs/Plan.md", name: "Plan.md", folder: false, size: 12, at: 1500, items: null },
  ]);
  assert.deepEqual(
    calls.map((call) => call.path),
    ["/api/files", "/api/plugins/novogent/files/counts", "/api/plugins/novogent/files/list"],
  );
});

test("a folder outside the working folder stays refused, and a missing one is missing", async () => {
  const outside = host(refused(403, "Path outside the working folder"));
  await assert.rejects(
    list(outside.api, "docs/link"),
    (error) => error instanceof FolderRefused && error.reason === "outside",
  );
  const missing = host(refused(404, "Path not found"));
  await assert.rejects(
    list(missing.api, "nothing"),
    (error) => error instanceof FolderRefused && error.reason === "missing",
  );
  assert.deepEqual(
    missing.calls.map((call) => call.path),
    ["/api/files", "/api/plugins/novogent/files/counts"],
  );
});

test("a text file saves to its place in the working folder only while it holds what was opened", async (t) => {
  const base = await realpath(await mkdtemp(join(tmpdir(), "novogent-company-save-")));
  t.after(() => rm(base, { recursive: true, force: true }));
  const root = join(base, "work");
  const file = join(root, "docs", "Plan.md");
  await mkdir(join(root, "docs"), { recursive: true });
  let disk = "# Plan\n";
  await writeFile(file, disk);
  await symlink(file, join(root, "alias.md"));
  const writes: unknown[] = [];
  const api = {
    filesRoot: root,
    request<T>(
      method: string,
      path: string,
      request: { schema: z.ZodType<T>; query?: Record<string, unknown>; body?: unknown },
    ): Promise<T> {
      if (method === "POST") {
        writes.push({ path, body: request.body });
        disk = z.object({ content: z.string() }).parse(request.body).content;
        return Promise.resolve(request.schema.parse({ ok: true, byteSize: disk.length }));
      }
      assert.deepEqual(request.query, { path: file });
      return Promise.resolve(
        request.schema.parse({
          binary: false,
          byteSize: disk.length,
          text: disk,
          truncated: false,
        }),
      );
    },
  };
  const opened = await readText(api, "docs/Plan.md");
  assert.equal(opened.editable, true);
  await writeText(api, "docs/Plan.md", "# Plan\nmore\n", opened.version);
  assert.deepEqual(writes, [
    {
      path: "/api/fs/write-text",
      body: { path: file, content: "# Plan\nmore\n" },
    },
  ]);
  await assert.rejects(writeText(api, "docs/Plan.md", "stale", opened.version), TextChanged);
  await assert.rejects(readText(api, "docs/.env"), FolderRefused);
  await assert.rejects(readText(api, ".git/config"), FolderRefused);
  assert.equal(writes.length, 1);

  const version = (await readText(api, "docs/Plan.md")).version;
  const results = await Promise.allSettled([
    writeText(api, "docs/Plan.md", "one", version),
    writeText({ ...api }, "alias.md", "two", version),
  ]);
  assert.equal(results.filter((row) => row.status === "fulfilled").length, 1);
  assert.ok(results.some((row) => row.status === "rejected" && row.reason instanceof TextChanged));
  assert.equal(writes.length, 2);
  assert.ok(disk === "one" || disk === "two");
});

test("a link to a secret or another workspace never reaches the text reader", async (t) => {
  const base = await mkdtemp(join(tmpdir(), "novogent-company-link-"));
  t.after(() => rm(base, { recursive: true, force: true }));
  const root = join(base, "work");
  await mkdir(root);
  for (const [name, path] of [
    ["private.md", join(root, ".env")],
    ["other.md", join(base, "other.md")],
  ] as const) {
    await writeFile(path, "private");
    await symlink(path, join(root, name));
    const { api, calls } = host(() => {
      throw new Error("Must not call Hermes");
    });
    await assert.rejects(readText({ ...api, filesRoot: root }, name), FolderRefused);
    assert.equal(calls.length, 0);
  }
});

test("a file sent twice lands once, and another one of its name beside it", async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "novogent-sent-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  const uploads = join(root, "uploads");
  await mkdir(uploads);
  let sent: Uint8Array<ArrayBuffer> = new Uint8Array();
  const id = "a".repeat(24);
  const progress = { id, path: "uploads/plan.txt", size: 0, offset: 0 };
  const { api } = host(async (path) => {
    const names = await readdir(uploads);
    const described = (name: string) => ({
      name,
      path: join(uploads, name),
      is_directory: false,
      size: 3,
      mtime: 1,
    });
    if (path === "/api/files") return { path: uploads, root, entries: names.map(described) };
    if (path === "/api/files/mkdir")
      return { root, entry: { ...described("uploads"), path: uploads, is_directory: true } };
    if (!path.endsWith("/finish")) return progress;
    const name = names.length ? `plan (${names.length + 1}).txt` : "plan.txt";
    await writeFile(join(uploads, name), sent);
    return { entry: { path: `uploads/${name}`, name, folder: false, size: 3, mtime: 1 } };
  });
  const folder = {
    ...api,
    filesRoot: root,
    fetch: async (_method: string, _path: string, request?: { body?: unknown }) => {
      if (request?.body instanceof Uint8Array) sent = new Uint8Array(request.body);
      return Response.json(progress);
    },
  };
  const send = (text: string) =>
    saveOnce(folder, "uploads/plan.txt", new Uint8Array(Buffer.from(text)));
  const both = await Promise.all([send("one"), send("one")]);
  assert.deepEqual(
    both.map((entry) => entry.name),
    ["plan.txt", "plan.txt"],
  );
  assert.equal((await send("two")).name, "plan (2).txt");
  assert.equal((await send("two")).name, "plan (2).txt");
  assert.deepEqual((await readdir(uploads)).sort(), ["plan (2).txt", "plan.txt"]);
});

test("a page of the working folder comes with the pictures it names from the folder only", async () => {
  const base = await mkdtemp(join(tmpdir(), "novogent-folder-page-"));
  const root = join(base, "company");
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  try {
    await mkdir(join(root, "shop", "img"), { recursive: true });
    await mkdir(join(root, ".git"));
    await writeFile(join(root, "shop", "img", "01.png"), png);
    await writeFile(join(root, ".git", "kept.png"), png);
    await writeFile(join(base, "outside.png"), png);
    await symlink(join(base, "outside.png"), join(root, "shop", "img", "linked.png"));
    const untouched = `<img src="img/linked.png"><img src="../.git/kept.png"><img src="../../outside.png">`;
    await writeFile(join(root, "shop", "index.html"), `<img src="img/01.png">${untouched}`);
    const api = { filesRoot: root };
    assert.equal(
      await readPage(api, "shop/index.html"),
      `<img src="data:image/png;base64,${png.toString("base64")}">${untouched}`,
    );
    for (const path of ["shop/img/01.png", "../outside.html", "shop/none.html"])
      await assert.rejects(readPage(api, path), FolderRefused, path);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});

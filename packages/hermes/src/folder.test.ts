import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { z } from "zod";

import { HermesApiError } from "./api";
import {
  FolderRefused,
  FolderUnavailable,
  list,
  readPage,
  readText,
  TextChanged,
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

test("a text file saves to its place in the working folder only while it holds what was opened", async () => {
  let disk = "# Plan\n";
  const writes: unknown[] = [];
  const api = {
    filesRoot: ROOT,
    request<T>(
      method: string,
      path: string,
      request: { schema: z.ZodType<T>; query?: Record<string, unknown>; body?: unknown },
    ): Promise<T> {
      if (method === "POST") {
        writes.push({ path, body: request.body });
        disk = (request.body as { content: string }).content;
        return Promise.resolve(request.schema.parse({ ok: true, byteSize: disk.length }));
      }
      assert.deepEqual(request.query, { path: `${ROOT}/docs/Plan.md` });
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
      body: { path: `${ROOT}/docs/Plan.md`, content: "# Plan\nmore\n" },
    },
  ]);
  await assert.rejects(writeText(api, "docs/Plan.md", "stale", opened.version), TextChanged);
  await assert.rejects(readText(api, "docs/.env"), FolderRefused);
  await assert.rejects(readText(api, ".git/config"), FolderRefused);
  assert.equal(writes.length, 1);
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

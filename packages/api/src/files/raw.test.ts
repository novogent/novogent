import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesApiError, type HermesHub } from "@novogent/hermes";

import { testAccess } from "../access/access.fixtures";
import { serveFolderFile } from "./raw";

const access = testAccess([], true);

type Call = { path: string; query: unknown; headers: Record<string, string> };

/** A hub whose Hermes answers `answer` for each read and records what it was asked. */
function hubAnswering(answer: (call: Call) => Response) {
  const calls: Call[] = [];
  const hub = {
    api: {
      fetch: async (
        _method: string,
        path: string,
        init: { query?: unknown; headers?: Record<string, string> },
      ) => {
        const call = { path, query: init.query, headers: init.headers ?? {} };
        calls.push(call);
        return answer(call);
      },
    },
  } as unknown as HermesHub;
  return { calls, hermes: async () => hub };
}

const refused = (status: number, detail = "no") =>
  Promise.reject(new HermesApiError(`answered ${status}`, status, { detail }));

const read = (path: string, init: RequestInit = {}, query = "") =>
  new Request(`http://server/files/raw?path=${encodeURIComponent(path)}${query}`, init);

test("only an owner reads, and only inside the working folder", async () => {
  const { calls, hermes } = hubAnswering(() => new Response("x"));
  assert.equal((await serveFolderFile(read("a.txt"), { access: null, hermes })).status, 401);
  const member = await serveFolderFile(read("a.txt"), { access: testAccess(), hermes });
  assert.equal(member.status, 404);
  for (const path of ["../a.txt", "/etc/passwd", "docs/../../a", "a\\b", ""]) {
    const answer = await serveFolderFile(read(path), { access, hermes });
    assert.equal(answer.status, 400, path);
  }
  assert.equal(calls.length, 0, "nothing reached Hermes");
});

test("a page or picture a Bot wrote is shown as plain text, never run", async () => {
  const { hermes } = hubAnswering(() => new Response("<script>alert(1)</script>"));
  for (const name of ["page.html", "logo.svg", "notes.md"]) {
    const answer = await serveFolderFile(read(`docs/${name}`), { access, hermes });
    assert.equal(answer.headers.get("content-type"), "text/plain; charset=utf-8", name);
    assert.equal(answer.headers.get("x-content-type-options"), "nosniff");
    assert.match(answer.headers.get("content-security-policy") ?? "", /sandbox/);
  }
});

test("pictures and media open in place, other files download", async () => {
  const { hermes } = hubAnswering(() => new Response("bytes"));
  const picture = await serveFolderFile(read("Çizim.png"), { access, hermes });
  assert.equal(picture.headers.get("content-type"), "image/png");
  assert.equal(
    picture.headers.get("content-disposition"),
    "inline; filename*=UTF-8''%C3%87izim.png",
  );
  const archive = await serveFolderFile(read("backup.zip"), { access, hermes });
  assert.equal(archive.headers.get("content-type"), "application/octet-stream");
  assert.match(archive.headers.get("content-disposition") ?? "", /^attachment;/);
});

test("a range reaches Hermes and its part comes back", async () => {
  const { calls, hermes } = hubAnswering(
    () =>
      new Response("abc", {
        status: 206,
        headers: { "content-range": "bytes 0-2/10", "content-length": "3" },
      }),
  );
  const answer = await serveFolderFile(read("clip.mp4", { headers: { range: "bytes=0-2" } }), {
    access,
    hermes,
  });
  assert.equal(answer.status, 206);
  assert.equal(answer.headers.get("content-range"), "bytes 0-2/10");
  assert.equal(await answer.text(), "abc");
  assert.deepEqual(calls[0]?.headers, { range: "bytes=0-2" });
  assert.equal(calls[0]?.path, "/api/files/download");
});

test("a file over Hermes's 100 MB cap is read through the plugin", async () => {
  const { calls, hermes } = hubAnswering((call) =>
    call.path === "/api/files/download"
      ? (refused(413) as unknown as Response)
      : new Response("big"),
  );
  const answer = await serveFolderFile(read("big.bin"), { access, hermes });
  assert.equal(await answer.text(), "big");
  assert.deepEqual(
    calls.map((call) => call.path),
    ["/api/files/download", "/api/plugins/novogent/files/raw"],
  );
});

test("Hermes's refusals answer as missing, not allowed or no working folder", async () => {
  for (const [status, expected] of [
    [404, 404],
    [403, 403],
    [400, 403],
    [503, 503],
    [416, 416],
  ] as const) {
    const { hermes } = hubAnswering(() => refused(status) as unknown as Response);
    const answer = await serveFolderFile(read("a.txt"), { access, hermes });
    assert.equal(answer.status, expected, String(status));
  }
});

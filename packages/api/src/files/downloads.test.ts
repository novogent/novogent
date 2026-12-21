import { serveBotImage } from "../bot-image";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { call } from "@orpc/server";

import { enrollmentFixture } from "../company/enrollment.fixtures";
import { appRouter } from "../routers";
import { CHUNK_BYTES, digest } from "./attachments";
import { Download, chunks } from "./downloads";

test("the Files list separates namesakes, serves only grants from the issuing home and marks partial reads", async (t) => {
  const { db, owner, installations, connect, second, roster } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  const id = await installations.attachRemote(connect());
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
  };
  const [one, two] = await roster();
  assert.ok(one && two);
  const root = await mkdtemp(join(tmpdir(), "novogent-files-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const content = "2".repeat(CHUNK_BYTES * 4 + 9);
  for (const [index, hub] of [primary, second].entries()) {
    const home = join(root, String(index));
    await mkdir(join(home, "cache"), { recursive: true });
    const path = join(home, "cache", "notes.txt");
    await writeFile(path, index === 0 ? "primary" : content);
    Object.assign(hub.install, { home });
    Object.assign(hub.bot("default"), {
      call: async () => ({
        profiles: [{ name: "default", is_default: true, canonical_session: { id: "main" } }],
      }),
      transcript: async () => ({
        rows: [{ role: "assistant", text: `MEDIA:${path}`, timestamp: 10 + index }],
        nextCursor: null,
      }),
    });
  }
  const list = () => call(appRouter.files.handedOver, undefined, { context });
  const read = (botId: string, path: string) =>
    call(appRouter.files.deliverable, { botId, path }, { context });
  const first = await list();
  assert.equal(first.partial, false);
  assert.equal(first.files.length, 2);
  const [remote, local] = first.files;
  assert.ok(remote && local);
  assert.equal(remote.botId, two.id);
  assert.equal(local.botId, one.id);
  assert.ok(!remote.path.includes("/") && !remote.folderPath);
  assert.equal((await read(two.id, remote.path)).size, content.length);
  assert.equal(await (await read(one.id, local.path)).text(), "primary");
  await assert.rejects(read(one.id, remote.path), { code: "NOT_FOUND" });
  await assert.rejects(read(two.id, local.path), { code: "NOT_FOUND" });
  const absolute = join(root, "1", "cache", "notes.txt");
  await assert.rejects(read(two.id, absolute), { code: "NOT_FOUND" });
  await writeFile(absolute, "3".repeat(content.length));
  await assert.rejects(read(two.id, remote.path), { code: "NOT_FOUND" });
  const next = (await list()).files[0];
  assert.ok(next);
  await installations.disconnect(id);
  const partial = await list();
  assert.equal(partial.partial, true);
  assert.deepEqual(partial.files, [local]);
  await installations.attachRemote(connect(), id);
  await assert.rejects(read(two.id, next.path), { code: "NOT_FOUND" });
});

test("signed portrait reads keep namesakes and their ETags separate after disconnect", async (t) => {
  const { installations, connect, second, roster } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  const id = await installations.attachRemote(connect());
  const [one, two] = await roster();
  assert.ok(one && two);
  const png = Buffer.from("89504e470d0a1a0a", "hex");
  let reads = 0;
  let invalid = false;
  for (const [index, hub] of [primary, second].entries()) {
    Object.assign(hub.bot("default"), {
      call: async (method: string, input: unknown) => {
        reads++;
        assert.equal(method, "profiles.get_asset");
        assert.deepEqual(input, { name: "default", asset: "avatar" });
        const data = Buffer.concat([png, Buffer.alloc(CHUNK_BYTES, index)]);
        return {
          found: true,
          data: invalid
            ? "data:image/png;base64,AAAA"
            : `data:image/png;base64,${data.toString("base64")}`,
        };
      },
    });
  }
  const get = (botId: string, signedIn = true, etag?: string) =>
    serveBotImage(
      new Request(`http://localhost/bot-images/${botId}`, {
        headers: etag ? { "if-none-match": etag } : {},
      }),
      { signedIn, installations, botId },
    );
  assert.equal((await get(two.id, false)).status, 401);
  assert.equal(reads, 0);
  const own = await get(one.id);
  const etag = own.headers.get("etag");
  assert.ok(etag);
  const remote = await get(two.id, true, etag);
  assert.equal(remote.status, 200);
  assert.equal(remote.headers.get("content-type"), "image/png");
  assert.equal(new Uint8Array(await remote.arrayBuffer()).at(-1), 1);
  assert.equal(new Uint8Array(await own.arrayBuffer()).at(-1), 0);
  const other = remote.headers.get("etag");
  assert.ok(other);
  assert.equal((await get(two.id, true, other)).status, 304);
  invalid = true;
  assert.equal((await get(two.id)).status, 404);
  await installations.disconnect(id);
  assert.equal((await get(two.id)).status, 503);
});

test("a workspace-relative attachment stays on the companion and expires when replaced", async (t) => {
  const { db, owner, installations, connect, second, roster } = await enrollmentFixture(t);
  await installations.attachRemote(connect());
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
  };
  const [, other] = await roster();
  assert.ok(other);
  const workspace = await mkdtemp(join(tmpdir(), "novogent-relative-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const root = join(workspace, ".hermes", "attachments");
  await mkdir(root, { recursive: true });
  const bot = second.bot("default");
  Object.defineProperty(bot, "workspace", { value: workspace });
  const path = ".hermes/attachments/notes.txt";
  bot.attachFile = async (bytes, name) => {
    await writeFile(join(workspace, path), bytes);
    return { name, path: join(workspace, path), refText: `@file:${path}` };
  };
  const botId = other.id;
  const read = () => call(appRouter.files.attachment, { botId, path }, { context });
  await assert.rejects(read(), { code: "NOT_FOUND" });
  await call(appRouter.bots.upload, { botId, file: new File(["local"], "notes.txt") }, { context });
  assert.equal(await (await read()).text(), "local");
  await writeFile(join(workspace, path), "changed");
  await assert.rejects(read(), { code: "NOT_FOUND" });
});

test("incomplete or modified downloads and a content type from another door are refused", () => {
  const data = Buffer.from("one");
  const [part] = chunks(data);
  assert.ok(part);
  const receipt = {
    type: "deliverable",
    name: "file.txt",
    hash: digest(data),
    size: data.length,
    mime: "application/octet-stream",
  } as const;
  const query = { door: "deliverable", path: "item" } as const;
  const download = new Download();
  assert.throws(() => download.finish(query, receipt));
  assert.throws(() => download.append({ ...part, offset: 1 }));
  download.append(part);
  assert.throws(() => download.append(part));
  assert.throws(() => download.finish(query, { ...receipt, hash: digest(Buffer.from("two")) }));
  assert.throws(() => download.finish(query, { ...receipt, mime: "text/html" }));
  assert.throws(() => download.finish({ ...query, door: "image" }, receipt));
});

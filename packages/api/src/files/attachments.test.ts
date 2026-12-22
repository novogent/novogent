import assert from "node:assert/strict";
import { test } from "node:test";

import { call } from "@orpc/server";

import { testConversation } from "../access/access.fixtures";
import { enrollmentFixture } from "../company/enrollment.fixtures";
import { appRouter } from "../routers";
import {
  Attachments,
  CHUNK_BYTES,
  MAX_UPLOAD_BYTES,
  digest,
  attachmentCommand,
  transferAttachment,
} from "./attachments";
import { stagedPath } from "./refs";

test("the selected home stages a multi-frame file and an image only in the selected topic", async (t) => {
  const { db, owner, installations, connect, second, roster } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  await installations.attachRemote(connect());
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
  };
  const [one, other] = await roster();
  assert.ok(one && other);
  const calls: string[] = [];
  const topic = "topic-1";
  await testConversation(db, owner.user.id, other.id, topic);
  const content = new Uint8Array(CHUNK_BYTES * 5 + 13);
  content.set([1, 2, 3], content.length - 3);
  const wrong = async (): Promise<never> => {
    throw new Error("primary was called");
  };
  Object.assign(primary.bot("default"), { attachFile: wrong, attachImage: wrong });
  const receiver = second.bot("default");
  receiver.attachFile = async (data, name, mime, session) => {
    assert.equal(digest(data), digest(content));
    assert.equal(session, topic);
    assert.equal(mime, "text/plain");
    calls.push(name);
    return { name, path: name, refText: `@file:` + name };
  };
  receiver.attachImage = async (data, name, session) => {
    assert.equal(session, topic);
    assert.equal(data.length, 3);
    calls.push(name);
    return { name, path: name, mime: "image/png" };
  };
  const upload = (file: File) =>
    call(appRouter.bots.upload, { botId: other.id, topic, file }, { context });
  const file = await upload(new File([content], "report.txt", { type: "text/plain" }));
  assert.ok(file.kind === "file" && file.name === "report.txt");
  const chat = { botId: other.id, topic };
  assert.equal(stagedPath(context, chat, file.ref), "@file:report.txt");
  for (const elsewhere of [{ botId: other.id }, { botId: one.id, topic }])
    assert.throws(() => stagedPath(context, elsewhere, file.ref), /Attach the file again/);
  assert.throws(() => stagedPath(context, chat, "@file:report.txt"), /Attach the file again/);
  const image = await upload(new File([content.slice(-3)], "a.png", { type: "image/png" }));
  assert.ok(image.kind === "image");
  assert.deepEqual(
    { ...image, path: stagedPath(context, chat, image.path) },
    { kind: "image", path: "a.png", mime: "image/png", name: "a.png", ref: null },
  );
  assert.deepEqual(calls, ["report.txt", "a.png"]);
});

test("incomplete, corrupted, replayed and cross-connection transfers never stage a file", async () => {
  const receiver = new Attachments();
  let invoked = false;
  const resolve = (): never => {
    invoked = true;
    throw new Error("unexpected attachment");
  };
  const contents = Buffer.from("abc");
  const fields = { name: "file.txt", mime: "text/plain", topic: null };
  const open = { op: "open", ...fields, size: contents.length, hash: digest(contents) } as const;
  assert.equal(attachmentCommand.safeParse({ ...open, size: MAX_UPLOAD_BYTES + 1 }).success, false);
  assert.equal(attachmentCommand.safeParse({ ...open, name: "../a" }).success, false);
  const { id } = await receiver.receive("a", open, resolve);
  const append = { op: "append", id, offset: 0, data: contents.toString("base64") } as const;
  const commit = { op: "commit", id } as const;
  await assert.rejects(receiver.receive("b", append, resolve));
  await assert.rejects(receiver.receive("a", { ...append, offset: 1 }, resolve));
  await receiver.receive("a", { ...append, data: Buffer.from("bad").toString("base64") }, resolve);
  await assert.rejects(receiver.receive("a", append, resolve));
  await assert.rejects(receiver.receive("b", commit, resolve));
  await assert.rejects(receiver.receive("a", commit, resolve));
  await assert.rejects(receiver.receive("a", commit, resolve));
  const interrupted = await receiver.receive("a", open, resolve);
  await assert.rejects(receiver.receive("a", { ...commit, id: interrupted.id }, resolve));
  let dropped = "";
  await assert.rejects(
    transferAttachment(contents, fields, async (part) => {
      if (part.op === "commit") throw new Error("connection lost");
      if (part.op === "discard") dropped = part.id;
      return receiver.receive("a", part, resolve);
    }),
    /connection lost/,
  );
  assert.ok(dropped);
  await assert.rejects(receiver.receive("a", { ...commit, id: dropped }, resolve));
  assert.equal(invoked, false);
});

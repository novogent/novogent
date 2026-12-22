import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { HermesHub } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import type { CaptureRequest } from "@novogent/installer/backup";
import { createRouterClient } from "@orpc/server";

import { CHUNK_BYTES, digest } from "../files/attachments";
import { NOVOGENT_VERSION } from "../version";
import { BindingError } from "./bindings";
import { PeerHost, peerDeadline, peerRequest, peerRouter, type PeerSession } from "./peer";
import { KEEP_FREE_BYTES } from "@novogent/installer/backup";
import { captureChunk, CaptureStream, receiveCapture } from "./recovery-stream";
import { RemoteHome } from "./remote";

const session: PeerSession = {
  company: randomUUID(),
  connection: randomUUID(),
  installation: "a".repeat(32),
  hermes: HERMES_MIN_VERSION,
  version: NOVOGENT_VERSION,
};
const request: CaptureRequest = {
  company: session.company,
  generation: randomUUID(),
  recipient: "fixture",
  home: {
    id: randomUUID(),
    identity: session.installation,
    primary: false,
    version: session.hermes,
    bindings: [{ botId: "b~" + "1".repeat(32), profile: "default", proof: "1:2:3" }],
  },
};

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "novogent-sealed-"));
  const workspace = join(root, "workspace");
  await mkdir(workspace);
  const hub = new HermesHub({
    install: { home: root, agentDir: "unused", bin: "unused", version: session.hermes },
    cwd: workspace,
  });
  hub.discover = async () => ({ identity: session.installation, profiles: [] });
  const lifetime = new AbortController();
  const host = new PeerHost(hub, session, { confirm: () => undefined });
  const client = createRouterClient(peerRouter, {
    context: { session, host, lifetime: lifetime.signal },
  });
  const remote = new RemoteHome(session, client, () => lifetime.abort());
  t.after(async () => {
    remote.close();
    await hub.close();
    await rm(root, { recursive: true, force: true });
  });
  return { host, remote, workspace, file: join(root, "sealed.age"), signal: lifetime.signal };
}

test("pairing cannot export a home or take its mark, and marks detect workspace changes", async (t) => {
  const { remote, file, signal, workspace, host } = await fixture(t);
  const capture = { kind: "capture", request } as const;
  assert.equal(peerDeadline(capture), 3_600_000);
  assert.equal(peerRequest.safeParse({ ...capture, file }).success, false);
  await remote.confirm(signal, false);
  await assert.rejects(remote.recoveryMark(signal), BindingError);
  await assert.rejects(host.execute(session, randomUUID(), capture, signal).next(), {
    code: "FORBIDDEN",
  });
  await remote.confirm(signal, true);
  const mark = await remote.recoveryMark(signal);
  assert.match(mark, /^[a-f0-9]{64}$/);
  await writeFile(join(workspace, "change"), "changed");
  assert.notEqual(await remote.recoveryMark(signal), mark);
  const home = request.home;
  for (const invalid of [
    { ...request, company: randomUUID() },
    { ...request, home: { ...home, identity: "b".repeat(32) } },
    { ...request, home: { ...home, primary: true, version: null } },
    { ...request, home: { ...home, version: "99.0.0" } },
  ]) {
    await assert.rejects(remote.capture(invalid, file, signal), { reason: "mismatch" });
    await assert.rejects(
      host.execute(session, randomUUID(), { kind: "capture", request: invalid }, signal).next(),
      { code: "FORBIDDEN" },
    );
  }
  await assert.rejects(stat(file), { code: "ENOENT" });
});

async function* sealed() {
  yield Buffer.alloc(CHUNK_BYTES + 1, 7);
  yield Buffer.from("sealed");
}

test("the peer writes bounded chunks to one exclusive private file before acknowledging", async (t) => {
  const { remote, host, file, signal } = await fixture(t);
  const sender = new CaptureStream();
  const offsets: number[] = [];
  host.execute = async function* (link, operation, command, live) {
    if (command.kind === "captureAck") {
      sender.acknowledge(link.connection, command);
      offsets.push(command.offset);
      yield command;
      return;
    }
    assert.equal(command.kind, "capture");
    assert.deepEqual(command.request, request);
    yield* sender.send(link.connection, operation, sealed(), live);
  };
  const capture = remote.capture(request, file, signal);
  await assert.rejects(remote.capture(request, file, signal), { reason: "duplicate" });
  await capture;
  assert.deepEqual(offsets, [CHUNK_BYTES, CHUNK_BYTES + 1, CHUNK_BYTES + 7]);
  if (process.platform !== "win32") assert.equal((await stat(file)).mode & 0o777, 0o600);
  await assert.rejects(remote.capture(request, file, signal), { code: "EEXIST" });
  assert.deepEqual(
    await readFile(file),
    Buffer.concat([Buffer.alloc(CHUNK_BYTES + 1, 7), Buffer.from("sealed")]),
  );
  const part = { offset: 0, data: Buffer.alloc(CHUNK_BYTES + 1).toString("base64") };
  assert.equal(captureChunk.safeParse({ kind: "captureChunk", part }).success, false);
});

test("an acknowledgement must match the waiting operation, connection and byte count", async () => {
  const controller = new AbortController();
  const sender = new CaptureStream();
  const operation = randomUUID();
  const first = sender.send(session.connection, operation, sealed(), controller.signal);
  assert.equal((await first.next()).done, false);
  const next = first.next();
  const other = sender.send(session.connection, randomUUID(), sealed(), controller.signal);
  await assert.rejects(other.next(), { reason: "duplicate" });
  const ack = { kind: "captureAck", capture: operation, offset: CHUNK_BYTES } as const;
  assert.throws(() => sender.acknowledge(randomUUID(), ack), BindingError);
  assert.throws(
    () => sender.acknowledge(session.connection, { ...ack, capture: randomUUID() }),
    BindingError,
  );
  assert.throws(() => sender.acknowledge(session.connection, { ...ack, offset: 1 }), BindingError);
  controller.abort();
  await assert.rejects(next, { name: "AbortError" });
  assert.throws(() => sender.acknowledge(session.connection, ack), BindingError);
});

test("an archive that would fill the server's disk stops there and leaves nothing behind", async (t) => {
  const { file, signal } = await fixture(t);
  const part = Buffer.alloc(CHUNK_BYTES, 7);
  const data = part.toString("base64");
  const receive = (chunks: number, spare: number) => {
    let left = KEEP_FREE_BYTES + spare;
    return receiveCapture(
      file,
      signal,
      async (write) => {
        for (let index = 0; index < chunks; index++) {
          await write({ data, offset: index * CHUNK_BYTES });
          left -= CHUNK_BYTES;
        }
        const all = Buffer.concat(Array.from({ length: chunks }, () => part));
        return { kind: "capture", size: all.length, hash: digest(all) };
      },
      async () => left,
    );
  };
  // The archive holds the part once more, and so what another machine sent before it.
  await assert.rejects(receive(2, 4 * CHUNK_BYTES - 1), { reason: "mismatch" });
  await assert.rejects(stat(file), { code: "ENOENT" });
  await writeFile(file + ".other", part);
  await assert.rejects(receive(2, 5 * CHUNK_BYTES - 1), { reason: "mismatch" });
  await receive(2, 5 * CHUNK_BYTES);
  assert.equal((await stat(file)).size, 2 * CHUNK_BYTES);
});

test("reject truncated, corrupt or trailing frames and remove only the partial output", async (t) => {
  const { remote, host, file, signal } = await fixture(t);
  const bytes = Buffer.from("sealed");
  const part = { data: bytes.toString("base64"), offset: 0 };
  const end = { kind: "capture", size: bytes.length, hash: digest(bytes) } as const;
  for (const defect of [
    "offset",
    "encoding",
    "size",
    "hash",
    "empty",
    "missing",
    "trailing",
    "ack",
  ]) {
    host.execute = async function* (_link, _operation, command) {
      if (command.kind === "captureAck") {
        yield defect === "ack" ? { ...command, capture: randomUUID() } : command;
        return;
      }
      if (defect !== "empty") {
        yield {
          kind: "captureChunk",
          part: {
            offset: defect === "offset" ? 1 : 0,
            data: defect === "encoding" ? part.data + "=" : part.data,
          },
        };
      }
      if (defect === "missing") return;
      yield {
        ...end,
        size: defect === "size" ? 1 : end.size,
        hash: defect === "hash" ? "0".repeat(64) : end.hash,
      };
      if (defect === "trailing") yield end;
    };
    await assert.rejects(remote.capture(request, file, signal), BindingError, defect);
    await assert.rejects(stat(file), { code: "ENOENT" });
  }
  await assert.rejects(
    receiveCapture(file, signal, async (write) => {
      await write(part);
      await rename(file, file + ".moved");
      await writeFile(file, "replacement");
      return end;
    }),
    BindingError,
  );
  assert.equal(await readFile(file, "utf8"), "replacement");
});

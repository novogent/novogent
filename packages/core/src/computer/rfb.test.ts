import assert from "node:assert/strict";
import { test } from "node:test";
import { constants, createDeflate, inflateSync } from "node:zlib";

import { RfbClient, type Inflater, type RfbDraw, type RfbFailure } from "./rfb.ts";

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
};

function serverInit(width: number, height: number, name: string): Uint8Array {
  return Uint8Array.from([
    ...be16(width),
    ...be16(height),
    ...Array.from({ length: 16 }, () => 0),
    ...be32(name.length),
    ...ascii(name),
  ]);
}

const rectHead = (x: number, y: number, w: number, h: number, encoding: number) => [
  ...be16(x),
  ...be16(y),
  ...be16(w),
  ...be16(h),
  ...be32(encoding >>> 0),
];

/** Inflates each stream the way a browser's DecompressionStream does: one continuing stream. */
function testInflater(): Inflater {
  let seen: Uint8Array = new Uint8Array();
  let produced = 0;
  return {
    async inflate(data, size) {
      seen = Uint8Array.from([...seen, ...data]);
      const all = inflateSync(seen, { finishFlush: constants.Z_SYNC_FLUSH });
      const out = all.subarray(produced, produced + size);
      produced += size;
      return new Uint8Array(out);
    },
    reset() {
      seen = new Uint8Array();
      produced = 0;
    },
  };
}

/** zlib output for `chunks`, one sync flush after each, on one continuing stream. */
async function deflateChunks(chunks: Uint8Array[]): Promise<Uint8Array[]> {
  const deflate = createDeflate();
  const out: Uint8Array[] = [];
  for (const chunk of chunks) {
    const parts: Buffer[] = [];
    const onData = (part: Buffer) => parts.push(part);
    deflate.on("data", onData);
    deflate.write(chunk);
    await new Promise<void>((resolve) => deflate.flush(constants.Z_SYNC_FLUSH, () => resolve()));
    deflate.off("data", onData);
    out.push(new Uint8Array(Buffer.concat(parts)));
  }
  deflate.end();
  return out;
}

function harness(withTight = false) {
  const sent: Uint8Array[] = [];
  const draws: RfbDraw[] = [];
  const failures: RfbFailure[] = [];
  const screens: { width: number; height: number; name?: string }[] = [];
  let updates = 0;
  const client = new RfbClient(
    {
      send: (bytes) => sent.push(new Uint8Array(bytes)),
      ready: (screen) => screens.push(screen),
      resize: (size) => screens.push(size),
      draw: (op) => {
        draws.push(op);
      },
      updated: () => {
        updates += 1;
      },
      failed: (reason) => failures.push(reason),
    },
    withTight ? { inflater: () => testInflater() } : {},
  );
  return { client, sent, draws, failures, screens, updates: () => updates };
}

async function connect(h: ReturnType<typeof harness>, width = 4, height = 2) {
  h.client.receive(ascii("RFB 003.008\n"));
  h.client.receive(Uint8Array.of(1, 1));
  h.client.receive(Uint8Array.from(be32(0)));
  h.client.receive(serverInit(width, height, "ada"));
  await settle();
}

test("the handshake takes no password and asks for the encodings this client draws", async () => {
  const h = harness();
  await connect(h);
  assert.deepEqual(h.failures, []);
  assert.deepEqual(h.screens, [{ width: 4, height: 2, name: "ada" }]);
  assert.equal(new TextDecoder().decode(h.sent[0]), "RFB 003.008\n");
  assert.deepEqual([...(h.sent[1] ?? [])], [1], "security type None");
  assert.deepEqual([...(h.sent[2] ?? [])], [1], "a shared session");
  assert.equal(h.sent[3]?.[0], 0, "SetPixelFormat");
  assert.deepEqual([...(h.sent[3] ?? []).subarray(4, 8)], [32, 24, 0, 1]);
  const encodings = h.sent[4] ?? new Uint8Array();
  assert.equal(encodings[0], 2, "SetEncodings");
  const view = new DataView(encodings.buffer);
  const list = Array.from({ length: view.getUint16(2) }, (_, i) => view.getInt32(4 + i * 4));
  assert.ok(!list.includes(7), "no Tight without an inflater");
  assert.ok(list.includes(5) && list.includes(1) && list.includes(0) && list.includes(-308));
  assert.deepEqual([...(h.sent[5] ?? [])], [3, 0, 0, 0, 0, 0, 0, 4, 0, 2], "a full first update");
});

test("a server that wants a password is refused rather than asked", async () => {
  const h = harness();
  h.client.receive(ascii("RFB 003.008\n"));
  h.client.receive(Uint8Array.of(1, 2));
  await settle();
  assert.deepEqual(h.failures, ["security"]);
});

test("raw, copied and hextile rectangles draw in order, then the next update is asked for", async () => {
  const h = harness();
  await connect(h);
  const raw = rectHead(0, 0, 2, 1, 0).concat([10, 20, 30, 0, 40, 50, 60, 0]);
  const copy = rectHead(2, 0, 2, 1, 1).concat([...be16(0), ...be16(0)]);
  // One 4x2 tile: a background, and one coloured subrect of 1x1 at (3, 1).
  const hextile = rectHead(0, 0, 4, 2, 5).concat([
    2 | 8 | 16,
    1,
    2,
    3,
    0,
    1,
    9,
    8,
    7,
    0,
    (3 << 4) | 1,
    0,
  ]);
  h.client.receive(Uint8Array.from([0, 0, ...be16(4), ...raw, ...copy, ...hextile]));
  h.client.receive(Uint8Array.from(rectHead(0, 0, 0, 0, -224)));
  await settle();
  assert.deepEqual(h.failures, []);
  assert.equal(h.draws.length, 3);
  const [first, second, third] = h.draws;
  assert.equal(first?.kind, "pixels");
  if (first?.kind === "pixels")
    assert.deepEqual([...first.rgba], [10, 20, 30, 255, 40, 50, 60, 255]);
  assert.deepEqual(second, { kind: "copy", x: 2, y: 0, width: 2, height: 1, fromX: 0, fromY: 0 });
  assert.equal(third?.kind, "pixels");
  if (third?.kind === "pixels") {
    const pixel = (x: number, y: number) => [
      ...third.rgba.subarray((y * 4 + x) * 4, (y * 4 + x) * 4 + 4),
    ];
    assert.deepEqual(pixel(0, 0), [1, 2, 3, 255]);
    assert.deepEqual(pixel(3, 1), [9, 8, 7, 255]);
  }
  assert.equal(h.updates(), 1);
  assert.deepEqual([...(h.sent.at(-1) ?? [])], [3, 1, 0, 0, 0, 0, 0, 4, 0, 2], "incremental");
});

test("tight fills, pictures and compressed pixels keep their streams across rectangles", async () => {
  const h = harness(true);
  await connect(h, 4, 4);
  const pixels = (count: number, base: number) =>
    Uint8Array.from({ length: count * 3 }, (_, i) => (base + i) & 0xff);
  const [one, two] = await deflateChunks([pixels(8, 0), pixels(8, 100)]);
  const compact = (n: number) => (n < 128 ? [n] : [(n & 0x7f) | 0x80, n >> 7]);
  const jpeg = [0xff, 0xd8, 0xff, 0xd9];
  h.client.receive(
    Uint8Array.from([
      0,
      0,
      ...be16(4),
      ...rectHead(0, 0, 4, 4, 7),
      0x80,
      5,
      6,
      7,
      ...rectHead(0, 0, 4, 4, 7),
      0x90,
      ...compact(jpeg.length),
      ...jpeg,
      ...rectHead(0, 0, 4, 2, 7),
      0x00,
      ...compact(one?.length ?? 0),
      ...(one ?? []),
      ...rectHead(0, 2, 4, 2, 7),
      0x00,
      ...compact(two?.length ?? 0),
      ...(two ?? []),
    ]),
  );
  await settle();
  assert.deepEqual(h.failures, []);
  assert.deepEqual(h.draws[0], { kind: "fill", x: 0, y: 0, width: 4, height: 4, rgb: 0x050607 });
  assert.equal(h.draws[1]?.kind, "jpeg");
  const third = h.draws[2];
  const fourth = h.draws[3];
  assert.ok(third?.kind === "pixels" && fourth?.kind === "pixels");
  assert.deepEqual([...third.rgba.subarray(0, 8)], [0, 1, 2, 255, 3, 4, 5, 255]);
  assert.deepEqual([...fourth.rgba.subarray(0, 4)], [100, 101, 102, 255]);
});

test("a two-colour tight palette unpacks one bit per pixel", async () => {
  const h = harness(true);
  await connect(h, 4, 1);
  // Stream 0 with an explicit filter (palette), two colours, row 1010 0000 (under 12 bytes: raw).
  h.client.receive(
    Uint8Array.from([
      0,
      0,
      ...be16(1),
      ...rectHead(0, 0, 4, 1, 7),
      0x40,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      9,
      0b1010_0000,
    ]),
  );
  await settle();
  const draw = h.draws[0];
  assert.ok(draw?.kind === "pixels");
  assert.deepEqual([...draw.rgba], [0, 0, 9, 255, 1, 0, 0, 255, 0, 0, 9, 255, 1, 0, 0, 255]);
});

test("the desktop changing size is reported, and pointer positions stay on it", async () => {
  const h = harness();
  await connect(h);
  h.client.receive(
    Uint8Array.from([
      0,
      0,
      ...be16(1),
      ...rectHead(0, 0, 800, 600, -308),
      1,
      0,
      0,
      0,
      ...Array.from({ length: 16 }, () => 0),
    ]),
  );
  await settle();
  assert.deepEqual(h.screens.at(-1), { width: 800, height: 600 });
  h.client.pointer(5000, -3, 1);
  assert.deepEqual([...(h.sent.at(-1) ?? [])], [5, 1, ...be16(799), ...be16(0)]);
  h.client.key(0xff0d, true);
  assert.deepEqual([...(h.sent.at(-1) ?? [])], [4, 1, 0, 0, ...be32(0xff0d)]);
});

test("pasting sends Latin-1 text and refuses what Hermes would not take", async () => {
  const h = harness();
  await connect(h);
  assert.equal(h.client.clipboard("kod: 123 ğ"), true);
  const sent = h.sent.at(-1) ?? new Uint8Array();
  assert.equal(sent[0], 6);
  assert.equal(new DataView(sent.buffer).getUint32(4), 10);
  assert.equal(String.fromCharCode(...sent.subarray(8)), "kod: 123 ?");
  assert.equal(h.client.clipboard("x".repeat(300 * 1024)), false);
});

test("an unknown message ends the session as a protocol failure", async () => {
  const h = harness();
  await connect(h);
  h.client.receive(Uint8Array.of(99));
  await settle();
  assert.deepEqual(h.failures, ["protocol"]);
});

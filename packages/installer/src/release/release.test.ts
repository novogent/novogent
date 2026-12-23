import assert from "node:assert/strict";
import { sign } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { create } from "tar";

import { CHANNEL_URL, ChannelError, downloadPackage, packageUrl, readChannel } from "./channel";
import {
  isNewer,
  MAX_ENVELOPE_BYTES,
  openRelease,
  ReleaseRefused,
  urgencyOf,
  type ReleaseManifest,
} from "./manifest";
import { isDue, noteRelease, planRelease, type Here } from "./plan";
import { measured, sealRelease, testChannel, testKey, testRelease } from "./release.fixtures";
import { openSignedPackage } from "./signed";
import { newReleaseState, readReleaseState, releaseFiles } from "./store";
import { unpackRelease } from "./unpack";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const folder = (t: TestContext) => {
  const made = mkdtempSync(join(realpathSync(tmpdir()), "novogent-release-"));
  t.after(() => rmSync(made, { recursive: true, force: true }));
  return made;
};
const refused = (reason: ReleaseRefused["reason"]) => (error: unknown) =>
  error instanceof ReleaseRefused && error.reason === reason;
const failed = (reason: ChannelError["reason"]) => (error: unknown) =>
  error instanceof ChannelError && error.reason === reason;

test("a release opens with any built-in key, and with none other", () => {
  const [first, second, stranger] = [testKey(), testKey(), testKey()];
  const release = testRelease("0.0.9");
  const sealed = sealRelease(release, second.privateKey);
  assert.deepEqual(openRelease(sealed, [first.line, second.line]), release);
  assert.throws(() => openRelease(sealed, [first.line]), refused("signature"));
  assert.throws(() => openRelease(sealed, []), refused("signature"));

  // A stranger's signature under the known key's name.
  const envelope = JSON.parse(sealed);
  const foreign = JSON.parse(sealRelease(release, stranger.privateKey));
  envelope.signatures[0].signature = foreign.signatures[0].signature;
  assert.throws(() => openRelease(JSON.stringify(envelope), [second.line]), refused("signature"));
});

test("a changed manifest, a signature for other bytes and an oversized answer are refused", () => {
  const key = testKey();
  const envelope = JSON.parse(sealRelease(testRelease("0.0.9"), key.privateKey));
  const altered = Buffer.from(
    Buffer.from(envelope.manifest, "base64").toString("utf8").replace("0.0.9", "0.0.8"),
  );
  const with_ = (manifest: Buffer, signature: string) =>
    JSON.stringify({
      manifest: manifest.toString("base64"),
      signatures: [{ ...envelope.signatures[0], signature }],
    });
  assert.throws(
    () => openRelease(with_(altered, envelope.signatures[0].signature), [key.line]),
    refused("signature"),
  );
  // Signed by the right key, but not as a release.
  const plain = sign(null, altered, key.privateKey).toString("base64");
  assert.throws(() => openRelease(with_(altered, plain), [key.line]), refused("signature"));
  assert.throws(
    () => openRelease(" ".repeat(MAX_ENVELOPE_BYTES + 1), [key.line]),
    refused("signature"),
  );
});

test("a manifest from a later format or with a field it must understand is not guessed at", () => {
  const key = testKey();
  const seal = (fields: object) => {
    const manifest = Buffer.from(JSON.stringify(fields));
    const envelope = JSON.parse(sealRelease(testRelease("0.0.9"), key.privateKey));
    const signature = sign(
      null,
      Buffer.concat([Buffer.from("novogent-release-v1\n"), manifest]),
      key.privateKey,
    ).toString("base64");
    return JSON.stringify({
      manifest: manifest.toString("base64"),
      signatures: [{ ...envelope.signatures[0], signature }],
    });
  };
  const release = testRelease("0.0.9");
  assert.equal(openRelease(seal({ ...release, hint: "new" }), [key.line]).version, "0.0.9");
  assert.throws(
    () => openRelease(seal({ ...release, rollout: 5, critical: ["rollout"] }), [key.line]),
    refused("tooNew"),
  );
  assert.throws(() => openRelease(seal({ schema: 2 }), [key.line]), refused("tooNew"));
  const elsewhere = { ...release.package, url: "https://example.test/novogent.tgz" };
  assert.throws(
    () => openRelease(seal({ ...release, package: elsewhere }), [key.line]),
    refused("manifest"),
  );
});

test("the request says nothing about the installation and follows GitHub's own hosts only", async () => {
  const asked: RequestInit[] = [];
  const file = "https://release-assets.githubusercontent.com/novogent-release.json";
  const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });
  assert.equal(
    await readChannel(
      CHANNEL_URL,
      100,
      testChannel({ [CHANNEL_URL]: redirect(file), [file]: "genuine" }, asked),
    ),
    "genuine",
  );
  for (const { headers } of asked)
    assert.deepEqual(headers, { accept: "application/octet-stream", "user-agent": "Novogent" });
  for (const location of ["https://example.test/a", "http://github.com/a", "file:///etc/passwd"])
    await assert.rejects(
      readChannel(CHANNEL_URL, 100, testChannel({ [CHANNEL_URL]: redirect(location) })),
      failed("host"),
    );
  await assert.rejects(
    readChannel(CHANNEL_URL, 100, testChannel({ [CHANNEL_URL]: "x".repeat(101) })),
    failed("size"),
  );
});

/** A package as `novogent:pack` leaves it, packed into `file`. */
async function pack(at: string, release: ReleaseManifest, file: string) {
  const root = join(at, "package");
  mkdirSync(root, { recursive: true });
  const { version, commit, builtAt } = release;
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "novogent", version, novogent: { commit, builtAt } }),
  );
  await create({ file, cwd: at, gzip: true }, ["package"]);
}

test("a package is taken only with the signed hash, and only as the signed build", async (t) => {
  const home = folder(t);
  const release = testRelease("0.0.9");
  const packed = join(home, "novogent-0.0.9.tgz");
  await pack(home, release, packed);
  const signed = measured("0.0.9", packed);
  const channel = (bytes: Buffer) => testChannel({ [packageUrl("0.0.9")]: bytes });
  const genuine = readFileSync(packed);

  await downloadPackage(signed, join(home, "good.tgz"), channel(genuine));
  const root = await unpackRelease(join(home, "good.tgz"), join(home, "good"), release);
  assert.ok(existsSync(join(root, "package.json")));

  const altered = Buffer.from(genuine);
  altered[altered.length - 1] = (altered.at(-1) ?? 0) ^ 1;
  await assert.rejects(
    downloadPackage(signed, join(home, "altered.tgz"), channel(altered)),
    failed("hash"),
  );
  await assert.rejects(
    downloadPackage(
      signed,
      join(home, "longer.tgz"),
      channel(Buffer.concat([genuine, Buffer.from("x")])),
    ),
    failed("size"),
  );
  await assert.rejects(
    unpackRelease(join(home, "good.tgz"), join(home, "other"), testRelease("0.0.10")),
    refused("manifest"),
  );
});

test("an archive that would write outside its folder or make a link is not unpacked", async (t) => {
  const home = folder(t);
  mkdirSync(join(home, "package"));
  writeFileSync(join(home, "outside.txt"), "outside");
  const climbing = join(home, "climbing.tgz");
  await create({ file: climbing, cwd: join(home, "package"), gzip: true, preservePaths: true }, [
    "../outside.txt",
  ]);
  symlinkSync("../outside.txt", join(home, "package", "link"));
  const linking = join(home, "linking.tgz");
  await create({ file: linking, cwd: home, gzip: true }, ["package"]);
  for (const file of [climbing, linking]) {
    await assert.rejects(
      unpackRelease(file, join(home, "unpacked"), testRelease("0.0.9")),
      refused("manifest"),
    );
    assert.equal(existsSync(join(home, "unpacked")), false);
  }
});

test("a release goes out only with a signature of a built-in key over its own package", async (t) => {
  const home = folder(t);
  const key = testKey();
  const release = testRelease("0.0.9");
  const file = join(home, "novogent-0.0.9.tgz");
  await pack(home, release, file);
  const { version, commit } = release;
  const open = (keys: string[]) => openSignedPackage(home, { version, commit }, undefined, keys);
  await assert.rejects(open([]), /no release key is built in/);
  await assert.rejects(open([key.line]), /is missing/);
  writeFileSync(
    join(home, "novogent-release.json"),
    sealRelease({ ...release, package: measured(version, file) }, key.privateKey),
  );
  assert.equal((await open([key.line])).version, version);
  await assert.rejects(open([testKey().line]), refused("signature"));
  writeFileSync(file, "another package");
  await assert.rejects(open([key.line]), /is not the package that was signed/);
});

const NOW = Date.parse("2026-12-20T10:00:00.000Z");
const installed = { version: "0.0.7", builtAt: "2026-12-01T00:00:00.000Z" };
const here: Here = {
  installed,
  way: "here",
  hermes: "1.0.5",
  hermesShared: false,
  takenBack: false,
};
const security = testRelease("0.0.9", { securityVersion: "0.0.8" });
const urgent = testRelease("0.0.9", { securityVersion: "0.0.8", urgentVersion: "0.0.8" });
const seen = (release: ReleaseManifest) =>
  noteRelease(newReleaseState(), "", release, false, installed, NOW);

test("an older or the same build is never newer, and a missed security release still counts", () => {
  assert.equal(isNewer(testRelease("0.0.6"), installed), false);
  assert.equal(isNewer(testRelease("0.0.7", { builtAt: installed.builtAt }), installed), false);
  assert.equal(isNewer(security, installed), true);
  assert.equal(urgencyOf(security, installed), "security");
  assert.equal(urgencyOf(security, { ...installed, version: "0.0.8" }), "ordinary");
});

test("a security update waits for the Bots, but not for ever; an urgent one a day at most", () => {
  for (const [release, most] of [
    [security, 3 * DAY],
    [urgent, DAY],
  ] as const) {
    const plan = planRelease(release, seen(release), here, NOW);
    assert.ok(plan?.from && plan.latest);
    assert.equal(plan.hold, null);
    assert.equal(isDue(plan, false, NOW), false, "people know of it first");
    assert.equal(isDue(plan, false, plan.from), true);
    assert.equal(isDue(plan, true, plan.from), false);
    assert.equal(plan.latest, NOW + most);
    assert.equal(isDue(plan, true, plan.latest), true);
  }
});

test("postponing is bounded, whatever the record says", () => {
  for (const [release, bound] of [
    [security, 7 * DAY],
    [urgent, DAY],
  ] as const) {
    let state = seen(release);
    let presses = 0;
    for (; presses < 20; presses += 1) {
      const to = planRelease(release, state, here, NOW)?.postponeTo;
      if (!to) break;
      state = { ...state, postponedUntil: new Date(to).toISOString() };
    }
    const plan = planRelease(release, state, here, NOW);
    assert.equal(plan?.from, NOW + bound);
    assert.ok(presses <= 7);
    const forever = { ...state, postponedUntil: "2099-01-01T00:00:00.000Z" };
    assert.equal(planRelease(release, forever, here, NOW)?.from, NOW + bound);
  }
});

test("what needs a person does not install itself", () => {
  const holdOf = (release: ReleaseManifest, change: Partial<Here> = {}, state = seen(release)) =>
    planRelease(release, state, { ...here, ...change }, NOW)?.hold;
  assert.equal(holdOf(testRelease("0.0.9")), "ordinary");
  assert.equal(holdOf({ ...security, minHermes: "1.0.6" }), "hermes");
  assert.equal(holdOf(security, { hermes: null }), "hermes");
  assert.equal(holdOf(security, { hermesShared: true }), "shared");
  assert.equal(holdOf(security, { way: "container" }), "way");
  assert.equal(holdOf(security, { takenBack: true }), "takenBack");
  assert.equal(holdOf(security, {}, { ...seen(security), automatic: false }), "off");
});

test("a record nobody can read turns automatic installation off", (t) => {
  const home = folder(t);
  assert.equal(readReleaseState(home).automatic, true);
  mkdirSync(releaseFiles(home).folder);
  writeFileSync(releaseFiles(home).state, "{ broken");
  assert.equal(readReleaseState(home).automatic, false);
});

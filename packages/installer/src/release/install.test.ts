import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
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

import { layoutOf } from "../layout";
import { writeState } from "../state";
import { packageUrl } from "./channel";
import { endedRun, installedBuild, installRelease } from "./install";
import { measured, sealRelease, testChannel, testKey, testRelease } from "./release.fixtures";
import {
  newReleaseState,
  readRun,
  releaseFiles,
  writeReleaseState,
  writeRun,
  type ReleaseRun,
} from "./store";

// The updating process on an installation in a temporary folder without a service. The release's
// own `novogent update` is a stand-in that switches `current`; update.test.ts covers the real one.

const skip = process.platform === "win32";
const OLD = { version: "0.0.7", builtAt: "2026-12-01T00:00:00.000Z" };
const NEW = { version: "0.0.9", builtAt: "2026-12-10T00:00:00.000Z" };
const COMMIT = "a".repeat(40);

const SWITCHES = `
import { cpSync, renameSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const home = process.argv[process.argv.indexOf("--home") + 1];
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const next = join(home, "versions", "new");
cpSync(root, next, { recursive: true });
symlinkSync(next, join(home, "current.next"));
renameSync(join(home, "current.next"), join(home, "current"));
console.log(process.argv.slice(2).join(" "));
`;
const FAILS = `console.error("the database changes failed"); process.exit(1);`;

const manifestOf = ({ version, builtAt }: typeof OLD) =>
  JSON.stringify({ name: "novogent", version, novogent: { commit: COMMIT, builtAt } });

async function installation(t: TestContext, bin: string) {
  const home = mkdtempSync(join(realpathSync(tmpdir()), "novogent-install-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const layout = layoutOf(home);
  const old = join(layout.versions, "old");
  mkdirSync(old, { recursive: true });
  writeFileSync(join(old, "package.json"), manifestOf(OLD));
  symlinkSync(old, layout.current);
  const now = new Date().toISOString();
  writeState(layout, {
    schema: 1,
    version: OLD.version,
    language: "en",
    port: 5731,
    workspace: join(home, "workspace"),
    hermes: {
      mode: "separate",
      bin: join(home, "no-hermes"),
      agentDir: home,
      home: null,
      lockDir: null,
      version: "1.0.5",
    },
    node: { source: "system", folder: "/usr/bin", version: "24.15.0" },
    access: { kind: "local" },
    service: "none",
    gatewayService: false,
    installedAt: now,
    updatedAt: now,
  });

  const build = join(home, "build");
  mkdirSync(join(build, "package", "bin"), { recursive: true });
  writeFileSync(join(build, "package", "package.json"), manifestOf(NEW));
  writeFileSync(join(build, "package", "bin", "novogent.mjs"), bin);
  const file = join(build, "novogent.tgz");
  await create({ file, cwd: build, gzip: true }, ["package"]);

  const key = testKey();
  const release = testRelease(NEW.version, {
    builtAt: NEW.builtAt,
    commit: COMMIT,
    securityVersion: NEW.version,
    package: measured(NEW.version, file),
  });
  const asked = (change: Partial<ReleaseRun> = {}) =>
    writeRun(home, {
      id: randomUUID(),
      by: null,
      from: OLD,
      to: NEW,
      startedAt: new Date().toISOString(),
      pid: null,
      stage: "starting",
      end: null,
      ...change,
    });
  const save = (sealed: typeof release) =>
    writeReleaseState(home, {
      ...newReleaseState(),
      envelope: sealRelease(sealed, key.privateKey),
    });
  save(release);
  asked();
  const trust = {
    keys: [key.line],
    fetcher: testChannel({ [packageUrl(NEW.version)]: readFileSync(file) }),
  };
  return { home, layout, release, asked, save, trust, file };
}

test("the signed release installs itself through its own update command", { skip }, async (t) => {
  const { home, layout, trust } = await installation(t, SWITCHES);
  assert.equal(await installRelease(home, trust), 0);
  assert.deepEqual(installedBuild(layout), NEW);
  assert.equal(endedRun(home)?.end.problem, null);
  assert.match(readFileSync(releaseFiles(home).log, "utf8"), /^update --yes --keep-hermes /);
  assert.equal(existsSync(releaseFiles(home).incoming), false);
  assert.equal(await installRelease(home, trust), 2, "the same request is not run twice");
});

test("nothing of a wrong key, an altered package or an older build runs", { skip }, async (t) => {
  const { home, layout, release, asked, save, trust, file } = await installation(t, SWITCHES);
  const refusal = async (given = trust) => {
    asked();
    assert.equal(await installRelease(home, given), 1);
    assert.deepEqual(installedBuild(layout), OLD);
    assert.equal(existsSync(releaseFiles(home).log), false);
    return endedRun(home)?.end.problem;
  };
  assert.equal(await refusal({ ...trust, keys: [testKey().line] }), "refused");
  assert.equal(await refusal({ ...trust, keys: [] }), "refused");
  const altered = readFileSync(file);
  altered[altered.length - 1] = (altered.at(-1) ?? 0) ^ 1;
  const fetcher = testChannel({ [packageUrl(NEW.version)]: altered });
  assert.equal(await refusal({ ...trust, fetcher }), "refused");
  assert.equal(await refusal({ ...trust, fetcher: testChannel({}) }), "download");
  save({ ...release, minHermes: "9.0.0" });
  assert.equal(await refusal(), "hermes");
  save(testRelease("0.0.6"));
  assert.equal(await refusal(), "refused");
});

test("a failed update says so, and one that broke off counts by what runs", { skip }, async (t) => {
  const { home, layout, asked, trust } = await installation(t, FAILS);
  assert.equal(await installRelease(home, trust), 1);
  assert.deepEqual(installedBuild(layout), OLD);
  const ended = endedRun(home)?.end;
  assert.equal(ended?.problem, "update");
  assert.match(ended?.detail ?? "", /the database changes failed/);

  // A process that is gone: before the switch, and after it.
  const gone = { pid: 2 ** 22 + 12345, stage: "installing" as const };
  asked(gone);
  assert.equal(readRun(home)?.end, null);
  assert.equal(endedRun(home)?.end.problem, "interrupted");
  asked({ ...gone, to: OLD });
  assert.equal(endedRun(home)?.end.problem, null);
});

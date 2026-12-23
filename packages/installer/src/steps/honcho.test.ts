import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { Server } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";

import { readEnvFile, writeEnvFile } from "../state.ts";
import {
  HONCHO_DIMENSIONS,
  HonchoError,
  honchoAddress,
  honchoCompose,
  honchoFiles,
  honchoProject,
  honchoSupported,
  prepareHonchoRestore,
  recoverHonchoRestore,
  setUpHoncho,
} from "./honcho.ts";

const repository = join(import.meta.dirname, "..", "..", "..", "..");

const LINUX = honchoCompose("linux");

test("on a Mac only Honcho's port is published, on loopback, and it calls the models on the Mac", () => {
  const mac = honchoCompose("darwin");
  assert.doesNotMatch(mac, /network_mode/);
  assert.deepEqual(mac.match(/^ +- "127\.0\.0\.1:.*$/gm), [
    `      - "127.0.0.1:\${HONCHO_PORT:-5836}:\${HONCHO_PORT:-5836}"`,
  ]);
  assert.match(mac, /@database:/);
  assert.match(mac, /host all all all scram-sha-256/);
  assert.doesNotMatch(mac, /host .*trust/);
  assert.match(mac, /BASE_URL: .*http:\/\/host\.docker\.internal:5831/);
});

test("Novogent runs Honcho with the compose file deploy/honcho ships", () => {
  assert.equal(LINUX, readFileSync(join(repository, "deploy/honcho/compose.yaml"), "utf8"));
  assert.ok(LINUX.includes(`\${HONCHO_EMBEDDING_DIMENSIONS:-${HONCHO_DIMENSIONS}}`));
});

test("Honcho's database asks every program on the machine for its password", () => {
  assert.match(LINUX, /host all all 127\.0\.0\.1\/32 scram-sha-256/);
  assert.match(LINUX, /- hba_file=\/etc\/postgresql\/pg_hba\.conf/);
  assert.doesNotMatch(LINUX, /host .*trust/);
  assert.match(LINUX, /\/honcho\?require_auth=scram-sha-256/);
});

test("preparing Honcho keeps its secrets owner-only and the same on every run, and needs Docker", async (t) => {
  const scratch = mkdtempSync(join(tmpdir(), "novogent-honcho-"));
  const path = process.env.PATH;
  t.after(() => {
    process.env.PATH = path;
    delete process.env.FAKE_DOCKER_LOG;
    rmSync(scratch, { recursive: true, force: true });
  });
  const home = join(scratch, "home");
  const log = join(scratch, "docker.log");
  // A Docker that answers its checks and records the Compose calls.
  writeFileSync(
    join(scratch, "docker"),
    [
      "#!/bin/sh",
      'echo "$@" >> "$FAKE_DOCKER_LOG"',
      'if [ "$1" = info ]; then echo 27.0.0; fi',
      "exit 0",
      "",
    ].join("\n"),
  );
  chmodSync(join(scratch, "docker"), 0o755);
  process.env.FAKE_DOCKER_LOG = log;
  process.env.PATH = `${scratch}${delimiter}${path ?? ""}`;

  if (!honchoSupported()) {
    await assert.rejects(
      setUpHoncho(home, { serverPort: 15831, model: null }),
      (error) => error instanceof HonchoError && error.problem === "unsupported",
    );
    return;
  }
  assert.equal(await setUpHoncho(home, { serverPort: 15831, model: null }), null);
  const files = honchoFiles(home);
  assert.equal(statSync(files.folder).mode & 0o777, 0o700);
  assert.equal(statSync(files.env).mode & 0o777, 0o600);
  const first = readEnvFile(files.env);
  assert.equal(first.HONCHO_PORT, "15836");
  assert.equal(first.HONCHO_DB_PORT, "15837");
  assert.ok((first.HONCHO_JWT_SECRET ?? "").length >= 32);
  assert.equal(readFileSync(files.compose, "utf8"), honchoCompose());
  assert.match(
    readFileSync(log, "utf8"),
    new RegExp(`compose --project-name ${honchoProject(home)} .* pull --quiet`),
  );

  await setUpHoncho(home, { serverPort: 15831, model: null });
  assert.equal(readEnvFile(files.env).HONCHO_JWT_SECRET, first.HONCHO_JWT_SECRET);

  // A Mac is also searched where Docker Desktop and Homebrew put Docker.
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform);
  t.after(() => Object.defineProperty(process, "platform", platform));
  Object.defineProperty(process, "platform", { ...platform, value: "linux" });
  process.env.PATH = join(scratch, "nothing");
  await assert.rejects(
    setUpHoncho(home, { serverPort: 15831, model: null }),
    (error) => error instanceof HonchoError && error.problem === "noDocker",
  );
});

/** Exercise both sides of the Compose switch without running Docker or opening a socket. */
function restoreFixture(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), "honcho-restore-"));
  const path = process.env.PATH;
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform);
  t.after(() => {
    Object.defineProperty(process, "platform", platform);
    process.env.PATH = path;
    rmSync(home, { recursive: true, force: true });
  });
  Object.defineProperty(process, "platform", { ...platform, value: "linux" });
  const controls = { busy: false };
  t.mock.method(
    Server.prototype,
    "listen",
    function (this: Server, _options: unknown, ready: () => void) {
      if (controls.busy) this.emit("error", new Error("Busy"));
      else ready();
      return this;
    },
  );
  t.mock.method(Server.prototype, "close", function (this: Server, done: () => void) {
    done();
    return this;
  });
  // Each look at the clock is three minutes later, so a wait that never succeeds ends after one try.
  const now = Date.now;
  let elapsed = 0;
  t.mock.method(Date, "now", () => now() + (elapsed += 3 * 60_000));
  // Whoever holds the port answers this; only the container can say the port is its own.
  t.mock.method(globalThis, "fetch", async () => new Response(null));
  const docker = join(home, "docker");
  writeFileSync(
    docker,
    [
      "#!/bin/sh",
      'dir="${0%/*}"',
      'echo "$@" >> "$dir/calls"',
      'case " $* " in',
      '  *" exec -T api "*) if [ -f "$dir/foreign" ] && [ "$3" != "$(/bin/cat "$dir/foreign")" ]; then exit 1; fi ;;',
      '  *" info "*) echo 27.0.0 ;;',
      '  *" ps "*) if [ ! -f "$dir/idle" ]; then echo database; echo api; echo deriver; fi ;;',
      '  *" pg_restore "*) /bin/cat >/dev/null; if [ -f "$dir/import-fails" ]; then echo private-output >&2; exit 1; fi ;;',
      '  *" start "*) if [ -f "$dir/start-fails" ]; then exit 1; fi ;;',
      "esac",
      "exit 0",
      "",
    ].join("\n"),
    { mode: 0o700 },
  );
  process.env.PATH = home;
  const prior = honchoFiles(home);
  mkdirSync(prior.folder, { mode: 0o700 });
  writeFileSync(prior.compose, LINUX);
  writeEnvFile(prior.env, { HONCHO_PORT: "15846", HONCHO_DB_PORT: "15847" });
  const dump = join(home, "honcho.dump");
  writeFileSync(dump, "PGDMP");
  return {
    home,
    prior,
    controls,
    project: honchoProject(home),
    calls: () => readFileSync(join(home, "calls"), "utf8").trim().split("\n"),
    journal: join(prior.folder, "restore.json"),
    restore: {
      serverPort: 15831,
      dump,
      settings: {
        HONCHO_PORT: "15836",
        HONCHO_DB_PORT: "15837",
        HONCHO_DB_PASSWORD: randomBytes(24).toString("base64url"),
        HONCHO_JWT_SECRET: randomBytes(32).toString("base64url"),
        NOVOGENT_MODEL_ADDRESS: "http://127.0.0.1:5831/memory-model/v1",
      },
    },
  };
}

test("the admin key goes only to a Honcho whose own container holds the port", async (t) => {
  const f = restoreFixture(t);
  const setup = { serverPort: 15831, model: { address: "http://127.0.0.1:15831/v1", key: "k" } };
  const honcho = await setUpHoncho(f.home, setup);
  assert.equal(honcho?.url, "http://127.0.0.1:15846");
  assert.equal(honcho?.adminKey.split(".").length, 3);

  writeFileSync(join(f.home, "foreign"), "");
  await assert.rejects(
    setUpHoncho(f.home, setup),
    (error) => error instanceof HonchoError && error.problem === "timeout",
  );
});

test("a port somebody else took since the last run stops the setup before anything starts", async (t) => {
  const f = restoreFixture(t);
  writeFileSync(join(f.home, "idle"), "");
  f.controls.busy = true;
  await assert.rejects(
    setUpHoncho(f.home, { serverPort: 15831, model: null }),
    (error) => error instanceof HonchoError && error.problem === "portsBusy",
  );
  assert.ok(f.calls().every((call) => !call.includes(" up ") && !call.includes(" pull ")));
});

test("invalid settings or a missing dump cannot stop or overwrite the active project", async (t) => {
  const f = restoreFixture(t);
  for (const port of ["0", "65536", "1.5", "15836", "15831", "-1", "1e4"]) {
    await assert.rejects(
      prepareHonchoRestore(f.home, {
        ...f.restore,
        settings: { ...f.restore.settings, HONCHO_DB_PORT: port },
      }),
      (error) => error instanceof HonchoError && error.problem === "portsBusy",
    );
  }
  await assert.rejects(
    prepareHonchoRestore(f.home, { ...f.restore, dump: join(f.home, "missing") }),
    HonchoError,
  );
  await assert.rejects(
    prepareHonchoRestore(f.home, {
      ...f.restore,
      settings: { ...f.restore.settings, COMPOSE_FILE: "other" },
    }),
    HonchoError,
  );
  assert.equal(existsSync(join(f.home, "calls")), false);
  await recoverHonchoRestore(f.home, "rollback");
  await recoverHonchoRestore(f.home, "commit");
  assert.equal(honchoAddress(f.home), "http://127.0.0.1:15846");
});

for (const failure of ["database", "timeout", "portsBusy"] as const) {
  test(`a restore failure (${failure}) brings back only the previous services and keeps their data`, async (t) => {
    const f = restoreFixture(t);
    if (failure === "database") writeFileSync(join(f.home, "import-fails"), "");
    // Only the previous project's own server holds its port.
    if (failure === "timeout") writeFileSync(join(f.home, "foreign"), f.project);
    f.controls.busy = failure === "portsBusy";
    await assert.rejects(
      prepareHonchoRestore(f.home, f.restore),
      (error) =>
        error instanceof HonchoError &&
        error.problem === failure &&
        !error.message.includes("private-output"),
    );
    const previous = f.calls().filter((call) => call.includes(`--project-name ${f.project} `));
    assert.ok(previous.some((call) => call.endsWith(" stop database api deriver")));
    assert.ok(previous.some((call) => call.endsWith(" start database api deriver")));
    assert.ok(previous.every((call) => !call.includes(" down") && !call.includes("pg_restore")));
    assert.equal(honchoProject(f.home), f.project);
    assert.equal(honchoAddress(f.home), "http://127.0.0.1:15846");
    assert.equal(existsSync(f.journal), false);
  });
}

test("an interrupted rollback restarts the previous project without dropping the candidate twice", async (t) => {
  const f = restoreFixture(t);
  const prepared = await prepareHonchoRestore(f.home, f.restore);
  writeFileSync(join(f.home, "start-fails"), "");
  await assert.rejects(prepared.rollback(), HonchoError);
  assert.ok(existsSync(f.journal));
  rmSync(join(f.home, "start-fails"));
  await recoverHonchoRestore(f.home, "rollback");
  await prepared.rollback();
  assert.equal(f.calls().filter((call) => call.includes(" down --volumes")).length, 1);
  assert.equal(existsSync(f.journal), false);
  assert.equal(honchoProject(f.home), f.project);
});

test("a healthy project is selected only at commit, retaining the previous generation on disk", async (t) => {
  const f = restoreFixture(t);
  const prepared = await prepareHonchoRestore(f.home, f.restore);
  assert.equal(prepared.url, "http://127.0.0.1:15836");
  assert.equal(honchoProject(f.home), f.project);
  assert.equal(statSync(f.journal).mode & 0o777, 0o600);
  assert.ok(!readFileSync(f.journal, "utf8").includes("HONCHO_"));
  await assert.rejects(prepareHonchoRestore(f.home, f.restore), HonchoError);
  await recoverHonchoRestore(f.home, "commit");
  await prepared.commit();
  const selected = honchoProject(f.home);
  const files = honchoFiles(f.home);
  assert.notEqual(selected, f.project);
  assert.equal(honchoAddress(f.home), prepared.url);
  assert.equal(
    readEnvFile(files.env).NOVOGENT_MODEL_ADDRESS,
    "http://127.0.0.1:15831/memory-model/v1",
  );
  assert.equal(statSync(files.env).mode & 0o777, 0o600);
  assert.equal(statSync(join(f.prior.folder, "project")).mode & 0o777, 0o600);
  assert.equal(readEnvFile(f.prior.env).HONCHO_PORT, "15846");
  assert.ok(
    f
      .calls()
      .some(
        (call) => call.includes(`--project-name ${selected} `) && call.includes(" pg_restore "),
      ),
  );
  assert.ok(f.calls().every((call) => !call.includes(" down")));
  const second = await prepareHonchoRestore(f.home, f.restore);
  await assert.rejects(prepared.rollback(), HonchoError);
  await second.rollback();
  assert.equal(honchoProject(f.home), selected);
  assert.equal(honchoAddress(f.home), prepared.url);
});

test("a previously idle Honcho stays idle on rollback", async (t) => {
  const f = restoreFixture(t);
  writeFileSync(join(f.home, "idle"), "");
  const prepared = await prepareHonchoRestore(f.home, f.restore);
  await prepared.rollback();
  assert.ok(f.calls().every((call) => !call.includes(" start ") && !call.includes(" stop ")));
});

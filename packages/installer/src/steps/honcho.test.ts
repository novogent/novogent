import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";

import { readEnvFile } from "../state.ts";
import {
  HONCHO_COMPOSE,
  HONCHO_DIMENSIONS,
  HonchoError,
  honchoFiles,
  honchoProject,
  honchoSupported,
  setUpHoncho,
} from "./honcho.ts";

const repository = join(import.meta.dirname, "..", "..", "..", "..");

test("Novogent runs Honcho with the compose file deploy/honcho ships", () => {
  assert.equal(
    HONCHO_COMPOSE,
    readFileSync(join(repository, "deploy/honcho/compose.yaml"), "utf8"),
  );
  assert.ok(HONCHO_COMPOSE.includes(`\${HONCHO_EMBEDDING_DIMENSIONS:-${HONCHO_DIMENSIONS}}`));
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
  assert.equal(readFileSync(files.compose, "utf8"), HONCHO_COMPOSE);
  assert.match(
    readFileSync(log, "utf8"),
    new RegExp(`compose --project-name ${honchoProject(home)} .* pull --quiet`),
  );

  await setUpHoncho(home, { serverPort: 15831, model: null });
  assert.equal(readEnvFile(files.env).HONCHO_JWT_SECRET, first.HONCHO_JWT_SECRET);

  process.env.PATH = join(scratch, "nothing");
  await assert.rejects(
    setUpHoncho(home, { serverPort: 15831, model: null }),
    (error) => error instanceof HonchoError && error.problem === "noDocker",
  );
});

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { verifyHome } from "./discovery";
import { profilesListSchema } from "./schemas";

async function setup(t: TestContext) {
  const home = await mkdtemp(join(tmpdir(), "novogent-discovery-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const identity = "1".repeat(32);
  await writeFile(join(home, "install_id"), identity);
  const dir = (name: string) => join(home, "profiles", name);
  await mkdir(dir("ada"), { recursive: true });
  const list = (name: string, previous: string[] = []) =>
    profilesListSchema.parse({
      install_id: identity,
      profiles: [
        { name: "default", is_default: true, path: home },
        { name, is_default: false, path: dir(name), previous_names: previous },
      ],
    });
  return { home, dir, list };
}

test("a rename keeps directory proof while a namesake receives different proof", async (t) => {
  const { home, dir, list } = await setup(t);
  const before = await verifyHome({ home }, list("ada"));
  await rename(dir("ada"), dir("bora"));
  const moved = await verifyHome({ home }, list("bora", ["ada"]));
  assert.equal(before.profiles[1]?.proof, moved.profiles[1]?.proof);
  assert.deepEqual(moved.profiles[1]?.previousNames, ["ada"]);
  await mkdir(dir("ada"));
  const replacement = await verifyHome({ home }, list("ada"));
  assert.notEqual(before.profiles[1]?.proof, replacement.profiles[1]?.proof);
});

test("discovery refuses another installation, malformed rows and links", async (t) => {
  const { home, dir, list } = await setup(t);
  const roster = list("ada");
  await assert.rejects(
    verifyHome({ home }, { ...roster, install_id: "2".repeat(32) }),
    /another installation/,
  );
  await assert.rejects(
    verifyHome({ home }, { ...roster, profiles: roster.profiles.slice(1) }),
    /Incomplete/,
  );
  assert.throws(() => list("../elsewhere"));
  await symlink(dir("ada"), dir("linked"), "dir");
  await assert.rejects(verifyHome({ home }, list("linked")), /Inconsistent/);
});

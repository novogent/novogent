import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { HermesHub } from "./hub";
import { applySkillCache, readBundle, readCompanySkills, skillBundle } from "./skill-cache";
import { CHOSEN_BOTS, skillFolders, skillsForChosenBots } from "./skill-files";
import { skillDocument, SkillTaken, skillVersion } from "./skill-writing";

const instructions = skillDocument("pricing", "When quoting a price", "Read the price list.");
const reference = "references/price.md";
const content = "Use the latest price.";

async function put(folder: string, path: string, text: string | Buffer) {
  const file = join(folder, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text);
  return file;
}

async function fixture(t: TestContext) {
  const base = await mkdtemp(join(tmpdir(), "novogent-skill-cache-"));
  t.after(() => rm(base, { recursive: true, force: true }));
  const machine = async (name: string) => {
    const cwd = join(base, name);
    await mkdir(cwd);
    const hub = new HermesHub({ cwd, install: { home: cwd, agentDir: "unused", bin: "unused" } });
    return { hub, skills: join(cwd, "skills") };
  };
  const primary = await machine("primary");
  const remote = await machine("companion");
  const folder = join(primary.skills, "sales", "pricing");
  await put(folder, "SKILL.md", instructions);
  await put(folder, reference, content);
  await put(folder, CHOSEN_BOTS, "");
  const bundle = await readBundle(folder, "pricing");
  return { primary, remote, folder, bundle };
}

test("a companion sees the entire skill and chosen-only defaults, including later changes and removal", async (t) => {
  const { primary, remote, folder, bundle } = await fixture(t);
  const local = await put(
    remote.skills,
    "own/SKILL.md",
    skillDocument("own", "Local", "Keep this."),
  );
  const skills = await readCompanySkills(primary.hub);
  assert.deepEqual(skills, [bundle]);
  assert.deepEqual(bundle.files, [{ path: reference, content }]);
  assert.equal(bundle.newBots, false);
  await applySkillCache(remote.hub, skills);
  const rel = (await skillFolders(remote.skills)).get("pricing");
  assert.ok(rel);
  const copy = join(remote.skills, rel);
  assert.deepEqual(await readBundle(copy, "pricing"), bundle);
  assert.deepEqual(await skillsForChosenBots(remote.skills), ["pricing"]);
  await rm(join(folder, CHOSEN_BOTS));
  await applySkillCache(remote.hub, await readCompanySkills(primary.hub));
  assert.deepEqual(await skillsForChosenBots(remote.skills), []);
  await put(folder, reference, "Ask for the current quote.");
  await applySkillCache(remote.hub, await readCompanySkills(primary.hub));
  assert.equal(await readFile(join(copy, reference), "utf8"), "Ask for the current quote.");
  assert.notEqual((await readBundle(copy, "pricing")).version, bundle.version);
  await applySkillCache(remote.hub, []);
  assert.equal((await skillFolders(remote.skills)).has("pricing"), false);
  assert.equal(await readFile(local, "utf8"), skillDocument("own", "Local", "Keep this."));
  assert.equal(await readFile(join(folder, "SKILL.md"), "utf8"), instructions);
});

test("a damaged or unsafe bundle cannot replace a published revision", async (t) => {
  const { remote, bundle } = await fixture(t);
  await applySkillCache(remote.hub, [bundle]);
  const altered = { ...bundle, newBots: true };
  for (const invalid of [
    { ...bundle, content: instructions + "changed" },
    { ...bundle, files: [] },
    { ...bundle, files: [{ path: reference, content: "changed" }] },
    { ...bundle, name: "../pricing" },
  ])
    await assert.rejects(applySkillCache(remote.hub, [invalid]));
  await assert.rejects(applySkillCache(remote.hub, [bundle, altered]));
  for (const path of [
    "references/../out.md",
    "scripts/run.py",
    "templates/auth.json",
    "assets/run.sh",
    "references/.env",
  ]) {
    const version = skillVersion(instructions, [
      { path, digest: createHash("sha256").update(content).digest("hex") },
    ]);
    assert.equal(
      skillBundle.safeParse({ ...bundle, files: [{ path, content }], version }).success,
      false,
    );
  }
  assert.deepEqual(await readCompanySkills(remote.hub), [bundle]);
});

test("a primary never sends partial skills, linked files, private text or executable content", async (t) => {
  const { primary, folder } = await fixture(t);
  const invalid = [
    ["references/private.txt", "fixture"],
    ["templates/test.txt", "password: fixture"],
    ["assets/test.json", JSON.stringify({ token: "fixture" })],
    ["references/command.md", "!`fixture`"],
    ["references/data.txt", "before\0after"],
    ["assets/test.txt", Buffer.from([255])],
    ["scripts/tool.py", "fixture"],
  ] as const;
  for (const [path, value] of invalid) {
    const file = await put(folder, path, value);
    await assert.rejects(readCompanySkills(primary.hub));
    await rm(dirname(file) === join(folder, "references") ? file : dirname(file), {
      recursive: true,
    });
  }
  const link = join(folder, "references", "linked.md");
  await symlink(join(folder, reference), link);
  await assert.rejects(readBundle(folder, "pricing"));
  await rm(link);
  if (process.platform !== "win32") {
    await chmod(join(folder, reference), 0o700);
    await assert.rejects(readBundle(folder, "pricing"));
    await chmod(join(folder, reference), 0o600);
  }
  await put(primary.skills, "other/SKILL.md", instructions);
  await assert.rejects(readCompanySkills(primary.hub));
});

test("a local namesake or unowned cache blocks replacement without losing a file", async (t) => {
  const { remote, bundle } = await fixture(t);
  const local = await put(remote.skills, "personal/SKILL.md", instructions);
  await assert.rejects(applySkillCache(remote.hub, [bundle]), SkillTaken);
  assert.equal(await readFile(local, "utf8"), instructions);
  await rm(local);
  const unmanaged = await put(remote.skills, "novogent-company/keep.txt", "unrelated");
  await assert.rejects(applySkillCache(remote.hub, [bundle]));
  assert.equal(await readFile(unmanaged, "utf8"), "unrelated");
});

test("a cache with an extra file cannot be deleted as an owned revision", async (t) => {
  const { remote, bundle } = await fixture(t);
  await applySkillCache(remote.hub, [bundle]);
  const rel = (await skillFolders(remote.skills)).get("pricing");
  assert.ok(rel);
  const extra = await put(join(remote.skills, rel), "references/unrelated.md", "unrelated");
  await assert.rejects(applySkillCache(remote.hub, []));
  assert.equal(await readFile(extra, "utf8"), "unrelated");
});

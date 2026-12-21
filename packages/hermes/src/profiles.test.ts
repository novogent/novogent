import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";

import { create, extract, list } from "tar";
import { z } from "zod";

import { exportProfile } from "./profiles";

// Hermes 0.23.4's export (`hermes_cli/profiles.py`) archives a profile with its links kept as
// links, and its import (`hermes_cli/archive_safe.py`) refuses any entry that is not a file or a
// folder; every Bot Novogent makes holds a link to Novogent's plugin.

const work = await mkdtemp(join(tmpdir(), "novogent-export-test-"));
after(() => rm(work, { recursive: true, force: true }));

const LONG = "a-skill-whose-folder-name-is-long-enough-to-need-an-extended-header-in-a-tar-archive";

/** A profile folder as Novogent leaves one: its own files, the plugin linked in, a link outside. */
async function profileFolder(): Promise<string> {
  const plugin = join(work, "root", "plugins", "novogent");
  await mkdir(plugin, { recursive: true });
  await writeFile(join(plugin, "plugin.yaml"), "name: novogent\n");
  const profile = join(work, "root", "profiles", "ledger");
  await mkdir(join(profile, "plugins"), { recursive: true });
  await mkdir(join(profile, "skills", LONG), { recursive: true });
  await writeFile(join(profile, "SOUL.md"), "You keep the books.\n");
  await writeFile(join(profile, "skills", LONG, "SKILL.md"), "# Close the month\n");
  for (const dir of ["cron", "sessions", "memories"]) await mkdir(join(profile, dir));
  for (const file of [
    "state.db",
    "state.db-wal",
    "state.db-shm",
    "sessions/old.json",
    "memories/MEMORY.md",
    "cron/jobs.json",
    "gateway.lock",
    "install_id",
  ])
    await writeFile(join(profile, file), "fixture");
  await symlink(plugin, join(profile, "plugins", "novogent"), "dir");
  await symlink(join(work, "elsewhere.txt"), join(profile, "notes.txt"));
  return profile;
}

/** The API host's export: the profile folder archived as `ledger/` at the asked path, links kept. */
const host = (profile: string) => ({
  api: {
    async request<T>(
      _method: string,
      path: string,
      request: { body?: unknown; schema: z.ZodType<T> },
    ): Promise<T> {
      assert.equal(path, "/api/profiles/ledger/export");
      const { output } = z.object({ output: z.string() }).parse(request.body);
      await create({ gzip: true, file: output, cwd: dirname(profile) }, ["ledger"]);
      return request.schema.parse({ archive: output });
    },
  },
});

test("an exported Bot keeps its portable files and leaves links, runtime identity and chat history behind", async () => {
  const file = join(work, "ledger.tar.gz");
  await writeFile(file, await exportProfile(host(await profileFolder()), "ledger"));

  const entries: { path: string; type: string }[] = [];
  await list({
    file,
    onEntry: (entry) => entries.push({ path: entry.path, type: entry.type }),
  });
  assert.deepEqual(
    entries.filter((entry) => entry.type !== "File" && entry.type !== "Directory"),
    [],
  );
  const paths = entries.map((entry) => entry.path.replace(/\/$/, ""));
  assert.ok(!paths.includes("ledger/plugins/novogent"), "the plugin link is left out");
  assert.ok(!paths.includes("ledger/notes.txt"), "a link out of the profile is left out");
  assert.ok(paths.includes("ledger/cron/jobs.json"));
  assert.ok(paths.includes("ledger/memories/MEMORY.md"));
  assert.deepEqual(
    paths.filter((path) => /^ledger\/(?:state\.db|sessions|gateway\.lock|install_id)/.test(path)),
    [],
  );
  assert.ok(paths.includes("ledger/plugins"), "the folder that held the link stays");

  const out = join(work, "out");
  await mkdir(out);
  await extract({ file, cwd: out });
  assert.equal(await readFile(join(out, "ledger", "SOUL.md"), "utf8"), "You keep the books.\n");
  assert.equal(
    await readFile(join(out, "ledger", "skills", LONG, "SKILL.md"), "utf8"),
    "# Close the month\n",
  );
});

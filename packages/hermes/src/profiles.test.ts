import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";

import { create, extract, list } from "tar";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { z } from "zod";

import { HermesHub } from "./hub";
import { exportProfile, importProfile, ProfileRefused } from "./profiles";

// Hermes 1.0.7 exports links, including each Bot's link to the local Novogent plugin.

const work = await mkdtemp(join(tmpdir(), "novogent-export-test-"));
after(() => rm(work, { recursive: true, force: true }));

const LONG = "a-skill-whose-folder-name-is-long-enough-to-need-an-extended-header-in-a-tar-archive";
const LOCAL = [
  ".env",
  ".op.env",
  "auth.json",
  "auth.json.bak",
  "credentials.json",
  "vault/store.json",
  "proxy_token",
  "gateway-connections.json",
  "config.yaml.bak",
  "bot-desktop/browser-profile/Cookies",
  "novogent/authority.json",
  "novogent/server.json",
  "plugins/novogent-memory/plugin.yaml",
  "state.db",
  "state.db-wal",
  "state.db-shm",
  "response_store.db",
  "sessions/old.json",
  "gateway.lock",
  "install_id",
  "cron/output/old.txt",
  "memories/history.db",
  join("skills", LONG, ".ssh", "id_ed25519"),
  join("skills", LONG, ".env.local"),
  join("skills", LONG, "AUTH.json"),
  join("skills", LONG, "private.pem"),
  join("skills", LONG, "google_token.json"),
  join("skills", LONG, "credentials.json"),
];
const MEMORY_AND_JOBS = ["memories/MEMORY.md", "USER.md", "cron/jobs.json"];
const style = { tone: "direct", length: "short", rules: "Use tables." };
const model = { provider: "local", default: "ledger" };
const appearance = { hue: 31, avatar: { shape: "original" } };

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
  for (const file of [...LOCAL, ...MEMORY_AND_JOBS]) {
    await mkdir(dirname(join(profile, file)), { recursive: true });
    await writeFile(join(profile, file), "fixture");
  }
  await writeFile(
    join(profile, "config.yaml"),
    stringifyYaml({
      model: {
        ...model,
        api_key: "fixture",
        base_url: "fixture",
        extra_headers: { Authorization: "fixture" },
      },
      providers: { local: { token: "fixture" } },
      auth: { share_auth: true },
      display: { busy_input_mode: "queue" },
      skills: { auto_load: [LONG] },
      plugins: {
        entries: {
          novogent: {
            settings: {
              answer_style: { ...style, secret: "fixture" },
              authority: "fixture",
            },
          },
        },
      },
    }),
  );
  await writeFile(
    join(profile, "profile.yaml"),
    stringifyYaml({
      description: "Bookkeeper",
      previous_names: ["source"],
      ui_meta: {
        "hermes-bots": { title: "Ledger", session_id: "fixture" },
        novogent: { ...appearance, botId: "fixture" },
        conversations: { history: "fixture" },
      },
    }),
  );
  await symlink(plugin, join(profile, "plugins", "novogent"), "dir");
  await symlink(join(work, "elsewhere.txt"), join(profile, "notes.txt"));
  return profile;
}

const source = await profileFolder();

async function checkPortable(profile: string, duplicate: boolean) {
  const files = await readdir(profile, { recursive: true });
  for (const file of LOCAL) assert.ok(!files.includes(file), file);
  for (const file of MEMORY_AND_JOBS) assert.equal(files.includes(file), !duplicate, file);
  assert.deepEqual(parseYaml(await readFile(join(profile, "config.yaml"), "utf8")), {
    model,
    display: { busy_input_mode: "queue" },
    skills: { auto_load: [LONG] },
    plugins: { entries: { novogent: { settings: { answer_style: style } } } },
  });
  assert.deepEqual(parseYaml(await readFile(join(profile, "profile.yaml"), "utf8")), {
    description: "Bookkeeper",
    ui_meta: { "hermes-bots": { title: "Ledger" }, novogent: appearance },
  });
  assert.equal(await readFile(join(profile, "SOUL.md"), "utf8"), "You keep the books.\n");
  assert.equal(
    await readFile(join(profile, "skills", LONG, "SKILL.md"), "utf8"),
    "# Close the month\n",
  );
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
  await writeFile(file, await exportProfile(host(source), "ledger"));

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
  await checkPortable(join(out, "ledger"), false);
});

async function receive(bytes: Uint8Array, mode?: "duplicate") {
  const home = await mkdtemp(join(work, "target-"));
  const hub = new HermesHub({ install: { home, bin: "unused", agentDir: "unused" } });
  hub.api.request = async (method, path, request) => {
    assert.equal(method, "POST");
    assert.equal(path, "/api/profiles/import");
    const { archive, name } = z
      .object({ archive: z.string(), name: z.literal("copy") })
      .parse(request.body);
    await extract({ file: archive, cwd: home });
    return request.schema.parse({ name });
  };
  assert.equal(await importProfile(hub, bytes, "copy", mode), "copy");
  await checkPortable(join(home, "ledger"), mode === "duplicate");
}

test("a supplied archive loses credentials, plugin authority and local history before Hermes sees it", async () => {
  const file = join(work, "supplied.tar.gz");
  await create({ gzip: true, file, cwd: dirname(source) }, ["./ledger"]);
  await receive(await readFile(file));
});

test("a duplicate also leaves memory and schedules with the source", async () => {
  await receive(await exportProfile(host(source), "ledger"), "duplicate");
});

test("filtering cannot hide a second archive root from Hermes's single-profile check", async () => {
  const file = join(work, "multiple.tar.gz");
  await create({ gzip: true, file, cwd: join(work, "root") }, ["profiles", "plugins"]);
  await assert.rejects(receive(await readFile(file)), ProfileRefused);
});

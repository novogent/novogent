import assert from "node:assert/strict";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, beforeEach, test } from "node:test";

import { HermesApiError } from "./api";
import type { HermesHub } from "./hub";
import { CHOSEN_BOTS, skillFolders } from "./skill-files";
import {
  addCompanySkill,
  readSkill,
  rewriteSkill,
  saveSkill,
  shareSkill,
  skillDescription,
  skillDocument,
  skillReaders,
  SkillChanged,
  SkillFixed,
  SkillTaken,
  skillVersion,
  undoSkillStep,
} from "./skill-writing";
import { installTemplate } from "./templates";

// Sharing moves real folders, so these run on a Hermes home in a temporary folder. `pnpm
// hermes:contract` runs the whole life of a skill against Hermes itself.

const root = await realpath(await mkdtemp(join(tmpdir(), "novogent-skills-test-")));
after(() => rm(root, { recursive: true, force: true }));

const BOTS = ["ada", "bora", "cem"];
const company = join(root, "workspace", "skills");
const own = (bot: string) => join(root, "home", "profiles", bot, "skills");
let disabled: Record<string, string[]> = {};

const write = async (folder: string, name: string, body = "Step one.") => {
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "SKILL.md"), skillDocument(name, "When to use it", body));
};

beforeEach(async () => {
  await rm(join(root, "home"), { recursive: true, force: true });
  await rm(join(root, "workspace"), { recursive: true, force: true });
  await mkdir(company, { recursive: true });
  disabled = Object.fromEntries(BOTS.map((bot) => [bot, []]));
});

/** The folder Hermes reads a skill from: the Bot's own before the company's. */
async function find(bot: string, name: string) {
  for (const folder of [own(bot), company]) {
    const path = (await skillFolders(folder)).get(name);
    if (path) return { path: join(folder, path, "SKILL.md"), ours: folder !== company };
  }
  return null;
}

interface Sent {
  profile: string;
  name: string;
  enabled: boolean;
  content: string | null;
  write: { path: string; content: string }[];
  remove: string[];
}

const api = {
  async request(
    method: string,
    path: string,
    {
      profile: given,
      query,
      body,
    }: { profile?: string; query?: { name: string }; body?: Partial<Sent> },
  ) {
    // Novogent's plugin takes the profile in the body, as Hermes's own skill routes do.
    const profile = given ?? body?.profile ?? "";
    const route = `${method} ${path}`;
    if (route === "GET /api/config") return { skills: { disabled: disabled[profile] } };
    if (route === "PUT /api/config") return { ok: true };
    if (route === "PUT /api/skills/toggle") {
      const { name = "", enabled } = body ?? {};
      const rest = (disabled[profile] ?? []).filter((each) => each !== name);
      disabled[profile] = enabled ? rest : [...rest, name];
      return { ok: true, enabled };
    }
    if (route === "GET /api/skills") {
      const names = new Set([
        ...(await skillFolders(own(profile))).keys(),
        ...(await skillFolders(company)).keys(),
      ]);
      return Promise.all(
        [...names].map(async (name) => ({
          name,
          enabled: !disabled[profile]?.includes(name),
          provenance: (await find(profile, name))?.ours
            ? name === "arxiv"
              ? "bundled"
              : "agent"
            : "external",
        })),
      );
    }
    const name = query?.name ?? body?.name;
    const found = name ? await find(profile, name) : null;
    if (!found) throw new HermesApiError("Not Found", 404);
    if (route === "GET /api/skills/content")
      return { content: await readFile(found.path, "utf8"), path: found.path };
    if (route === "PUT /api/skills/content") {
      await writeFile(found.path, body?.content ?? "");
      return { success: true };
    }
    // Novogent's plugin, writing as Hermes's skill writer does.
    if (route === "POST /api/plugins/novogent/skills/write") {
      if (body?.content) await writeFile(found.path, body.content);
      for (const file of body?.write ?? []) {
        await mkdir(dirname(join(dirname(found.path), file.path)), { recursive: true });
        await writeFile(join(dirname(found.path), file.path), file.content);
      }
      for (const path of body?.remove ?? []) await rm(join(dirname(found.path), path));
      return { success: true };
    }
    throw new HermesApiError("Not Found", 404);
  },
};
const hub = {
  workspace: join(root, "workspace"),
  // Every command answers, such as the one that asks a Bot's chats to rebuild their prompt.
  install: { home: join(root, "home"), bin: "/usr/bin/true", agentDir: root },
  api,
  listBots: async () => BOTS.map((name) => ({ name })),
} as unknown as HermesHub;

test("a change to a skill's files is refused over a newer file, and its undo puts the files back", async () => {
  const folder = join(own("ada"), "invoices");
  await write(folder, "invoices");
  await mkdir(join(folder, "scripts"), { recursive: true });
  await writeFile(join(folder, "scripts", "overdue.py"), "print(1)\n");
  const read = await readSkill(hub, "ada", "invoices");
  assert.deepEqual(
    read.files.map((file) => file.path),
    ["scripts/overdue.py"],
  );
  await writeFile(join(folder, "scripts", "overdue.py"), "print(2)\n");
  const save = (version: string) =>
    saveSkill(hub, "ada", {
      name: "invoices",
      description: "When to use it",
      body: "Run scripts/overdue.py.",
      version,
      files: [{ path: "references/tone.md", content: "Short.\n" }],
      remove: ["scripts/overdue.py"],
    });
  await assert.rejects(save(read.version), SkillChanged);

  const step = await save((await readSkill(hub, "ada", "invoices")).version);
  assert.deepEqual(step.before?.files, {
    "references/tone.md": null,
    "scripts/overdue.py": "print(2)\n",
  });
  assert.equal(await readFile(join(folder, "references", "tone.md"), "utf8"), "Short.\n");
  await assert.rejects(readFile(join(folder, "scripts", "overdue.py")));

  await undoSkillStep(hub, "invoices", step);
  assert.equal(await readFile(join(folder, "scripts", "overdue.py"), "utf8"), "print(2)\n");
  await assert.rejects(readFile(join(folder, "references", "tone.md")));
  assert.match(await readFile(join(folder, "SKILL.md"), "utf8"), /Step one\./);
});

test("a new description or text keeps the rest of the front matter", () => {
  const content = `---\nname: notes\ndescription: "Old: words"\nversion: 1.2.0\n---\n\nOld text\n`;
  const next = rewriteSkill(content, "Use it for release notes: every Friday", "New text");
  assert.equal(skillDescription(next), "Use it for release notes: every Friday");
  assert.match(next, /^---\nname: notes\n[\s\S]*version: 1\.2\.0\n---\n\nNew text\n$/);
  assert.equal(rewriteSkill(content, "Old: words", "Old text"), content);
});

test("a skill turned on for another Bot is moved, never copied, and stays off for the rest", async () => {
  await write(join(own("ada"), "sales", "pricing"), "pricing");
  await shareSkill(hub, "ada", "pricing", ["bora"]);

  assert.deepEqual([...(await skillFolders(own("ada"))).keys()], []);
  assert.deepEqual([...(await skillFolders(company))], [["pricing", "sales/pricing"]]);
  assert.ok((await readdir(join(company, "sales", "pricing"))).includes(CHOSEN_BOTS));
  assert.deepEqual(disabled, { ada: [], bora: [], cem: ["pricing"] });
  assert.deepEqual(await skillReaders(hub, "ada", "pricing"), {
    newBots: false,
    bots: [
      { id: "bora", use: "needed", other: false },
      { id: "cem", use: "off", other: false },
    ],
  });

  // One text: a change made through one Bot is what the other reads.
  const { content } = (await api.request("GET", "/api/skills/content", {
    profile: "ada",
    query: { name: "pricing" },
  })) as { content: string };
  const saved = { name: "pricing", description: "When to use it", body: "Step two." };
  const step = await saveSkill(hub, "bora", { ...saved, version: skillVersion(content) });
  assert.equal(step.holder, null);
  assert.match(await readFile((await find("ada", "pricing"))?.path ?? "", "utf8"), /Step two\./);
  await assert.rejects(
    saveSkill(hub, "ada", { ...saved, version: skillVersion(content) }),
    SkillChanged,
  );
});

test("a Bot's own skill of the same name, and a built-in one, are left as they are", async () => {
  await write(join(own("ada"), "pricing"), "pricing");
  await write(join(own("bora"), "pricing"), "pricing", "Another way.");
  await assert.rejects(shareSkill(hub, "ada", "pricing", ["bora"]), SkillTaken);
  assert.equal((await find("ada", "pricing"))?.ours, true);
  assert.deepEqual((await skillReaders(hub, "ada", "pricing"))?.bots[0], {
    id: "bora",
    use: "off",
    other: true,
  });

  await write(join(own("ada"), "arxiv"), "arxiv");
  await assert.rejects(shareSkill(hub, "ada", "arxiv", ["cem"]), SkillFixed);
  assert.equal(await skillReaders(hub, "ada", "arxiv"), null);
});

test("a ready-made skill arrives once, on only for its Bots, and one that is there keeps its text", async () => {
  const files = [
    { path: "SKILL.md", content: skillDocument("billing", "When money is due", "Step one.") },
    { path: "references/terms.md", content: "Thirty days." },
  ];
  await addCompanySkill(hub, "billing", files, ["ada"]);
  assert.deepEqual(disabled, { ada: [], bora: ["billing"], cem: ["billing"] });
  assert.equal(
    await readFile(join(company, "billing", "references", "terms.md"), "utf8"),
    "Thirty days.",
  );

  await writeFile(join(company, "billing", "references", "terms.md"), "Ten days.");
  await addCompanySkill(hub, "billing", files, ["bora"]);
  assert.deepEqual(disabled, { ada: [], bora: [], cem: ["billing"] });
  assert.equal(
    await readFile(join(company, "billing", "references", "terms.md"), "utf8"),
    "Ten days.",
    "the company's own wording stays",
  );
  await assert.rejects(
    addCompanySkill(hub, "notes", [{ path: "../notes.md", content: "" }], ["ada"]),
    /not a file of a skill/,
  );
});

test("a template's skill the company already has is turned on for the new Bot, never copied", async () => {
  await write(join(own("ada"), "sales", "pricing"), "pricing");
  await write(join(own("ada"), "refunds"), "refunds");
  await write(join(company, "tone"), "tone");
  disabled.cem = ["tone"];
  const file = (folder: string, name: string, body = "Step one.") => ({
    path: `skills/${folder}/SKILL.md`,
    content: skillDocument(name, "When to use it", body),
  });
  await installTemplate(
    hub,
    "cem",
    [
      { path: "distribution.yaml", content: "name: ada\n" },
      file("sales/pricing", "pricing"),
      file("refunds", "refunds", "Another way."),
      file("tone", "tone"),
    ],
    { skills: ["pricing", "refunds", "tone"], routines: [] },
  );

  assert.equal((await find("cem", "pricing"))?.path, (await find("ada", "pricing"))?.path);
  assert.deepEqual(disabled, { ada: [], bora: ["pricing"], cem: [] });
  assert.equal((await find("ada", "refunds"))?.ours, true, "a skill with other words was taken");
  assert.equal(await find("cem", "refunds"), null);
});

test("a skill that cannot be moved is off for nobody", async () => {
  await write(join(own("ada"), "pricing"), "pricing");
  // A file stands where the skill's category folder would go.
  await rename(join(own("ada"), "pricing"), join(root, "held"));
  await mkdir(join(own("ada"), "sales"), { recursive: true });
  await rename(join(root, "held"), join(own("ada"), "sales", "pricing"));
  await writeFile(join(company, "sales"), "");
  await assert.rejects(shareSkill(hub, "ada", "pricing", ["bora"]));
  assert.deepEqual(disabled, { ada: [], bora: [], cem: [] });
  assert.equal(
    dirname((await find("ada", "pricing"))?.path ?? ""),
    join(own("ada"), "sales", "pricing"),
  );
});

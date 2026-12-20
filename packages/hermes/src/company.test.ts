import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { joinCompanySkills } from "./company";
import type { HermesHub } from "./hub";
import { CHOSEN_BOTS } from "./skill-files";

const home = await mkdtemp(join(tmpdir(), "novogent-company-test-"));
after(() => rm(home, { recursive: true, force: true }));

test("every Bot reads the company's know-how, and only the review Bot writes new skills into it", async () => {
  const workspace = join(home, "workspace");
  await mkdir(join(workspace, "skills"), { recursive: true });
  const folder = await realpath(join(workspace, "skills"));
  // The same folder through a link, as a working folder reached another way leaves it.
  await symlink(workspace, join(home, "linked"), "dir");
  const linked = join(home, "linked", "skills");
  const configs: Record<string, { external_dirs?: string[]; create_dir?: string }> = {
    ada: { external_dirs: ["/srv/team-skills"] },
    bora: { external_dirs: [folder], create_dir: folder },
    cem: { external_dirs: [folder] },
    dara: { external_dirs: [linked, "/srv/team-skills"] },
  };
  const writes: Record<string, unknown> = {};
  const api = {
    async request(method: string, _path: string, options: { profile: string; body?: unknown }) {
      if (method === "GET") return { skills: configs[options.profile] };
      writes[options.profile] = options.body;
      return { ok: true };
    },
  };
  const company = { workspace, api } as unknown as HermesHub;
  for (const profile of ["ada", "bora", "cem", "dara"])
    await joinCompanySkills(company, profile, "ada");
  assert.deepEqual(writes, {
    ada: { config: { skills: { external_dirs: ["/srv/team-skills"], create_dir: folder } } },
    bora: { config: { skills: { external_dirs: [folder], create_dir: "" } } },
    dara: { config: { skills: { external_dirs: ["/srv/team-skills", folder], create_dir: "" } } },
  });
});

test("a Bot that joins starts with the skills for chosen Bots off, and one already there keeps its own", async () => {
  const workspace = join(home, "chosen");
  for (const name of ["pricing", "handover"]) {
    await mkdir(join(workspace, "skills", name), { recursive: true });
    await writeFile(join(workspace, "skills", name, "SKILL.md"), `---\nname: ${name}\n---\n`);
  }
  await writeFile(join(workspace, "skills", "pricing", CHOSEN_BOTS), "");
  const folder = await realpath(join(workspace, "skills"));
  const configs: Record<string, object> = {
    ada: { disabled: ["arxiv"] },
    bora: { external_dirs: [folder], create_dir: folder },
  };
  const writes: Record<string, unknown> = {};
  const api = {
    async request(method: string, _path: string, options: { profile: string; body?: unknown }) {
      if (method === "GET") return { skills: configs[options.profile] };
      writes[options.profile] = options.body;
      return { ok: true };
    },
  };
  for (const profile of ["ada", "bora"])
    await joinCompanySkills({ workspace, api } as unknown as HermesHub, profile, null);
  assert.deepEqual(writes, {
    ada: {
      config: {
        skills: { external_dirs: [folder], create_dir: "", disabled: ["arxiv", "pricing"] },
      },
    },
    bora: { config: { skills: { external_dirs: [folder], create_dir: "" } } },
  });
});

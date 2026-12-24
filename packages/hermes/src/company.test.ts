import assert from "node:assert/strict";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import {
  GUIDE_SKILL,
  joinCompanySkills,
  keepGuide,
  noHermesSuggestions,
  setApprovalMode,
  writeCompanyFile,
} from "./company";
import { HermesHub } from "./hub";
import { CHOSEN_BOTS } from "./skill-files";

const home = await mkdtemp(join(tmpdir(), "novogent-company-test-"));
after(() => rm(home, { recursive: true, force: true }));

test("overlapping publications on one root leave the latest complete policy", async () => {
  const hub = new HermesHub({
    install: { bin: "/usr/bin/false", agentDir: "", home, version: "1.0.7" },
  });
  const updates = Array.from({ length: 10 }, (_, index) => String(index).repeat(10000));
  try {
    await Promise.all(updates.map((text) => writeCompanyFile(hub, "operating-policy.md", text)));
    assert.equal(
      await readFile(join(home, "novogent", "operating-policy.md"), "utf8"),
      updates.at(-1),
    );
  } finally {
    await hub.close();
  }
});

test("a Bot without an approval mode of its own gets the policy's, once", async () => {
  const hub = new HermesHub({
    install: { bin: "/usr/bin/false", agentDir: "", home, version: "1.1.0" },
  });
  let config: Record<string, unknown> = {};
  let writes = 0;
  hub.api.request = async (method, _path, { body, schema }) => {
    if (method === "PUT") {
      writes += 1;
      config = (body as { config: Record<string, unknown> }).config;
    }
    return schema.parse(method === "PUT" ? { ok: true } : config);
  };
  try {
    await setApprovalMode(hub.api, "default", "off");
    await setApprovalMode(hub.api, "default", "off");
    assert.equal(writes, 1);
    assert.deepEqual(config, { approvals: { mode: "off" } });
    config = { approvals: { mode: false } };
    await setApprovalMode(hub.api, "default", "off");
    assert.equal(writes, 1, "a bare off in YAML is off");
    await setApprovalMode(hub.api, "default", "smart");
    assert.equal(writes, 2);
  } finally {
    await hub.close();
  }
});

test("Hermes's own suggestions go off once, also where only the older one was off", async () => {
  const hub = new HermesHub({
    install: { bin: "/usr/bin/false", agentDir: "", home, version: "1.1.0" },
  });
  let config: Record<string, unknown> = { display: { prompt_suggestions: false } };
  let writes = 0;
  hub.api.request = async (method, _path, { body, schema }) => {
    if (method === "PUT") {
      writes += 1;
      config = (body as { config: Record<string, unknown> }).config;
    }
    return schema.parse(method === "PUT" ? { ok: true } : config);
  };
  try {
    await noHermesSuggestions(hub.api, "ada");
    await noHermesSuggestions(hub.api, "ada");
    assert.equal(writes, 1);
    assert.deepEqual(config, {
      display: { prompt_suggestions: false },
      cron: { proactive: false },
    });
  } finally {
    await hub.close();
  }
});

test("nobody else on the computer writes into the folder of the company's files, an older one included", async () => {
  const root = await mkdtemp(join(tmpdir(), "novogent-company-mode-"));
  const hub = new HermesHub({
    install: { bin: "/usr/bin/false", agentDir: "", home: root, version: "1.0.7" },
  });
  const folder = join(root, "novogent");
  try {
    await mkdir(folder);
    await chmod(folder, 0o777);
    await writeCompanyFile(hub, "operating-policy.md", "Rules");
    assert.equal((await stat(folder)).mode & 0o777, 0o700);
    assert.equal(await readFile(join(folder, "operating-policy.md"), "utf8"), "Rules");
  } finally {
    await hub.close();
    await rm(root, { recursive: true, force: true });
  }
});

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
    ada: {
      config: {
        skills: {
          external_dirs: ["/srv/team-skills"],
          create_dir: folder,
          disabled: ["hermes-agent"],
        },
      },
    },
    bora: { config: { skills: { external_dirs: [folder], create_dir: "" } } },
    dara: { config: { skills: { external_dirs: ["/srv/team-skills", folder], create_dir: "" } } },
  });
});

test("a Bot with Novogent's plugin keeps the guide in every conversation, beside its own skills", async () => {
  const configs: Record<string, object> = {
    ada: { plugins: { enabled: ["novogent"] }, skills: { auto_load: ["pricing"] } },
    bora: { plugins: { enabled: ["novogent"] }, skills: { auto_load: [GUIDE_SKILL] } },
    cem: { plugins: { enabled: [] }, skills: { auto_load: [GUIDE_SKILL, "pricing"] } },
    dara: {},
  };
  const writes: Record<string, unknown> = {};
  const api = {
    async request(method: string, _path: string, options: { profile: string; body?: unknown }) {
      if (method === "GET") return configs[options.profile];
      writes[options.profile] = options.body;
      return { ok: true };
    },
  };
  const install = { bin: "/usr/bin/false", agentDir: "", home };
  const hub = { api, install } as unknown as HermesHub;
  for (const profile of Object.keys(configs)) await keepGuide(hub, profile);
  assert.deepEqual(writes, {
    ada: { config: { skills: { auto_load: [GUIDE_SKILL, "pricing"] } } },
    cem: { config: { skills: { auto_load: ["pricing"] } } },
  });
});

test("a Bot that joins starts with the skills for chosen Bots and Hermes's own off, and one already there keeps its own", async () => {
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
        skills: {
          external_dirs: [folder],
          create_dir: "",
          disabled: ["arxiv", "pricing", "hermes-agent"],
        },
      },
    },
    bora: { config: { skills: { external_dirs: [folder], create_dir: "" } } },
  });
});

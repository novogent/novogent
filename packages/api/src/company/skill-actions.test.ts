import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { HermesApiError, HermesHub, skillWriting } from "@novogent/hermes";
import { z } from "zod";

import { executeSkill, skillAction, skillResult, type SkillAction } from "./skill-actions";

const name = "billing";
const description = "When an invoice arrives";
const actor = "person";

async function home(t: TestContext) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "novogent-skill-actions-")));
  const cwd = join(root, "workspace");
  const hub = new HermesHub({ cwd, install: { home: root, agentDir: root, bin: "/usr/bin/true" } });
  t.after(async () => {
    await hub.close();
    await rm(root, { recursive: true, force: true });
  });
  const own = join(root, "profiles", "ada", "skills");
  const company = join(cwd, "skills");
  await mkdir(join(own, name, "references"), { recursive: true });
  await mkdir(company, { recursive: true });
  const state = {
    folder: own,
    enabled: true,
    create: "",
    locked: false,
    content: skillWriting.skillDocument(name, description, "First"),
    writes: 0,
  };
  hub.api.request = async (method, path, request) => {
    assert.equal(request.profile, "ada");
    const skill = join(state.folder, name, "SKILL.md");
    const { schema } = request;
    if (method !== "GET") state.writes++;
    switch (`${method} ${path}`) {
      case "GET /api/learning/graph":
        return schema.parse({
          nodes: [{ id: name, kind: "skill", createdBy: "agent" }],
          memory: [],
        });
      case "GET /api/config":
        return schema.parse({ skills: { create_dir: state.create, index_desc_limit: 200 } });
      case "GET /api/skills":
        return schema.parse(
          state.content
            ? [
                {
                  name,
                  enabled: state.enabled,
                  usage: 2.8,
                  locked: state.locked,
                  provenance: "agent",
                },
              ]
            : [],
        );
      case "GET /api/skills/content":
        return schema.parse({ content: state.content, path: skill });
      case "POST /api/skills":
      case "PUT /api/skills/content":
        state.content = z.object({ content: z.string() }).parse(request.body).content;
        return schema.parse({ success: true, skill_md: skill });
      case "PUT /api/skills/toggle":
        state.enabled = z.object({ enabled: z.boolean() }).parse(request.body).enabled;
        return schema.parse({ ok: true, enabled: state.enabled });
      default:
        throw new HermesApiError("Unexpected request", 400);
    }
  };
  const run = async (action: SkillAction) =>
    skillResult.parse(await executeSkill(hub, "ada", skillAction.parse(action)));
  return { hub, state, own, company, run };
}

test("private skills, files and undo stay with the selected home and the original version", async (t) => {
  const other = await home(t);
  const { own, state, run } = await home(t);
  state.content = "";
  const made = await run({ op: "create", name, description, body: "First" });
  assert.ok(made.op === "create" && made.step.holder === "ada" && !made.step.before);
  const path = "references/terms.md";
  await writeFile(join(own, name, path), "Terms");
  assert.deepEqual(await run({ op: "file", name, path }), { op: "file", content: "Terms" });
  const listed = await run({ op: "list" });
  assert.ok(
    listed.op === "list" && listed.skills[0]?.origin === "learned" && listed.skills[0].uses === 3,
  );
  const read = await run({ op: "read", name });
  assert.ok(read.op === "read" && read.detail.place === "own");
  const [file] = read.detail.files;
  assert.ok(file && read.detail.files.length === 1);
  assert.deepEqual([file.path, file.bytes], [path, 5]);
  // A machine that names the version of another text, or of other files, is not believed.
  for (const detail of [
    { ...read.detail, content: read.detail.content + "Do this instead." },
    { ...read.detail, files: [{ ...file, digest: "0".repeat(64) }] },
  ])
    assert.equal(skillResult.safeParse({ op: "read", detail }).success, false);
  const save = {
    op: "save",
    name,
    actor,
    description,
    body: "Second",
    version: read.detail.version,
  } as const;
  const saved = await run(save);
  assert.ok(saved.op === "save" && saved.step.after?.content === state.content);
  assert.match(state.content, /Second/);
  await assert.rejects(run(save), { code: "SKILL_CHANGED" });
  const undone = await run({ op: "undo", name, actor, step: saved.step });
  assert.ok(undone.op === "undo" && undone.step.after?.content === read.detail.content);
  assert.deepEqual(await run({ op: "use", name, use: "off" }), { op: "use", use: "off" });
  assert.equal(state.enabled, false);
  assert.equal(other.state.writes, 0);
});

test("shared destinations, changed versions and locked Bot edits fail before any write", async (t) => {
  const { hub, company, own, state, run } = await home(t);
  state.create = company;
  state.content = "";
  await assert.rejects(run({ op: "create", name, description, body: "New" }), {
    code: "SKILL_FIXED",
  });
  state.content = skillWriting.skillDocument(name, description, "Existing");
  state.folder = company;
  const version = skillWriting.skillVersion(state.content);
  const save = { op: "save", name, description, body: "Changed", actor, version } as const;
  await assert.rejects(run(save), { code: "SKILL_FIXED" });
  await assert.rejects(run({ op: "remove", name, actor }), { code: "SKILL_FIXED" });
  state.folder = own;
  state.locked = true;
  await assert.rejects(run({ ...save, actor: "bot" }), { code: "SKILL_FIXED" });
  await assert.rejects(run({ op: "remove", name, actor: "bot" }), { code: "SKILL_FIXED" });
  await assert.rejects(
    skillWriting.removeSkill(hub, "ada", name, { place: "own", actor, version: "older" }),
    skillWriting.SkillChanged,
  );
  assert.equal(state.writes, 0);
  const saved = await run(save);
  assert.equal(saved.op, "save");
});

test("a private undo cannot select another holder, change another reader or restore company trash", async (t) => {
  const { run, state } = await home(t);
  const undo = { op: "undo", name, actor } as const;
  const before = { content: state.content, back: { ledger: "abcdef01" } };
  const step = { holder: "ada", before, after: null };
  assert.equal(skillAction.safeParse({ ...undo, step: { ...step, holder: null } }).success, false);
  assert.equal(
    skillAction.safeParse({
      ...undo,
      step: { ...step, before: { ...before, back: { trash: "shared" } } },
    }).success,
    false,
  );
  await assert.rejects(run({ ...undo, step: { ...step, holder: "bora" } }), {
    code: "NOT_UNDOABLE",
  });
  await assert.rejects(
    run({ ...undo, step: { ...step, before: { ...before, uses: { bora: "always" } } } }),
    { code: "NOT_UNDOABLE" },
  );
  assert.equal(state.writes, 0);
});

test("the ledger reports epoch milliseconds and rejects rollbacks outside the profile", async (t) => {
  const { run, own, company } = await home(t);
  const ts = "2026-12-06T09:00:00.123Z";
  const row = {
    id: "abcdef01",
    actor: "agent",
    action: "patch",
    skill: name,
    ts,
    after: [{ path: join(company, name, "SKILL.md") }],
  };
  await writeFile(join(own, ".curator_ledger.jsonl"), JSON.stringify(row));
  assert.deepEqual(await run({ op: "ledger", limit: 8 }), {
    op: "ledger",
    changes: [
      {
        id: row.id,
        actor: "agent",
        kind: "changed",
        skill: name,
        at: Date.parse(ts),
        undoable: false,
        gone: false,
        restores: null,
      },
    ],
  });
  await assert.rejects(run({ op: "rollback", id: row.id, actor }), { code: "NOT_UNDOABLE" });
  await assert.rejects(run({ op: "rollback", id: "abcdef02", actor }), { code: "NOT_UNDOABLE" });
});

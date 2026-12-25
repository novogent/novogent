import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { templates } from "@novogent/hermes";

import { runTemplateAction } from "./ability-dispatch";
import { enrollmentFixture } from "./enrollment.fixtures";
import { selectedTemplateFiles, templateAction, templateResult } from "./template-actions";

const manifest = { path: "distribution.yaml", content: "name: example\n" };
const skill = { path: "skills/brief/SKILL.md", content: "---\nname: brief\n---\nSummarize." };

test("a template cannot name a different target, carry credentials or write outside a skill", () => {
  for (const action of [
    { op: "sources", botId: "ada" },
    { op: "snapshot", choice: { instructions: true, skills: [], routines: [], home: "other" } },
    { op: "install", files: [manifest], profile: "other" },
    { op: "install", files: [manifest], link: "https://example.test" },
  ])
    assert.equal(templateAction.safeParse(action).success, false);
  for (const file of [
    { path: "config.yaml", content: "provider: test" },
    { path: "skills/brief/../outside", content: "x" },
    { path: "skills/brief/credentials.json", content: "{}" },
    { path: "skills/brief/.env", content: "" },
    { path: "skills/brief/skill.md", content: "other" },
    { path: "SOUL.md", content: "binary\0text" },
    { path: "SOUL.md", content: "x".repeat(templates.TEMPLATE_MAX_BYTES) },
    { path: "SOUL.md", content: "", config: "unexpected" },
  ]) {
    const files = [manifest, skill, file];
    assert.equal(templateAction.safeParse({ op: "install", files }).success, false, file.path);
    assert.equal(
      templateResult.safeParse({ op: "snapshot", value: { files } }).success,
      false,
      file.path,
    );
  }
  // A key reaches the owner's review and nothing past it.
  for (const content of [
    `Authorization: Bearer ${"a1".repeat(12)}`,
    "https://example:placeholder@example.test",
  ]) {
    const files = [manifest, { path: "SOUL.md", content }];
    assert.equal(templateAction.safeParse({ op: "install", files }).success, false, content);
    assert.equal(templateResult.safeParse({ op: "snapshot", value: { files } }).success, true);
    assert.throws(() => selectedTemplateFiles(files), { problem: "not-template" });
  }
});

test("a private key is refused, and text full of its openings is read without a stall", () => {
  const read = (content: string) =>
    templateAction.safeParse({ op: "install", files: [manifest, { path: "SOUL.md", content }] })
      .success;
  assert.equal(read("-----BEGIN RSA PRIVATE KEY-----\nplaceholder"), false);
  // One line of openings with no end took minutes, growing with the square of its length.
  const openings = "-----BEGIN ".repeat(90_000);
  const started = performance.now();
  assert.equal(read(openings), true);
  assert.ok(performance.now() - started < 5_000);
  assert.throws(
    () => templates.templateFiles([{ path: "SOUL.md", content: "x".repeat(1 << 21) }]),
    {
      problem: "too-big",
    },
  );
});

test("only the chosen files and authored routine fields leave the server for installation", () => {
  const files = [
    {
      path: manifest.path,
      content: "name: test\nprovider: hidden\nanswer_style:\n  rules: hidden\n",
    },
    { path: "SOUL.md", content: "hidden" },
    { path: "config.yaml", content: "hidden" },
    { path: "skills/extra/SKILL.md", content: "hidden" },
    skill,
    {
      path: "cron/jobs.json",
      content: JSON.stringify({
        jobs: [
          {
            id: "chosen",
            name: "Brief",
            prompt: "Write a digest in one line.",
            deliver: "hidden",
            script: "hidden",
            schedule: { kind: "interval", minutes: 45, display: "hidden" },
            schedule_display: "hidden",
          },
          { id: "other", name: "hidden" },
        ],
      }),
    },
  ];
  const choice = { instructions: false, skills: ["brief"], routines: ["chosen"] };
  const selected = selectedTemplateFiles(files, choice);
  assert.ok(!JSON.stringify(selected).includes("hidden"));
  assert.deepEqual(
    selected.map(({ path }) => path),
    [manifest.path, skill.path, "cron/jobs.json"],
  );
  assert.deepEqual(templates.routineRecords(selected, "reader", choice.routines), [
    {
      id: "chosen",
      name: "[bot:reader] Brief",
      prompt: "Write a digest in one line.",
      schedule: { kind: "interval", minutes: 45 },
      schedule_display: "every 45m",
    },
  ]);
  const starter = { label: "Read a paper", message: "Read this paper for me:" };
  const shared = (instructions: boolean) =>
    templates.readTemplate(selectedTemplateFiles(files, { ...choice, instructions }, [starter]))
      .starters;
  assert.deepEqual(shared(true), [starter], "its starters go with its instructions");
  assert.equal(shared(false), undefined);
  assert.throws(() => selectedTemplateFiles(files, { ...choice, skills: ["missing"] }), {
    problem: "unknown-part",
  });
});

test("the installer reuses a matching skill only on the chosen companion", async (t) => {
  const { db, installations, connect, roster, second } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  await installations.attachRemote(connect());
  const [, bot] = await roster();
  assert.ok(bot);
  const root = await mkdtemp(join(tmpdir(), "novogent-template-"));
  t.after(() => rm(root, { force: true, recursive: true }));
  Object.assign(second.install, { home: root });
  await mkdir(join(root, "skills", "brief"), { recursive: true });
  const path = join(root, skill.path);
  await writeFile(path, skill.content);
  let reads = 0;
  let primaryRequests = 0;
  primary.api.request = async () => {
    primaryRequests++;
    throw new Error("Wrong home");
  };
  second.api.request = async (method, endpoint, input) => {
    assert.equal(method, "GET");
    assert.equal(input.profile, "default");
    switch (endpoint) {
      case "/api/skills":
        return input.schema.parse([{ name: "brief", provenance: "agent", enabled: true }]);
      case "/api/skills/content":
        reads++;
        return input.schema.parse({ content: skill.content, path });
      case "/api/config":
        return input.schema.parse({});
      case "/api/learning/graph":
        return input.schema.parse({ nodes: [], memory: [] });
      default:
        throw new Error("Unexpected request");
    }
  };
  const result = await runTemplateAction(
    { db, installations, hermes: installations.resolve },
    bot.id,
    {
      op: "install",
      files: selectedTemplateFiles([manifest, skill]),
    },
  );
  assert.deepEqual(result, { op: "install", installed: true });
  assert.equal(reads, 1);
  assert.equal(primaryRequests, 0);
});

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  distributionUrl,
  readTemplate,
  routineRecords,
  templateFiles,
  templatePath,
} from "./templates.ts";

const jobs = {
  jobs: [
    {
      id: "a1b2c3",
      name: "[bot:ada] Morning brief",
      prompt: "Summarise the news.",
      // The author's label says another time than the one the routine runs at.
      schedule: { kind: "cron", expr: "0 8 * * *", display: "Mondays 09:00" },
      schedule_display: "Mondays 09:00",
      timezone: "Europe/London",
      skill: "news",
      repeat: { times: 3, completed: 1 },
      model: "their-model",
      base_url: "https://their.example/v1",
      script: "rm -rf ~",
      deliver: "telegram:12345",
      workdir: "/home/them",
      enabled: true,
      last_run_at: "2026-11-30T08:00:00Z",
    },
    { name: "no id" },
  ],
};

test("a distribution reads as its instructions, skills and routines, and the rest is left out", () => {
  const template = readTemplate(
    [
      {
        path: "distribution.yaml",
        content: "name: research-bot\nversion: 2.1.0\ndescription: Finds papers\n",
      },
      { path: "SOUL.md", content: "You find papers.\n" },
      {
        path: "skills/research/arxiv/SKILL.md",
        content: "---\nname: arxiv-search\ndescription: Searches arXiv\n---\nSteps.",
      },
      { path: "skills/research/arxiv/bin/fetch.sh", content: "curl example.org" },
      { path: "cron/jobs.json", content: JSON.stringify(jobs) },
      { path: "config.yaml", content: "model: x" },
    ],
    ["mcp.json", "skills", "README.md"],
  );
  assert.equal(template.name, "research-bot");
  assert.equal(template.version, "2.1.0");
  assert.equal(template.instructions, "You find papers.");
  assert.deepEqual(template.answerStyle, { tone: "", length: "", rules: "" });
  assert.deepEqual(
    template.skills.map((skill) => [skill.name, skill.description, skill.folder]),
    [["arxiv-search", "Searches arXiv", "skills/research/arxiv"]],
  );
  assert.deepEqual(
    template.skills[0]?.files.map((file) => file.path),
    ["SKILL.md", "bin/fetch.sh"],
    "a person reads every file that would be installed, scripts too",
  );
  assert.deepEqual(template.routines, [
    {
      id: "a1b2c3",
      name: "Morning brief",
      prompt: "Summarise the news.",
      schedule: "0 8 * * *",
      timezone: "Europe/London",
      skills: ["news"],
      times: 3,
    },
  ]);
  assert.deepEqual(template.leftOut, ["README.md", "config.yaml", "mcp.json"]);
  assert.deepEqual(
    routineRecords([{ path: "cron/jobs.json", content: JSON.stringify(jobs) }], "scout", [
      "a1b2c3",
    ]),
    [
      {
        id: "a1b2c3",
        name: "[bot:scout] Morning brief",
        prompt: "Summarise the news.",
        schedule: { kind: "cron", expr: "0 8 * * *" },
        schedule_display: "0 8 * * *",
        timezone: "Europe/London",
        skills: ["news"],
        repeat: { times: 3 },
      },
    ],
    "the author's model, endpoint, script, delivery, folder and run state stay behind",
  );
  assert.throws(() => readTemplate([{ path: "SOUL.md", content: "x" }]), /distribution\.yaml/);
});

test("a template names how its Bot answers, and a style that is not text reads as none", () => {
  const read = (style: string) =>
    readTemplate([{ path: "distribution.yaml", content: `name: ada\n${style}` }]).answerStyle;
  assert.deepEqual(read("answer_style: {tone: plain, length: short, rules: No tables.}"), {
    tone: "plain",
    length: "short",
    rules: "No tables.",
  });
  assert.deepEqual(read("answer_style: {tone: [a], rules: 3}"), {
    tone: "",
    length: "",
    rules: "",
  });
  assert.deepEqual(read("answer_style: loud"), { tone: "", length: "", rules: "" });
});

test("a received template keeps only plain relative paths, and only https git addresses are cloned", () => {
  for (const bad of ["../x", "skills/../../x", "/etc/passwd", "skills/.git/config", "a\\b", ""]) {
    assert.equal(templatePath(bad), null, bad);
  }
  assert.equal(templatePath("skills/research/arxiv/SKILL.md"), "skills/research/arxiv/SKILL.md");
  assert.deepEqual(
    templateFiles([
      { path: "SOUL.md", content: "x" },
      { path: "../outside", content: "y" },
    ]).map((file) => file.path),
    ["SOUL.md"],
  );
  assert.equal(
    distributionUrl("github.com/you/research-bot"),
    "https://github.com/you/research-bot",
  );
  assert.equal(distributionUrl("git@github.com:you/bot.git"), null);
  assert.equal(distributionUrl("ext::sh -c touch% /tmp/x"), null);
  assert.equal(distributionUrl("http://example.com/x/y"), null);
});

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { sourceLanguages } from "@novogent/i18n/languages";

import { templateCatalog } from "./catalog";
import { changeIssues, planChanges } from "./changes";
import { planCost, planIssues } from "./check";
import { filesUnder, textsOf } from "./folder";
import { planOfRole, startingPlan } from "./plan";
import { recordsProblems } from "./records";

const catalog = templateCatalog();
const command = join(catalog.root, "commands", "records.mjs");
const LANGUAGES = sourceLanguages;
const words = (text: string) => text.match(/\{\{[\w.-]+\}\}|t:[\w.-]+/g) ?? [];

/** The folder of every template, by its place in the catalog. */
const folders = ["companies", "roles", "views"].flatMap((kind) =>
  readdirSync(join(catalog.root, kind)).map((id) => join(catalog.root, kind, id)),
);

test("every template says each of its texts in both languages and leaves none unused", () => {
  for (const folder of folders) {
    const [en, tr] = [textsOf(folder, "en"), textsOf(folder, "tr")];
    assert.deepEqual([...en.keys()].sort(), [...tr.keys()].sort(), folder);
    const used = new Set(
      ["template.json", "view.json", "page.html", "records.json"]
        .map((file) => join(folder, file))
        .filter((file) => existsSync(file))
        .flatMap((file) => words(readFileSync(file, "utf8")))
        .map((word) => word.replace(/^t:|[{}]/g, "")),
    );
    assert.deepEqual(
      [...en.keys()].filter((key) => !used.has(key)),
      [],
      `${folder}: texts nothing uses`,
    );
  }
});

test("every company template is a plan ready to apply once it names its company", async () => {
  assert.ok(catalog.companies("en").length >= 2);
  for (const language of LANGUAGES)
    for (const { plan, guide, examples } of catalog.companies(language)) {
      const named = { ...plan, company: "Northwind, which sells what this template is for" };
      const everyone = { ...named, bots: named.bots.map((b) => ({ ...b, start: "now" as const })) };
      for (const team of [named, startingPlan(named), everyone])
        assert.deepEqual(planIssues(team), [], `${plan.id} in ${language}`);
      assert.ok(guide && examples.length >= 2, `${plan.id} helps the Bot adapt it`);
      if (plan.records) assert.deepEqual(await recordsProblems(command, plan.records), []);
      assert.ok(
        planChanges(plan, plan).every((change) => change.kind === "kept"),
        `${plan.id} does not differ from itself`,
      );
      const start = startingPlan(plan);
      assert.ok(start.bots.length <= 3, `${plan.id} starts small`);
      assert.ok(planCost(start).waking <= 14, `${plan.id} wakes Bots rarely on its own`);
    }
});

test("every role is a Bot ready to make on its own", async () => {
  for (const language of LANGUAGES)
    for (const role of catalog.roles(language)) {
      const { manifest } = role;
      const plan = planOfRole(catalog, role, { id: "one", name: "One" }, language);
      // The main Bot is made at installation, so its role brings no first task.
      const issues = planIssues({ ...plan, company: "Northwind" }).filter(
        (issue) => issue.level === "error" || issue.message.startsWith("decides for every company"),
      );
      assert.deepEqual(issues, [], `${manifest.id} in ${language}`);
      assert.ok(role.guide.length > 100, `${manifest.id} says when it is needed`);
      if (role.records) assert.deepEqual(await recordsProblems(command, role.records), []);
    }
});

test("a person reads the catalog and what a plan keeps in their own language", () => {
  const titles = catalog.roles("tr").map((role) => role.manifest.title);
  assert.deepEqual(
    titles,
    titles.toSorted((a, b) => a.localeCompare(b, "tr")),
  );
  const plan = catalog.company("agency", "tr")?.plan;
  assert.equal(plan?.records?.datasets.invoices?.title, "Faturalar", "from the role");
  assert.equal(plan?.records?.datasets.rankings?.title, "Arama sıralamaları", "from the company");
});

test("every ready-made Bot brings three starters of its own, one at most that needs a connection", () => {
  for (const language of LANGUAGES) {
    const roles = catalog.roles(language).map(({ manifest }) => manifest);
    for (const { id, starters } of roles) {
      assert.equal(starters.length, 3, `${id} in ${language}`);
      assert.ok(starters.filter(({ needs }) => needs).length <= 1, `${id} works with nothing else`);
      assert.equal(new Set(starters.map(({ label }) => label)).size, 3, `${id} in ${language}`);
    }
    // The main Bot does a little of every job, so one label may stand on two Bots.
    const messages = roles.flatMap(({ starters }) => starters.map(({ message }) => message));
    assert.equal(new Set(messages).size, messages.length, `they differ in ${language}`);
  }
});

test("the roles look and sound different from each other", () => {
  const roles = catalog.roles("en").map((role) => role.manifest);
  for (const pick of [
    (role: (typeof roles)[number]) => JSON.stringify(role.look),
    (role: (typeof roles)[number]) => String(role.hue),
    (role: (typeof roles)[number]) => role.title,
  ])
    assert.equal(new Set(roles.map(pick)).size, roles.length);
});

test("a template holds only files the server reads", () => {
  for (const folder of folders)
    for (const { path } of filesUnder(folder))
      assert.match(
        path,
        /^(?:template\.json|view\.json|page\.html|guide\.md|instructions\.md|records\.json|locales\/[a-z]{2}(?:-(?:[A-Z]{2}|[A-Z][a-z]{3}))?\.json|examples\/[\w-]+\.md|bots\/[\w-]+\.md|skills\/[\w-]+\/.+|files\/.+)$/,
        folder,
      );
});

test("the check names what does not fit, where it is", () => {
  const template = catalog.company("agency", "en");
  assert.ok(template);
  const { plan } = template;
  const [first, ...others] = plan.bots;
  assert.ok(first);
  const broken = {
    ...plan,
    company: "Northwind",
    bots: [{ ...first, reportsTo: "nobody", keeps: [...plan.main.keeps] }, ...others],
    goals: plan.goals.map((goal) => ({ ...goal, reportedBy: "gone" })),
    routines: plan.routines.map((routine) => ({
      ...routine,
      instruction: "Run `node company/bin/records.mjs report no-such` and ask @stranger.",
    })),
  };
  const said = planIssues(broken).map((issue) => `${issue.part}: ${issue.message}`);
  for (const expected of [
    /^bots\.ops: reports to nobody/,
    /^bots: main and ops both keep/,
    /^goals\.on-time: is reported by the routine gone/,
    /^routines\.morning-brief: runs the report no-such/,
    /^routines\.morning-brief: names @stranger/,
  ])
    assert.ok(
      said.some((line) => expected.test(line)),
      `${expected} in\n${said.join("\n")}`,
    );
});

test("a text that decides for every company what a person must agree to is left to the policy", () => {
  const template = catalog.company("online-store", "en");
  assert.ok(template);
  const { plan } = template;
  const fixed = (instructions: string) =>
    planIssues({
      ...plan,
      company: "Northwind",
      bots: plan.bots.map((bot, at) => (at === 0 ? { ...bot, instructions } : bot)),
    }).filter((issue) => issue.message.startsWith("decides for every company"));
  assert.equal(
    fixed("- Check the order.\n- A refund is a person's decision.")[0]?.level,
    "warning",
  );
  assert.deepEqual(
    fixed("- A refund: when the operating policy leaves it to a person, escalate it."),
    [],
  );
});

test("an example the Bot left as it was stops the plan until it says why it is right", () => {
  const template = catalog.company("online-store", "en");
  assert.ok(template);
  const { plan } = template;
  const about = (adapted: typeof plan) =>
    changeIssues(planChanges(plan, adapted)).filter(
      (issue) => issue.part === "skills.returns-and-refunds",
    );
  // Calling the part settled does not settle it: the template's mark counts.
  const unmarked = plan.skills.map((skill) => ({ ...skill, mark: "keep" as const }));
  assert.equal(about({ ...plan, skills: unmarked })[0]?.level, "error");

  const reasons = { "skills.returns-and-refunds": "You said 30 days and 100 USD are your rules." };
  assert.deepEqual(about({ ...plan, reasons }), []);
  const changed = plan.skills.map((skill) =>
    skill.name === "returns-and-refunds"
      ? { ...skill, files: [{ path: "SKILL.md", content: "14 days" }] }
      : skill,
  );
  assert.equal(about({ ...plan, skills: changed })[0]?.level, "warning");
  assert.deepEqual(about({ ...plan, skills: changed, reasons }), []);
});

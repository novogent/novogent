import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { OWN_PLAN } from "../schemas/template-format";
import { templateCatalog } from "./catalog";
import { isReady, PLAN_FOLDER, readDraft, setBotStart, startDraft } from "./draft";
import { startingPlan } from "./plan";

const workspace = await mkdtemp(join(tmpdir(), "novogent-plan-test-"));
after(() => rm(workspace, { recursive: true, force: true }));
const catalog = templateCatalog();
const manifest = join(workspace, PLAN_FOLDER, "template.json");

/** Changes the plan's manifest as the main Bot does, in its file. */
async function edit(change: (plan: Record<string, unknown>) => void): Promise<void> {
  const plan = JSON.parse(await readFile(manifest, "utf8")) as Record<string, unknown>;
  change(plan);
  await writeFile(manifest, JSON.stringify(plan, null, 2));
}

test("a template becomes a plan the main Bot adapts, and its untouched examples hold it back", async () => {
  await startDraft(workspace, catalog, { template: "online-store", language: "tr" });
  assert.ok(existsSync(join(workspace, PLAN_FOLDER, "skills/returns-and-refunds/SKILL.md")));
  assert.ok(existsSync(join(workspace, PLAN_FOLDER, "roles/sales.md")), "the role guides are near");

  const fresh = await readDraft(workspace, catalog);
  assert.ok(fresh?.plan);
  assert.equal(isReady(fresh), false);
  const errors = fresh.issues.filter((issue) => issue.level === "error");
  assert.ok(errors.some((issue) => issue.part === "company"));
  const examples = fresh.changes.filter((change) => change.kind === "kept");
  assert.ok(
    examples.some((change) => change.part === "skills.returns-and-refunds"),
    "a refund period nobody chose is never promised to a customer",
  );
  assert.ok(
    fresh.changes.every((change) => change.kind === "kept"),
    "nothing else differs yet",
  );

  await edit((plan) => {
    plan.company = "Kil Atölyesi, el yapımı seramik satıyor";
    plan.reasons = Object.fromEntries(
      examples.map(({ part }) => [part, "The owner read these numbers and kept them."]),
    );
  });
  const adapted = await readDraft(workspace, catalog);
  assert.deepEqual(
    adapted?.issues.filter((issue) => issue.level === "error"),
    [],
  );
  assert.ok(adapted && isReady(adapted));
});

test("a personal plan can start with one assistant, no goals and no routine", async () => {
  await startDraft(workspace, catalog, { template: "personal", language: "en" });
  await edit((plan) => {
    plan.company = "Help me organize my reading notes.";
  });
  const draft = await readDraft(workspace, catalog);
  assert.ok(draft?.plan && isReady(draft));
  const start = startingPlan(draft.plan);
  assert.deepEqual([start.bots, start.routines, start.goals], [[], [], []]);
});

test("a Bot of the plan moves between now and later, and its routines follow it", async () => {
  await startDraft(workspace, catalog, { template: "agency", language: "en" });
  const before = (await readDraft(workspace, catalog))?.plan;
  const held = before?.routines.find((routine) => routine.until);
  assert.ok(before && held, "someone does a later Bot's work until it joins");
  const doneBy = (plan: typeof before) =>
    startingPlan(plan).routines.find((routine) => routine.id === held.id)?.bot;
  assert.equal(doneBy(before), held.until);

  assert.equal(await setBotStart(workspace, held.bot, "now"), true);
  assert.equal(await setBotStart(workspace, "nobody", "now"), false);
  const after = (await readDraft(workspace, catalog))?.plan;
  assert.ok(after);
  assert.equal(doneBy(after), held.bot);
});

test("starting again keeps the earlier plan, and an unreadable one says why", async () => {
  const now = new Date("2026-01-02T09:00:00Z");
  await startDraft(workspace, catalog, { template: null, language: "en" }, now);
  await startDraft(workspace, catalog, { template: "agency", language: "en" }, now);
  const kept = await readdir(join(workspace, "company/plans"));
  assert.ok(kept.includes("2026-01-02") && kept.includes("2026-01-02-2"));
  const own = await readFile(join(workspace, "company/plans/2026-01-02-2/template.json"), "utf8");
  assert.ok(own.includes(OWN_PLAN), "a plan from no template is one too");

  await edit((plan) => {
    plan.version = "0.9.0";
  });
  const stale = await readDraft(workspace, catalog);
  assert.ok(stale?.issues.some((issue) => /plans\.start/.test(issue.message)));
  const applied = await readDraft(workspace, catalog, { applied: true });
  assert.ok(
    !applied?.issues.some((issue) => /plans\.start/.test(issue.message)),
    "a company set up from an older version still takes a new Bot",
  );

  await writeFile(manifest, "{ not json");
  const broken = await readDraft(workspace, catalog);
  assert.equal(broken?.plan, null);
  assert.equal(broken?.issues[0]?.part, "template.json");
});

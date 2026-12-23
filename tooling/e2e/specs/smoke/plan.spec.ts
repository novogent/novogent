import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";

import { expectWritten } from "../../src/chat.ts";
import { botByProfile, listedBots, rpc } from "../../src/account.ts";
import { workingFolder } from "../../src/files.ts";
import { devHermesHome } from "../../src/paths.ts";
import { expect, test } from "../../src/test.ts";

// A company set up from a plan (ADR-027) on the development Hermes: the ready-made companies are
// read on /company/templates, and one hands its request to the main Bot's composer. Then the run
// writes a small plan of its own the way the main Bot does, in the working folder: while the line
// about the company is missing its button is off, and the finished plan comes in with one press.
// The run deletes the Bot and the plan's files before it ends.

test.describe.configure({ mode: "serial", timeout: 600_000 });

const ACT = { timeout: 30_000 };
const companyFolder = () => join(workingFolder(), "company");
const planFolder = () => join(companyFolder(), "plan");
const tag = randomBytes(3).toString("hex");
const profileName = `plan-${tag}`;
const purpose = `Answers the ${tag} questions of the smoke run`;

const inCompany = () => (existsSync(companyFolder()) ? readdirSync(companyFolder()) : []);

async function openPlan(page: Page): Promise<void> {
  await page.goto("/company/plan");
  await expect(page.locator("[data-plan-stage]")).toBeVisible({ timeout: 60_000 });
}

/** Writes over the draft's manifest, as the main Bot edits it. */
function writePlan(fields: Record<string, unknown>): void {
  const file = join(planFolder(), "template.json");
  const manifest: unknown = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, `${JSON.stringify(Object.assign({}, manifest, fields), null, 2)}\n`);
}

test("the ready-made companies show their team and hand the request to the main Bot", async ({
  page,
  capture,
}) => {
  await page.goto("/company");
  await page.locator("a#company-plan").click({ timeout: 60_000 });
  await expect(page).toHaveURL(/\/company\/(templates|plan)$/);
  const open = async (each: Page) => {
    await each.goto("/company/templates?template=online-store");
    await expect(each.locator('[data-template-detail="online-store"]')).toBeVisible({
      timeout: 60_000,
    });
  };
  await open(page);
  await expect(page.locator('[data-plan-team="now"] [data-plan-bot]')).not.toHaveCount(0);
  await expect(page.locator('[data-plan-team="later"] [data-plan-bot]')).not.toHaveCount(0);
  await capture("company-templates", open);

  await page.locator('[data-action="use-template"]').click(ACT);
  await expectWritten(page.locator("#composer"), /online-store/, { timeout: 60_000 });
});

test("a plan comes in with one press once nothing in it is open", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const before = new Set(inCompany());
  let applying = false;
  let botId: string | undefined;
  try {
    await rpc(stack, "plans/start", { template: null, language: "en" }, cookies);
    const bot = {
      id: profileName,
      role: null,
      start: "now",
      why: "The smoke run needs one Bot.",
      name: `Plan ${tag}`,
      purpose,
      hue: 200,
      look: { shape: "cloud" },
      keeps: [`The ${tag} questions`],
    };
    writePlan({ bots: [bot] });
    mkdirSync(join(planFolder(), "bots"), { recursive: true });
    writeFileSync(
      join(planFolder(), "bots", `${profileName}.md`),
      `Answer each ${tag} question in one line.\n`,
    );

    await openPlan(page);
    const apply = page.locator('[data-action="apply-plan"]');
    await expect(page.locator("[data-plan-stage]")).toHaveAttribute("data-plan-stage", "draft");
    await expect(
      apply,
      "a plan that does not say what the company is cannot come in",
    ).toBeDisabled();

    writePlan({ company: `Smoke ${tag}, a shop that exists for one run` });
    await openPlan(page);
    await expect(page.locator("[data-plan-stage]")).toHaveAttribute("data-plan-stage", "ready", {
      timeout: 60_000,
    });
    await expect(page.locator(`[data-plan-bot="${profileName}"]`)).toContainText(purpose);
    await capture("company-plan", openPlan);

    applying = true;
    await apply.click(ACT);
    await expect(
      page.locator('[data-plan-stage="applying"]'),
      "the page shows the steps while the server works",
    ).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('[data-plan-stage="applied"]')).toBeVisible({ timeout: 300_000 });
    await expect(apply, "nothing is left to bring in").toHaveCount(0);

    botId = botByProfile(await listedBots(stack, cookies), profileName).id;
    expect(await rpc(stack, "plans/read", undefined, cookies)).toMatchObject({
      plan: { bots: [{ id: profileName, botId }] },
    });
    const soul = readFileSync(join(devHermesHome, "profiles", profileName, "SOUL.md"), "utf8");
    expect(soul, "it knows the company").toContain(`Smoke ${tag}`);
    expect(soul, "and its own job").toContain(`Answer each ${tag} question`);
    await page.goto("/");
    await expect(
      page.locator(`a[data-roster-link="${botId}"]`).filter({ visible: true }).first(),
      "it is on the team",
    ).toBeVisible({ timeout: 60_000 });
  } finally {
    if (applying && !botId) {
      const roster = await listedBots(stack, cookies);
      if (roster.some((bot) => bot.profileName === profileName))
        botId = botByProfile(roster, profileName).id;
    }
    if (botId) await rpc(stack, "botAdmin/delete", { botId }, cookies);
    for (const name of inCompany())
      if (!before.has(name)) rmSync(join(companyFolder(), name), { recursive: true, force: true });
  }
});

import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page, Route } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { settleChat } from "../../src/chat.ts";
import { busy } from "../../src/controls.ts";
import { workingFolder } from "../../src/files.ts";
import { devHermesHome } from "../../src/paths.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// What a Bot remembers (/bots/$botId/memory) and what it can do (/bots/$botId/abilities), on the
// development Hermes. bora's memory files and one learned skill are written here before the run
// and taken away after it, so every state starts from the same notes; every switch the spec flips
// is flipped back. The main Bot's bundled skills give the long list.

const profile = join(devHermesHome, "profiles", "bora");
const memories = join(profile, "memories");
const skills = join(profile, "skills");
const learnedSkill = join(skills, "writing", "release-notes");
const usageFile = join(skills, ".usage.json");
// Hermes's skill ledger keeps each change's files here; a run that made it takes it away.
const ledgerBlobs = join(profile, ".curator_backups");
// A tool service's key goes to bora's own `.env`; the run puts the file back as it found it.
const envFile = join(profile, ".env");

const WORK = [
  "Release notes go out every Friday after the review.",
  "The storefront repository lives in ~/code/storefront; deploys run from main.",
];
const PEOPLE = [
  "Prefers short answers with the decision first.",
  "Writes in Turkish; code comments stay English.",
];
const SKILL = `---
name: release-notes
description: Writes the weekly release notes from merged work.
version: 1.2.0
author: bora
license: MIT
---

# Release notes

1. Read what was merged since last Friday.
2. Group it by what a customer notices.
3. Write one short line per change.
`;

const MEMORY_LIST = /\/rpc\/memory\/list/;
const SKILLS = /\/rpc\/abilities\/skills/;
const TOOLS = /\/rpc\/abilities\/tools/;

let saved: {
  files: string[];
  skills: string[];
  usage: string | null;
  config: string;
  env: string | null;
  blobs: boolean;
} | null = null;

function seedMemory(): void {
  mkdirSync(memories, { recursive: true });
  writeFileSync(join(memories, "MEMORY.md"), WORK.join("\n§\n"));
  writeFileSync(join(memories, "USER.md"), PEOPLE.join("\n§\n"));
}

test.beforeAll(() => {
  saved = {
    files: existsSync(memories) ? readdirSync(memories) : [],
    skills: existsSync(skills) ? readdirSync(skills) : [],
    usage: existsSync(usageFile) ? readFileSync(usageFile, "utf8") : null,
    config: readFileSync(join(profile, "config.yaml"), "utf8"),
    env: existsSync(envFile) ? readFileSync(envFile, "utf8") : null,
    blobs: existsSync(ledgerBlobs),
  };
  if (saved.files.length > 0)
    throw new Error(`bora already remembers something: ${saved.files.join(", ")}`);
  seedMemory();
  mkdirSync(learnedSkill, { recursive: true });
  writeFileSync(join(learnedSkill, "SKILL.md"), SKILL);
  writeFileSync(
    usageFile,
    JSON.stringify({ "release-notes": { created_by: "agent", use_count: 3, state: "active" } }),
  );
});

test.afterAll(() => {
  if (!saved) return;
  for (const name of existsSync(memories) ? readdirSync(memories) : []) {
    if (!saved.files.includes(name)) rmSync(join(memories, name), { force: true });
  }
  // Hermes keeps its own notes beside a skill it saw (`.curator_state`); they go with the skill.
  for (const name of existsSync(skills) ? readdirSync(skills) : []) {
    if (!saved.skills.includes(name)) rmSync(join(skills, name), { recursive: true, force: true });
  }
  if (saved.usage !== null) writeFileSync(usageFile, saved.usage);
  writeFileSync(join(profile, "config.yaml"), saved.config);
  if (saved.env === null) rmSync(envFile, { force: true });
  else writeFileSync(envFile, saved.env, { mode: 0o600 });
  if (!saved.blobs) rmSync(ledgerBlobs, { recursive: true, force: true });
});

const entries = (page: Page) => page.locator("[data-memory-entry]");
const editor = (page: Page) => page.locator('textarea[id^="memory-"]');

async function openMemory(page: Page, bot = fixtures.bora): Promise<void> {
  await page.goto(`/bots/${bot}/memory`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 });
}

async function openFilledMemory(page: Page): Promise<void> {
  await openMemory(page);
  await expect(entries(page)).toHaveCount(4, { timeout: 60_000 });
}

/** An oRPC refusal as the server sends it, for states the stack cannot produce by itself. */
const refuse = (code: string, status: number) => (route: Route) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify({ json: { defined: false, code, status, message: code } }),
  });

test("bora's memory lists both kinds; an entry is changed in place and forgotten with undo", async ({
  page,
  capture,
}) => {
  await openFilledMemory(page);
  await expect(
    page.locator("section[aria-labelledby='memory-work'] [data-memory-entry]"),
  ).toHaveCount(2);
  await expect(
    page.locator("section[aria-labelledby='memory-people'] [data-memory-entry]"),
  ).toHaveCount(2);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await capture("memory", openFilledMemory);

  // Change one entry from the keyboard: Enter opens it, Enter saves, Escape would cancel.
  await entries(page).first().focus();
  await page.keyboard.press("Enter");
  await expect(editor(page)).toBeFocused();
  await editor(page).fill("Release notes go out every Friday at four.");
  await page.keyboard.press("Enter");
  await expect(editor(page)).toHaveCount(0);
  await expect(entries(page).filter({ hasText: "every Friday at four." })).toBeVisible();
  await expect
    .poll(() => readFileSync(join(memories, "MEMORY.md"), "utf8"), { timeout: 15_000 })
    .toContain("Release notes go out every Friday at four.");
  await page.reload();
  await expect(entries(page).filter({ hasText: "every Friday at four." })).toBeVisible({
    timeout: 60_000,
  });

  // Escape leaves the editor and keeps the text.
  await entries(page).nth(1).click();
  await editor(page).fill("Something else");
  await editor(page).press("Escape");
  await expect(editor(page)).toHaveCount(0);
  await expect(entries(page).nth(1)).toBeFocused();
  await expect(entries(page).nth(1)).toContainText("storefront");

  await capture("memory-editing", async (each) => {
    await openFilledMemory(each);
    await entries(each).first().click();
    await expect(editor(each)).toBeFocused();
  });
  await capture("memory-over", async (each) => {
    await openFilledMemory(each);
    await entries(each).nth(2).click();
    await editor(each).fill("Long ".repeat(400));
    await expect(each.locator("li form [role='alert']")).toBeVisible();
    await expect(each.locator("li form button[type='submit']")).toBeDisabled();
  });

  // Forget, then undo while the toast is up: nothing reaches Hermes.
  const people = page.locator("section[aria-labelledby='memory-people'] li");
  await people.first().locator("[data-forget]").click();
  await expect(entries(page)).toHaveCount(3);
  await page.locator("[data-sonner-toast] button[data-action]").click();
  await expect(entries(page)).toHaveCount(4);
  expect(readFileSync(join(memories, "USER.md"), "utf8")).toContain(PEOPLE[0]);

  // Forget again and let the toast close: then it is gone in Hermes too.
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
  await people.first().locator("[data-forget]").click();
  await expect(page.locator("[data-sonner-toast]")).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 20_000 });
  await expect
    .poll(() => readFileSync(join(memories, "USER.md"), "utf8"), { timeout: 15_000 })
    .not.toContain(PEOPLE[0]);
  await page.reload();
  await expect(entries(page)).toHaveCount(3, { timeout: 60_000 });
});

test("telling bora something to remember sends it to the Bot Chat", async ({ page, capture }) => {
  await openMemory(page);
  await page.locator("#remember").fill("Our office closes at six.");
  const sent = page.waitForResponse(/\/rpc\/bots\/send/);
  await page.locator("#remember").press("Enter");
  expect((await sent).ok()).toBe(true);
  await expect(page.locator("#remember-status")).not.toBeEmpty();
  await expect(page.locator("#remember")).toHaveValue("");

  await capture(
    "memory-remember-sent",
    async (each) => {
      // Answered here, so each capture does not add a message to bora's chat.
      await each.route(/\/rpc\/bots\/send/, (route) =>
        route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({ json: { mode: "sent" } }),
        }),
      );
      await openMemory(each);
      await each.locator("#remember").fill("Our office closes at six.");
      await each.locator("#remember").press("Enter");
      await expect(each.locator("#remember-status")).not.toBeEmpty();
    },
    { ignore: /\/rpc\/bots\/send/ },
  );
});

test("forgetting everything asks once, then bora's memory is empty", async ({
  page,
  capture,
}, info) => {
  await openMemory(page);
  await expect(entries(page).first()).toBeVisible({ timeout: 60_000 });
  await capture("memory-forget-all", async (each) => {
    await openMemory(each);
    await each.locator("[data-forget-all]").click();
    await expect(each.locator("[data-forget-all-confirm]")).toBeVisible();
  });

  await page.locator("[data-forget-all]").click();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-forget-all]"), "Escape closes the question").toBeFocused();
  await page.locator("[data-forget-all]").click();
  await page.locator("[data-forget-all-confirm]").click();
  await expect(entries(page)).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator("#remember")).toBeFocused();
  expect(existsSync(join(memories, "MEMORY.md"))).toBe(false);
  expect(existsSync(join(memories, "USER.md"))).toBe(false);

  await capture("memory-empty", async (each) => {
    await openMemory(each);
    await expect(each.locator("#remember")).toBeVisible({ timeout: 60_000 });
    await expect(entries(each)).toHaveCount(0);
  });
  seedMemory();
  unreached(
    info,
    "memory-changed-meanwhile",
    "needs the Bot to rewrite an entry between the read and the save; the fake model never calls the memory tool (the refusal is covered in packages/api knowledge.test.ts)",
  );
  unreached(
    info,
    "memory-nearly-full",
    "the room line only shows from 90% of Hermes's budget; the seeded notes use a few percent, and filling the budget is covered by roomLevel in packages/core",
  );
});

test("the memory page shows loading, an unreachable Hermes and a lost server", async ({
  capture,
}) => {
  await capture(
    "memory-loading",
    async (page) => {
      await page.route(MEMORY_LIST, () => undefined);
      await page.goto(`/bots/${fixtures.bora}/memory`);
      await expect(busy(page)).toBeVisible();
    },
    { ignore: MEMORY_LIST },
  );
  await capture("memory-unreachable", async (page) => {
    await page.route(MEMORY_LIST, refuse("SERVICE_UNAVAILABLE", 503));
    await page.goto(`/bots/${fixtures.bora}/memory`);
    await expect(page.locator('main [role="alert"]')).toBeVisible({ timeout: 60_000 });
  });
  await capture("memory-offline", async (page) => {
    await page.route(MEMORY_LIST, (route) => route.abort("connectionrefused"));
    await page.goto(`/bots/${fixtures.bora}/memory`);
    await expect(page.locator('main [role="alert"]')).toBeVisible({ timeout: 60_000 });
  });
});

async function openAbilities(page: Page, bot: string): Promise<void> {
  await page.goto(`/bots/${bot}/abilities`);
  await expect(
    page.locator("section[aria-labelledby='skills-title'] [role='switch']").first(),
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(
    page.locator("section[aria-labelledby='tools-title'] [role='switch']").first(),
  ).toBeVisible({
    timeout: 60_000,
  });
}

test("the main Bot's long know-how list is searched, and one skill opens as plain text", async ({
  page,
  capture,
}) => {
  await openAbilities(page, fixtures.main);
  await capture("abilities", (each) => openAbilities(each, fixtures.main));

  await page.locator("#skill-search").fill("zzzz-nothing");
  await expect(
    page.locator("section[aria-labelledby='skills-title'] [role='status']"),
  ).toBeVisible();
  await capture("abilities-no-match", async (each) => {
    await openAbilities(each, fixtures.main);
    await each.locator("#skill-search").fill("zzzz-nothing");
    await expect(
      each.locator("section[aria-labelledby='skills-title'] [role='status']"),
    ).toBeVisible();
  });

  await page.locator("#skill-search").fill("");
  const first = page.locator("a[href*='?skill=']").first();
  const href = await first.getAttribute("href");
  await first.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\?skill=/);
  await expect(page.locator("#skill-content")).toBeVisible({ timeout: 60_000 });
  await expect(
    page.locator("section[aria-labelledby='skill-content'] [tabindex='0']"),
  ).not.toBeEmpty({
    timeout: 60_000,
  });
  await capture("skill-detail", async (each) => {
    await each.goto(href ?? `/bots/${fixtures.main}/abilities`);
    await expect(
      each.locator("section[aria-labelledby='skill-content'] [tabindex='0']"),
    ).not.toBeEmpty({
      timeout: 60_000,
    });
  });
  await page.goBack();
  await expect(page.locator("#skill-search")).toBeVisible({ timeout: 60_000 });
});

test("bora's learned skill and a tool family switch off and on, and Hermes keeps each change", async ({
  page,
  capture,
}, info) => {
  await openAbilities(page, fixtures.bora);
  const skillSwitch = page
    .locator("section[aria-labelledby='skills-title'] [role='switch']")
    .first();
  await expect(page.locator("a[href*='?skill=release-notes']")).toBeVisible();
  await capture("abilities-learned", (each) => openAbilities(each, fixtures.bora));

  await expect(skillSwitch).toHaveAttribute("aria-checked", "true");
  await skillSwitch.focus();
  await page.keyboard.press("Space");
  await expect(skillSwitch).toHaveAttribute("aria-checked", "false");
  await expect(skillSwitch).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });
  await page.reload();
  await expect(skillSwitch).toHaveAttribute("aria-checked", "false", { timeout: 60_000 });
  await skillSwitch.click();
  await expect(skillSwitch).toHaveAttribute("aria-checked", "true");
  await expect(skillSwitch).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });

  // Plans (Hermes's `todo` toolset) is on by default and installs nothing when switched.
  const todoSwitch = page.locator("li[data-tool='todo'] [role='switch']");
  await expect(todoSwitch).toHaveAttribute("aria-checked", "true");
  await todoSwitch.click();
  await expect(todoSwitch).toHaveAttribute("aria-checked", "false");
  await expect(todoSwitch).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });
  await page.reload();
  await expect(todoSwitch).toHaveAttribute("aria-checked", "false", { timeout: 60_000 });
  await todoSwitch.click();
  await expect(todoSwitch).toHaveAttribute("aria-checked", "true");
  await expect(todoSwitch).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });

  unreached(
    info,
    "abilities-owner-only",
    "the run's owner is the superadmin, and showing the member's locked Computer switch needs it off; turning it back on would install a program, so the rule is covered in packages/api knowledge.test.ts",
  );
  unreached(
    info,
    "abilities-setting-up",
    "only turning on Computer starts Hermes's background install, which downloads a program; covered by the API test",
  );
  unreached(
    info,
    "abilities-empty",
    "every development Bot has toolsets, and an empty know-how list shows only on a Bot with no skills at all, which needs a new profile",
  );
});

test("know-how written for bora is always in use, then one text for ada too, changed, removed and brought back", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  test.setTimeout(300_000);
  const cookies = (await owner.session()).cookies;
  const tag = randomBytes(3).toString("hex");
  const name = `price-quotes-${tag}`;
  const company = join(workingFolder(), "skills", name, "SKILL.md");
  const own = join(skills, name, "SKILL.md");
  const form = page.locator("dialog[open]");
  const save = form.locator('button[name="save-skill"]');
  const toast = (text: string) => page.locator("[data-sonner-toast]").filter({ hasText: text });
  const openSkill = async (each: Page, bot = fixtures.bora) => {
    await each.goto(`/bots/${bot}/abilities?skill=${name}`);
    await expect(each.locator("#skill-content")).toBeVisible({ timeout: 60_000 });
  };
  const ada = page.locator(`[data-reader="${fixtures.ada}"] [role="switch"]`);
  const use = (value: string) => page.locator(`main input[type="radio"][value="${value}"]`);

  try {
    await openAbilities(page, fixtures.bora);
    await page.locator("#skill-write").click();
    await expect(save, "nothing to add yet").toBeDisabled();
    await form.locator('[name="skill-name"]').fill(`Price quotes ${tag}`);
    await form.locator('[name="skill-when"]').fill("x".repeat(201));
    await form.locator('[name="skill-how"]').fill("Start from the price list.");
    await expect(form.getByRole("alert"), "longer than a Bot reads").toBeVisible();
    await expect(save).toBeDisabled();
    await form.locator('[name="skill-when"]').fill("Use it for every price quote.");
    await save.click();
    await expect(form).toHaveCount(0, { timeout: 60_000 });
    expect(readFileSync(own, "utf8")).toContain("Use it for every price quote.");

    // A script beside the text can be read before it is shared: another Bot would run it too.
    const scripts = join(skills, name, "scripts");
    mkdirSync(scripts);
    writeFileSync(join(scripts, "total.sh"), `echo "total\u200b ${tag}"\n`);
    await openSkill(page);
    await page.locator("main button", { hasText: "scripts/total.sh" }).click();
    await expect(
      form.locator("#skill-file-text"),
      "a character nobody would see is written out",
    ).toHaveText(`echo "total\\u200b ${tag}"`);
    await page.keyboard.press("Escape");
    await expect(form).toHaveCount(0);
    rmSync(scripts, { recursive: true });

    await openSkill(page);
    await capture("skill-own", (each) => openSkill(each));
    await expect(use("needed")).toBeChecked();
    await use("needed").focus();
    await page.keyboard.press("ArrowRight");
    await expect(use("always")).toBeChecked();
    await expect
      .poll(() => readFileSync(join(profile, "config.yaml"), "utf8"), { timeout: 30_000 })
      .toContain(`- ${name}`);

    await expect(ada).toHaveAttribute("aria-checked", "false", { timeout: 60_000 });
    await ada.click();
    await expect(ada).toHaveAttribute("aria-checked", "true");
    await expect.poll(() => existsSync(company), { timeout: 60_000 }).toBe(true);
    expect(existsSync(own), "the one text moved; nothing was copied").toBe(false);
    await expect(page.locator("[data-reader-new] [role='switch']")).toHaveAttribute(
      "aria-checked",
      "false",
      { timeout: 60_000 },
    );
    await expect(use("always"), "bora still always uses it").toBeChecked();

    await openSkill(page, fixtures.ada);
    await page.locator("[data-edit-skill]").click();
    await form.locator('[name="skill-how"]').fill("Ask for the quantity first.");
    await save.click();
    await expect(form).toHaveCount(0, { timeout: 60_000 });
    await openSkill(page);
    await expect(
      page.locator("section[aria-labelledby='skill-content'] [tabindex='0']"),
      "a change made through ada is what bora reads",
    ).toHaveText("Ask for the quantity first.");
    await capture("skill-company", (each) => openSkill(each));

    await page.locator("#skill-remove").click();
    await expect(page).toHaveURL(/\/abilities$/, { timeout: 60_000 });
    expect(existsSync(company)).toBe(false);
    await toast(tag).last().locator("button[data-action]").click();
    await expect.poll(() => existsSync(company), { timeout: 60_000 }).toBe(true);
    await openSkill(page);
    await expect(use("always"), "back as it was used").toBeChecked();
  } finally {
    await rpc(stack, "abilities/removeSkill", { botId: fixtures.bora, name }, cookies).catch(
      () => undefined,
    );
  }
});

test("bora's video tools get their service from the tools page: FAL with its key, saved and turned on", async ({
  page,
  capture,
}, info) => {
  // Video (Hermes's `video_gen`) is off for bora with no service set up; FAL takes a key Hermes
  // marks a password. The key is a stand-in that is only written, never sent to FAL.
  const row = page.locator("li[data-tool='video_gen']");
  const openSetup = async (each: Page) => {
    await openAbilities(each, fixtures.bora);
    await each.locator("li[data-tool='video_gen'] [data-action='set-up-tool']").click();
    await expect(each.getByRole("dialog").locator("input[type='radio'][value='FAL']")).toBeAttached(
      { timeout: 60_000 },
    );
  };
  await openAbilities(page, fixtures.bora);
  await expect(row.locator("[role='switch']")).toHaveAttribute("aria-checked", "false");
  // A model account signed in to this development home can make pictures already.
  const pictures = page.locator("li[data-tool='image_gen']");
  await expect(pictures.locator("button[data-action='set-up-tool']")).toHaveCount(0);
  if ((await pictures.locator("[id$='-note']").count()) > 0)
    await expect(
      pictures.locator("a[data-action='set-up-tool']"),
      "pictures are set up for every Bot on the Models page",
    ).toHaveAttribute("href", "/settings/models");
  else unreached(info, "pictures-set-up", "an account of this development home makes pictures");
  await openSetup(page);
  await capture("tool-setup", openSetup);

  const sheet = page.getByRole("dialog");
  await sheet.locator("label:has(input[type='radio'][value='FAL'])").click();
  const save = sheet.locator("button[type='submit']");
  await expect(save, "FAL needs its key before it can be saved").toBeDisabled();
  const key = sheet.locator("#tool-setup-FAL_KEY");
  await expect(key).toHaveAttribute("type", "password");
  await key.fill("fal-smoke-stand-in");
  await expect(sheet.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  await capture("tool-setup-filled", async (each) => {
    await openSetup(each);
    const dialog = each.getByRole("dialog");
    await dialog.locator("label:has(input[type='radio'][value='FAL'])").click();
    await dialog.locator("#tool-setup-FAL_KEY").fill("fal-smoke-stand-in");
  });
  await save.click();
  await expect(sheet).toBeHidden({ timeout: 60_000 });
  await expect(row.locator("[role='switch']")).toHaveAttribute("aria-checked", "true", {
    timeout: 60_000,
  });
  await expect(row.locator("[data-action='set-up-tool']")).toHaveCount(0);
  await page.reload();
  await expect(row.locator("[role='switch']")).toHaveAttribute("aria-checked", "true", {
    timeout: 60_000,
  });
  await expect(row.locator("[data-action='set-up-tool']"), "Hermes counts it set up").toHaveCount(
    0,
  );

  unreached(
    info,
    "tool-setup-installing",
    "choosing a service that installs (a local browser engine) downloads a program into the development home; the request order is covered in packages/hermes toolsets.test.ts",
  );
  unreached(
    info,
    "tool-setup-refused",
    "the development Hermes takes any key FAL's field gets; Hermes's refusal is covered in packages/hermes toolsets.test.ts",
  );
  unreached(
    info,
    "tool-setup-owner-only",
    "the run's owner is the superadmin; a member's refusal is covered in packages/api knowledge.test.ts",
  );
});

test("bora's plugin switches off and on, and Hermes's plugin catalog is searched and an entry opened", async ({
  page,
  capture,
}, info) => {
  await openAbilities(page, fixtures.bora);
  const plugins = page.locator("section[aria-labelledby='plugins-title']");
  await expect(plugins.locator("li[data-plugin], p").first()).toBeVisible({ timeout: 60_000 });
  const pluginSwitch = plugins.locator("li[data-plugin] [role='switch']").first();
  if ((await pluginSwitch.count()) === 0) {
    unreached(info, "plugin-switch", "this development home has no plugin installed into bora");
  } else {
    const was = await pluginSwitch.getAttribute("aria-checked");
    const flipped = was === "true" ? "false" : "true";
    await pluginSwitch.click();
    await expect(pluginSwitch).toHaveAttribute("aria-checked", flipped);
    await expect(pluginSwitch).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
    await page.reload();
    await expect(pluginSwitch).toHaveAttribute("aria-checked", flipped, { timeout: 60_000 });
    await pluginSwitch.click();
    await expect(pluginSwitch).toHaveAttribute("aria-checked", was ?? "true");
    await expect(pluginSwitch).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
  }

  const openStore = async (each: Page) => {
    await each.getByRole("button", { name: /Find plugins|Eklenti bul/ }).click();
    await each.locator("#plugin-search").fill("calendar");
    await each.locator("#plugin-search").press("Enter");
    await expect(each.locator("button[data-plugin]").first()).toBeVisible({ timeout: 60_000 });
  };
  await openStore(page);
  await capture("plugin-store", async (each) => {
    await openAbilities(each, fixtures.bora);
    await openStore(each);
  });
  await page.locator("button[data-plugin]").first().click();
  const install = page.getByRole("button", { name: /^(Install|Yükle)$/ });
  await expect(install).toBeEnabled();
  await capture("plugin-detail", async (each) => {
    await openAbilities(each, fixtures.bora);
    await openStore(each);
    await each.locator("button[data-plugin]").first().click();
    await expect(each.getByRole("button", { name: /^(Install|Yükle)$/ })).toBeVisible();
  });
  unreached(
    info,
    "plugin-installing",
    "installing clones a third-party plugin from the network into the development home",
  );
});

test("the abilities page shows loading, a partial answer, an unreachable Hermes and a failed switch", async ({
  capture,
}) => {
  await capture(
    "abilities-loading",
    async (page) => {
      await page.route(SKILLS, () => undefined);
      await page.route(TOOLS, () => undefined);
      await page.goto(`/bots/${fixtures.bora}/abilities`);
      await expect(busy(page)).toBeVisible();
    },
    { ignore: /\/rpc\/abilities\// },
  );
  await capture("abilities-partial", async (page) => {
    await page.route(TOOLS, refuse("BAD_GATEWAY", 502));
    await page.goto(`/bots/${fixtures.bora}/abilities`);
    await expect(
      page.locator("section[aria-labelledby='skills-title'] [role='switch']").first(),
    ).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.locator("section[aria-labelledby='tools-title'] [role='alert']")).toBeVisible(
      {
        timeout: 60_000,
      },
    );
  });
  await capture("abilities-unreachable", async (page) => {
    await page.route(SKILLS, refuse("SERVICE_UNAVAILABLE", 503));
    await page.route(TOOLS, refuse("SERVICE_UNAVAILABLE", 503));
    await page.goto(`/bots/${fixtures.bora}/abilities`);
    await expect(page.locator('main [role="alert"]')).toHaveCount(2, { timeout: 60_000 });
  });
  await capture("abilities-switch-failed", async (page) => {
    await page.route(/\/rpc\/abilities\/setSkill/, (route) => route.abort("connectionrefused"));
    await openAbilities(page, fixtures.bora);
    const skillSwitch = page
      .locator("section[aria-labelledby='skills-title'] [role='switch']")
      .first();
    await skillSwitch.click();
    await expect(page.locator("[data-sonner-toast]")).toBeVisible();
    await expect(skillSwitch, "a refused change shows the old state again").toHaveAttribute(
      "aria-checked",
      "true",
    );
  });
});

test("the Bot page's tiles open what bora remembers and what it can do", async ({ page }) => {
  await page.goto(`/bots/${fixtures.bora}/about`);
  const memoryTile = page.locator(`a[href="/bots/${fixtures.bora}/memory"]`);
  await expect(memoryTile).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(`a[href="/bots/${fixtures.bora}/abilities"]`)).toBeVisible();
  await memoryTile.click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}/memory$`));
  await expect(entries(page).first()).toBeVisible({ timeout: 60_000 });
});

test("a skill bora writes down in chat shows under recent changes, and undoing it there takes it away", async ({
  page,
}) => {
  const skill = "smoke-cover-check";
  await settleChat(page, fixtures.bora);
  const text = `Write down how we check covers [[scenario: learn ${skill}]]`;
  await page.locator("#composer").fill(text);
  await page.locator("#composer").press("Enter");
  await expect(page.getByRole("log").locator("article").last()).toContainText(
    `I wrote down ${skill}.`,
    { timeout: 120_000 },
  );

  await openAbilities(page, fixtures.bora);
  // Newest first: the change bora just made leads the list, whatever earlier runs left in it.
  const newest = page.locator("button[data-undo-skill]");
  const undo = newest.first();
  await expect(undo).toHaveAttribute("data-undo-skill", skill, { timeout: 60_000 });
  await expect(page.locator(`a[href*='?skill=${skill}']`)).toBeVisible();
  await undo.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-sonner-toast]").last()).toBeVisible({ timeout: 60_000 });
  // Hermes restores the state before the change, which had no such skill, and records the restore.
  await expect(page.locator(`a[href*='?skill=${skill}']`)).toHaveCount(0, { timeout: 60_000 });
  // Of the missing skill only the restore can be undone, which writes it back.
  const undos = page.locator(`button[data-undo-skill="${skill}"]`);
  await expect(undos).toHaveCount(1);
  await undos.click();
  await expect(page.locator(`a[href*='?skill=${skill}']`)).toBeVisible({ timeout: 60_000 });
  await undo.click();
  await expect(page.locator(`a[href*='?skill=${skill}']`)).toHaveCount(0, { timeout: 60_000 });
});

test("a skill in the working folder's skills folder is the company's know-how on bora's page", async ({
  page,
}) => {
  const folder = join(workingFolder(), "skills", "smoke-house-style");
  mkdirSync(folder, { recursive: true });
  try {
    writeFileSync(
      join(folder, "SKILL.md"),
      "---\nname: smoke-house-style\ndescription: How the company writes for customers.\n---\n\n# House style\n\nShort sentences, the decision first.\n",
    );
    await openAbilities(page, fixtures.bora);
    const row = page.locator("li[data-origin='company'] a[href*='?skill=smoke-house-style']");
    await expect(row).toBeVisible({ timeout: 60_000 });
    await row.click();
    await expect(page.locator("section[aria-labelledby='skill-content']")).toContainText(
      "the decision first",
      {
        timeout: 60_000,
      },
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

// The main Bot carries Novogent's plugin, whose hook records each tool call; bora never joined.
test("a tool the main Bot uses in chat shows on the page of what it did, opened from its page", async ({
  page,
  capture,
}) => {
  const skill = "smoke-actions-note";
  const written = join(devHermesHome, "skills", skill);
  try {
    await settleChat(page, fixtures.main);
    await page.locator("#composer").fill(`Note this down [[scenario: learn ${skill}]]`);
    await page.locator("#composer").press("Enter");
    await expect(page.getByRole("log").locator("article").last()).toContainText(
      `I wrote down ${skill}.`,
      { timeout: 120_000 },
    );

    await page.goto(`/bots/${fixtures.main}/about`);
    const open = page.locator(`a[href="/bots/${fixtures.main}/actions"]`);
    await expect(open).toBeVisible({ timeout: 60_000 });
    await open.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.main}/actions$`));
    const newest = page.locator('main li[id^="action-"]').first();
    // The plugin sends the record just after the tool ran; the newest action is the skill it wrote.
    await expect(async () => {
      await page.reload();
      await expect(newest).toContainText(skill, { timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    await expect(newest).toContainText(/Wrote down how to do it|Nasıl yapılacağını not aldı/);
    await capture("actions", async (each) => {
      await each.goto(`/bots/${fixtures.main}/actions`);
      await expect(each.locator('main li[id^="action-"]').first()).toBeVisible({
        timeout: 60_000,
      });
    });
  } finally {
    rmSync(written, { recursive: true, force: true });
  }
});

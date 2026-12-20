import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { devHermesHome } from "../../src/paths.ts";
import { expect, test } from "../../src/test.ts";

// A Bot's page on /bots/$botId/about with the development Hermes's Bots: the hero with its live
// face and model, the way back to the one Bot Chat, the week, the details, and the model picker
// with its thinking level. The test that changes a Bot's name, colour, title, look and model makes
// its own Bot and deletes it again; nothing else here changes a Bot.

const DETAILS = /\/rpc\/botAdmin\/get/;
const OPTIONS = /\/rpc\/models\/options/;

const chatLink = (page: Page, bot: string) => page.locator(`main a[href="/bots/${bot}"]`);
const modelPill = (page: Page) => page.locator("main section button").first();
const sheet = (page: Page) => page.locator("dialog[open]");

async function openPage(page: Page, bot = "ada"): Promise<void> {
  await page.goto(`/bots/${bot}/about`);
  await expect(chatLink(page, bot)).toBeVisible({ timeout: 60_000 });
  // The model pill names the model once Hermes answered.
  await expect(modelPill(page)).toContainText(/\S/, { timeout: 60_000 });
}

async function openModels(page: Page): Promise<void> {
  await openPage(page);
  await modelPill(page).click();
  await expect(sheet(page).getByRole("radio", { checked: true }).first()).toBeVisible({
    timeout: 60_000,
  });
}

test("ada's page shows who it is, and its Chat button opens the one Bot Chat by keyboard", async ({
  page,
  capture,
}, info) => {
  await openPage(page);
  await expect(page.locator("main h1")).toHaveText("ada");
  await expect(page.locator('main [role="img"]').first(), "the hero face is named").toHaveAttribute(
    "aria-label",
    /^ada, /,
  );
  await expect(
    page.locator("main #details dd").first(),
    "the details show without a fold, the profile name first",
  ).toHaveText("ada");
  await expect(
    page.locator("main #look input").first(),
    "the look is edited in place",
  ).toBeVisible();
  await expect(page.locator("main #bot-delete"), "ada can be deleted").toBeVisible();
  await expect(page.locator('main button[name="save"]'), "nothing to save yet").toHaveCount(0);

  await capture("bot-page", (each) => openPage(each));
  unreached(
    info,
    "bot-page-working",
    "the hero's live line needs a turn running while the page is open; the fake model answers in about a second",
  );
  unreached(
    info,
    "bot-page-tiles",
    "the quick-action tiles come from other features' entries in components/bot-page/tiles.tsx and are proved by their own specs",
  );

  await chatLink(page, "ada").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/bots\/ada$/);
});

test("the page shows a loading state while the Bot is read", async ({ capture }) => {
  await capture(
    "bot-page-loading",
    async (page) => {
      await page.route(DETAILS, () => undefined);
      await page.goto("/bots/ada/about");
      await expect(page.locator('main [role="status"][aria-busy="true"]')).toBeVisible();
    },
    { ignore: DETAILS },
  );
});

test("a Bot that does not exist says it is gone and links to every Bot", async ({
  page,
  capture,
}) => {
  const reach = async (each: Page) => {
    await each.goto("/bots/no-such-bot/about");
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 60_000 });
    await expect(each.locator('main a[href="/"]')).toBeVisible();
  };
  await reach(page);
  await capture("bot-page-not-found", reach);
  await page.locator('main a[href="/"]').click();
  await expect(page).toHaveURL(/\/$/);
});

test("an unreachable Hermes says so and its retry recovers", async ({ page, capture }) => {
  const fail = async (each: Page) => {
    await each.route(DETAILS, (route) => route.abort("connectionrefused"));
    await each.goto("/bots/ada/about");
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
  };
  await fail(page);
  await capture("bot-page-error", fail);
  await page.unroute(DETAILS);
  await page.locator('main button[name="retry"]').click();
  await expect(chatLink(page, "ada")).toBeVisible({ timeout: 60_000 });
});

test("the model picker lists the connected models with ada's in use, and Esc closes it", async ({
  page,
  capture,
}, info) => {
  await openModels(page);
  const dialog = sheet(page);
  await expect(
    dialog.getByRole("radio", { name: "Novogent Fake 1" }),
    "ada's model has the tick",
  ).toHaveAttribute("aria-checked", "true");
  await expect(
    dialog.getByRole("radiogroup").first(),
    "the thinking level offers four choices",
  ).toBeVisible();
  // The development Hermes has no Anthropic account; a Claude Code login on the machine is not one.
  await expect(
    dialog.getByRole("heading", { name: "Anthropic", exact: true }),
    "only connected services are listed",
  ).toHaveCount(0);
  const options = dialog.locator("[data-model-option]");
  await options.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(options.nth(1), "the arrow keys move to the next model").toBeFocused();

  await capture("model-sheet", (each) => openModels(each));
  unreached(
    info,
    "model-sheet-none",
    "the development Hermes always has the fake model connected, so the picker is never empty there",
  );
  unreached(
    info,
    "model-sheet-costly",
    "Hermes asks before a model that costs much more; switching ada to a paid model would leave the fake model",
  );

  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  await expect(modelPill(page), "focus returns to the model pill").toBeFocused();
});

test("the model picker shows its loading and failure states", async ({ capture }) => {
  await capture(
    "model-sheet-loading",
    async (page) => {
      // The list is held unanswered from the start, as on a slow Hermes.
      await page.route(OPTIONS, () => undefined);
      await page.goto("/bots/ada/about");
      await expect(chatLink(page, "ada")).toBeVisible({ timeout: 60_000 });
      await modelPill(page).click();
      await expect(sheet(page).locator('[role="status"][aria-busy="true"]')).toBeVisible();
    },
    { ignore: OPTIONS },
  );
  await capture("model-sheet-error", async (page) => {
    await page.route(OPTIONS, (route) => route.abort("connectionrefused"));
    await page.goto("/bots/ada/about");
    await expect(chatLink(page, "ada")).toBeVisible({ timeout: 60_000 });
    await modelPill(page).click();
    await expect(sheet(page).getByRole("alert")).toBeVisible({ timeout: 30_000 });
  });
});

test("the main Bot's page offers no delete", async ({ page, capture }) => {
  const reach = async (each: Page) => {
    await openPage(each, "default");
    await each.locator("main #manage").scrollIntoViewIfNeeded();
    await expect(each.locator("main #bot-export")).toBeVisible();
  };
  await reach(page);
  await expect(page.locator("main #bot-delete")).toHaveCount(0);
  await capture("bot-page-main-bot", reach);
});

test("a Bot's name, colour, title, look and model change on its page, stay after a reload and show in the Bot list", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  test.setTimeout(600_000);
  const cookies = (await owner.session()).cookies;
  const tag = randomBytes(3).toString("hex");
  const id = `look-${tag}`;
  const profile = join(devHermesHome, "profiles", id);
  const editor = (each: Page) => each.locator("main #look");
  const saveButton = (each: Page) => each.locator('main button[name="save"]');
  const openEditor = async (each: Page) => {
    await openPage(each, id);
    await editor(each).scrollIntoViewIfNeeded();
    await expect(editor(each).locator("input").first()).toBeVisible();
  };
  const slot = (each: Page, option: string) =>
    editor(each).locator(`[role="radio"]:has([data-slot-option="${option}"])`);
  const part = (each: Page, option: string) =>
    editor(each).locator(`[role="radio"]:has([data-part-option="${option}"])`);
  const preview = (each: Page) => editor(each).locator(".ng-face").first();
  const save = async (each: Page) => {
    await saveButton(each).click();
    await expect(saveButton(each), "the save bar leaves once saved").toHaveCount(0, {
      timeout: 60_000,
    });
  };
  const yaml = () => readFileSync(join(profile, "profile.yaml"), "utf8");
  const rosterRow = (each: Page) =>
    each.locator(`a[data-roster-link="${id}"]`).filter({ visible: true }).first();
  // The row's face is a button laid beside its link, inside the same row.
  const rosterFace = (each: Page) =>
    rosterRow(each).locator("xpath=..").locator("[data-body]").first();
  await rpc(
    stack,
    "botAdmin/create",
    { id, name: `Look ${tag}`, hue: 30, role: "Checks its looks", soul: "", template: null },
    cookies,
    300_000,
  );
  try {
    // A Bot made without a look wears the body and eyes its id picks, nothing on, saved with it.
    await openPage(page, id);
    const hero = page.locator('main [role="img"]').first();
    const picked = await hero.getAttribute("data-body");
    expect(picked, "the id picks a body").toMatch(/^[a-z]+$/);
    await expect(hero).not.toHaveAttribute("data-head", /./);
    expect(yaml(), "the picked look is saved with the Bot").toContain(picked ?? "");
    const next = picked === "ghost" ? "cloud" : "ghost";

    // Discard puts back what Hermes keeps and takes the save bar away.
    await openEditor(page);
    const nameInput = editor(page).locator("input").first();
    await nameInput.fill(`Discarded ${tag}`);
    await expect(saveButton(page), "an edit brings the save bar").toBeVisible();
    await page.locator('main button[name="discard"]').click();
    await expect(nameInput).toHaveValue(`Look ${tag}`);
    await expect(saveButton(page)).toHaveCount(0);

    // Name, title, body, a chef's hat and a colour of its own, saved together.
    await nameInput.fill(`Renamed ${tag}`);
    await editor(page).locator('input[name="role"]').fill(`Keeps its looks ${tag}`);
    const colours = editor(page).getByRole("radiogroup").first();
    await expect(
      colours.getByRole("radio", { checked: true }),
      "hue 30 is none of the twelve colours, so none is checked",
    ).toHaveCount(0);
    await colours.getByRole("radio").nth(7).click();
    await expect(colours.getByRole("radio").nth(7)).toHaveAttribute("aria-checked", "true");
    await expect(slot(page, "body")).toHaveAttribute("aria-checked", "true");
    await expect(part(page, picked ?? "")).toHaveAttribute("aria-checked", "true");
    await part(page, next).click();
    await slot(page, "head").click();
    await expect(part(page, "none"), "nothing on its head yet").toHaveAttribute(
      "aria-checked",
      "true",
    );
    await part(page, "chef-hat").click();
    await page.keyboard.press("ArrowRight");
    await expect(part(page, "hard-hat"), "arrows move the choice").toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(part(page, "chef-hat")).toHaveAttribute("aria-checked", "true");
    await editor(page).locator('input[name="custom-colour"]').fill("#2a2733");
    await expect(
      colours.getByRole("radio", { checked: true }),
      "a colour of its own checks no palette hue",
    ).toHaveCount(0);
    await expect(preview(page), "the preview wears it").toHaveAttribute("data-body", next);
    await expect(preview(page)).toHaveAttribute("data-head", "chef-hat");
    await capture("editor-look", async (each) => {
      await openEditor(each);
      await slot(each, "head").click();
      await part(each, "chef-hat").click();
    });
    await save(page);

    await page.reload();
    await expect(page.locator("main h1")).toHaveText(`Renamed ${tag}`, { timeout: 60_000 });
    await expect(hero).toHaveAttribute("data-body", next);
    await expect(hero).toHaveAttribute("data-head", "chef-hat");
    expect(yaml(), "Hermes keeps the new name").toContain(`Renamed ${tag}`);
    expect(yaml(), "the look beside it").toContain("chef-hat");
    expect(yaml(), "and its own colour, which Bot Mode shows too").toContain("#2a2733");
    await expect(page.locator("main"), "the page shows the new title").toContainText(
      `Keeps its looks ${tag}`,
    );
    await page.goto("/");
    await expect(rosterRow(page), "the Bot list shows the new name").toContainText(
      `Renamed ${tag}`,
      { timeout: 30_000 },
    );
    await expect(rosterRow(page), "and the new title").toContainText(`Keeps its looks ${tag}`);
    await expect(rosterFace(page)).toHaveAttribute("data-head", "chef-hat");

    // The shuffle keeps the colour; a palette colour then takes the Bot's own colour away.
    await openEditor(page);
    await editor(page).locator('button[name="shuffle-look"]').click();
    await expect(
      colours.getByRole("radio", { checked: true }),
      "the shuffle keeps its own colour",
    ).toHaveCount(0);
    await colours.getByRole("radio").nth(2).click();
    await expect(colours.getByRole("radio").nth(2)).toHaveAttribute("aria-checked", "true");
    await save(page);
    await expect.poll(yaml, { message: "its own colour is gone" }).not.toContain("#2a2733");

    // Another model, chosen in the picker, is the one Hermes keeps for this Bot.
    await openPage(page, id);
    await modelPill(page).click();
    const other = sheet(page).getByRole("radio", { name: "Novogent Fake 2" });
    await expect(other, "the fake model's second model is offered").toBeVisible({
      timeout: 60_000,
    });
    await other.click();
    await expect(sheet(page)).toHaveCount(0, { timeout: 30_000 });
    await expect
      .poll(() => readFileSync(join(profile, "config.yaml"), "utf8"), {
        message: "Hermes keeps the new model",
      })
      .toMatch(/default: novogent-fake-2|model: novogent-fake-2/);
    await page.reload();
    await expect(modelPill(page), "the page names it after a reload").toContainText(
      "Novogent Fake 2",
      { timeout: 60_000 },
    );

    // A save the server never answers keeps the edit and says so.
    await openEditor(page);
    await page.route(/\/rpc\/botAdmin\/update/, (route) => route.abort("connectionrefused"));
    await editor(page).locator("input").first().fill(`Unsaved ${tag}`);
    await saveButton(page).click();
    await expect(page.locator("main").getByRole("alert")).toBeVisible({ timeout: 30_000 });
    await expect(saveButton(page), "the save stays offered").toBeVisible();
    await expect(editor(page).locator("input").first()).toHaveValue(`Unsaved ${tag}`);
    await page.unroute(/\/rpc\/botAdmin\/update/);
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: id }, cookies, 300_000).catch(() => undefined);
  }
});

test("instructions and a way of answering changed on the Bot page reach the Bot's chat that is already going", async ({
  page,
  owner,
  stack,
}) => {
  test.setTimeout(600_000);
  const cookies = (await owner.session()).cookies;
  const tag = randomBytes(3).toString("hex");
  const id = `soul-${tag}`;
  const word = `quill${tag}`;
  const rule = `ledger${tag}`;
  const composer = page.locator("#composer");
  const replies = page.getByRole("log").locator("article");
  // The fake model quotes the line of its instructions that holds the word, or says none does.
  const ask = async (about: string) => {
    await page.goto(`/bots/${id}`);
    await expect(composer).toBeVisible({ timeout: 60_000 });
    await composer.fill(`What do you sign with? [[scenario: recall ${about}]]`);
    await composer.press("Enter");
  };
  await rpc(
    stack,
    "botAdmin/create",
    { id, name: `Soul ${tag}`, hue: 200, role: "", soul: "", template: null },
    cookies,
    300_000,
  );
  try {
    await ask(word);
    await expect(
      replies.filter({ hasText: `Nothing I was given mentions ${word}` }),
      "the chat starts before the change",
    ).toBeVisible({ timeout: 120_000 });

    await openPage(page, id);
    const editor = page.locator("main #look");
    const instructions = editor.locator('textarea[name="instructions"]');
    await editor.locator('[data-tone="direct"]').click();
    await expect(instructions, "a tone leaves the instructions open").toBeVisible();
    await instructions.fill("");
    await expect(page.locator('main button[name="save"]'), "a Bot needs them").toBeDisabled();
    await instructions.fill(`You sign every note with ${word}.`);
    await editor.locator('textarea[name="answer-rules"]').fill(`Close with ${rule}.`);
    await page.locator('main button[name="save"]').click();
    await expect(page.locator('main button[name="save"]')).toHaveCount(0, { timeout: 60_000 });
    const profile = join(devHermesHome, "profiles", id);
    expect(
      readFileSync(join(profile, "SOUL.md"), "utf8"),
      "the instructions are the person's words alone",
    ).toBe(`You sign every note with ${word}.\n`);
    expect(
      readFileSync(join(profile, "config.yaml"), "utf8"),
      "the way of answering is the plugin's setting",
    ).toContain(rule);

    await ask(word);
    await expect(
      replies.filter({ hasText: `I remember: You sign every note with ${word}.` }),
      "the same chat answers with the new instructions",
    ).toBeVisible({ timeout: 120_000 });
    await ask(rule);
    await expect(
      replies.filter({ hasText: `I remember: Close with ${rule}.` }),
      "and with the new way of answering",
    ).toBeVisible({ timeout: 120_000 });
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: id }, cookies, 300_000).catch(() => undefined);
  }
});

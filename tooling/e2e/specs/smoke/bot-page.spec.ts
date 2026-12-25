import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";

import { createBot, MISSING_BOT_ID, rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { busy } from "../../src/controls.ts";
import { devHermesHome } from "../../src/paths.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A Bot's page on /bots/$botId/about with the development Hermes's Bots: the hero with its live
// face and model, the way back to the one Bot Chat, the week, the details, and the model picker
// with its thinking level. The test that changes a Bot's name, colour, title, look and model makes
// its own Bot and deletes it again; nothing else here changes a Bot.

const DETAILS = /\/rpc\/botAdmin\/get/;
const OPTIONS = /\/rpc\/models\/options/;
const SET_MODEL = /\/rpc\/models\/set$/;

const chatLink = (page: Page, bot: string) => page.locator(`main a[href="/bots/${bot}"]`);
const modelPill = (page: Page) => page.locator("main section button").first();
const sheet = (page: Page) => page.locator("dialog[open]");

async function openPage(page: Page, bot = fixtures.ada): Promise<void> {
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

  await chatLink(page, fixtures.ada).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`));
});

test("the page says how much work was accepted the first time and opens what came back", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPage(page);
  const row = page.locator("#bot-first-time");
  await expect(row, "nobody judged any of ada's work").toHaveCount(0);
  await page.route(/\/rpc\/board\/firstTime/, (route) =>
    route.fulfill({
      json: {
        json: {
          accepted: 2,
          measured: 3,
          unchecked: 1,
          returned: [{ id: "t_11223344", title: "Check the outline", status: "done" }],
        },
      },
    }),
  );
  await openPage(page);
  await expect(row).toContainText(/2.*3|3.*2/);
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(sheet(page).locator('a[href="/board/t_11223344"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row).toBeFocused();
});

test("the page shows a loading state while the Bot is read", async ({ capture }) => {
  await capture(
    "bot-page-loading",
    async (page) => {
      await page.route(DETAILS, () => undefined);
      await page.goto(`/bots/${fixtures.ada}/about`);
      await expect(busy(page)).toBeVisible();
    },
    { ignore: DETAILS },
  );
});

test("a Bot that does not exist says it is gone and links to every Bot", async ({
  page,
  capture,
}) => {
  const reach = async (each: Page) => {
    await each.goto(`/bots/${MISSING_BOT_ID}/about`);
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
    await each.goto(`/bots/${fixtures.ada}/about`);
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
  };
  await fail(page);
  await capture("bot-page-error", fail);
  await page.unroute(DETAILS);
  await page.locator('main button[name="retry"]').click();
  await expect(chatLink(page, fixtures.ada)).toBeVisible({ timeout: 60_000 });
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

  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  await expect(modelPill(page), "focus returns to the model pill").toBeFocused();
});

test("a model Hermes warns of is used only after the person read every reason and agreed", async ({
  page,
  capture,
}) => {
  // Hermes has no warning for the fake models, so its answer is written here; ada keeps its model.
  const sent: unknown[] = [];
  const warned = async (each: Page) => {
    await each.route(SET_MODEL, (route) => {
      const { json } = route.request().postDataJSON() as { json: { confirmed?: boolean } };
      sent.push(json.confirmed);
      const answer = json.confirmed
        ? { outcome: "saved", warnings: [] }
        : {
            outcome: "confirm",
            warnings: [
              { kind: "cost" },
              { kind: "training" },
              { kind: "other", message: "REGION NOTICE\n\nRuns in one region." },
            ],
          };
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ json: answer }),
      });
    });
    await openModels(each);
    await sheet(each).getByRole("radio", { name: "Novogent Fake 2" }).click();
    await expect(sheet(each).getByRole("alert")).toContainText("Runs in one region.", {
      timeout: 30_000,
    });
  };
  await warned(page);
  await expect(
    sheet(page).getByRole("alert").getByRole("paragraph"),
    "the price, the training and Hermes's own words each have their line",
  ).toHaveCount(4);
  await sheet(page).getByRole("alert").getByRole("button").click();
  await expect(sheet(page), "agreeing saves it and closes the sheet").toHaveCount(0);
  expect(sent).toEqual([false, true]);
  await capture("model-sheet-warnings", warned);
});

test("an owner gives a Bot's helpers their own model and the Bot's own again", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const row = (each: Page) => sheet(each).locator("#helpers-model");
  const openHelpers = async (each: Page) => {
    await openModels(each);
    await row(each).click();
    await expect(sheet(each).last().locator("[data-model-option]").first()).toBeVisible({
      timeout: 60_000,
    });
  };
  try {
    await openHelpers(page);
    const helpers = sheet(page).last();
    await expect(
      helpers.locator("[data-model-option]").first(),
      "helpers start with the Bot's own model",
    ).toHaveAttribute("aria-checked", "true");
    await expect(
      helpers.locator("#helpers-carry-on").getByRole("switch"),
      "helpers go on by themselves only when an owner says so",
    ).toHaveAttribute("aria-checked", "false");
    await helpers.getByRole("radio", { name: "Novogent Fake 2" }).click();
    await expect(sheet(page), "the choice closes its own sheet only").toHaveCount(1);
    await expect(row(page)).toContainText("Novogent Fake 2");
    await capture("helpers-model", openHelpers);

    await row(page).click();
    await sheet(page).last().locator("[data-model-option]").first().click();
    await expect(sheet(page)).toHaveCount(1);
    await expect(row(page)).not.toContainText("Novogent Fake 2");
  } finally {
    await rpc(stack, "models/setHelpers", { botId: fixtures.ada, pick: null }, cookies);
  }
});

test("the model picker shows its loading and failure states", async ({ capture }) => {
  await capture(
    "model-sheet-loading",
    async (page) => {
      // The list is held unanswered from the start, as on a slow Hermes.
      await page.route(OPTIONS, () => undefined);
      await page.goto(`/bots/${fixtures.ada}/about`);
      await expect(chatLink(page, fixtures.ada)).toBeVisible({ timeout: 60_000 });
      await modelPill(page).click();
      await expect(sheet(page).locator('[role="status"][aria-busy="true"]')).toBeVisible();
    },
    { ignore: OPTIONS },
  );
  await capture("model-sheet-error", async (page) => {
    await page.route(OPTIONS, (route) => route.abort("connectionrefused"));
    await page.goto(`/bots/${fixtures.ada}/about`);
    await expect(chatLink(page, fixtures.ada)).toBeVisible({ timeout: 60_000 });
    await modelPill(page).click();
    await expect(sheet(page).getByRole("alert")).toBeVisible({ timeout: 30_000 });
  });
});

test("the main Bot's page offers no delete", async ({ page, capture }) => {
  const reach = async (each: Page) => {
    await openPage(each, fixtures.main);
    await each.locator("main #manage").scrollIntoViewIfNeeded();
    await expect(each.locator("main #bot-export")).toBeVisible();
  };
  await reach(page);
  await expect(page.locator("main #bot-delete")).toHaveCount(0);
  await capture("bot-page-main-bot", reach);
});

test("a Bot's name, colour, title, look and model change on its page, stay after a reload and show in the Bot list", async ({
  page,
  owner,
  stack,
}) => {
  test.setTimeout(600_000);
  const cookies = (await owner.session()).cookies;
  const tag = randomBytes(3).toString("hex");
  const profileName = `look-${tag}`;
  const profile = join(devHermesHome, "profiles", profileName);
  const editor = (each: Page) => each.locator("main #look");
  const saveButton = (each: Page) => each.locator('main button[name="save"]');
  const openEditor = async (each: Page) => {
    await openPage(each, id);
    await editor(each).scrollIntoViewIfNeeded();
    await expect(editor(each).locator("input").first()).toBeVisible();
  };
  const drawer = page.locator("dialog[data-avatar-drawer]");
  const openLook = async (section: string) => {
    await editor(page).locator('button[name="edit-look"]').click();
    await drawer.locator(`[data-avatar-tab="${section}"]`).click({ timeout: 30_000 });
  };
  const shape = (option: string) =>
    drawer.locator(`[role="radio"]:has([data-shape-option="${option}"])`);
  /** The drawer's own button saves a Bot that exists. */
  const saveLook = async () => {
    await drawer.locator('button[name="look-done"]').click();
    await expect(drawer).toHaveCount(0);
    await expect(saveButton(page), "the save bar leaves once saved").toHaveCount(0, {
      timeout: 60_000,
    });
  };
  const yaml = () => readFileSync(join(profile, "profile.yaml"), "utf8");
  const rosterRow = (each: Page) =>
    each.locator(`a[data-roster-link="${id}"]`).filter({ visible: true }).first();
  // The row's face is a button laid beside its link, inside the same row.
  const rosterFace = (each: Page) =>
    rosterRow(each).locator("xpath=..").locator("[data-shape]").first();
  const id = await createBot(
    stack,
    { profileName, name: `Look ${tag}`, hue: 30, role: "Checks its looks", soul: "" },
    cookies,
  );
  try {
    // A Bot made without a look wears the shape its id picks, in its plain colour, saved with it.
    await openPage(page, id);
    const hero = page.locator('main [role="img"]').first();
    const picked = (await hero.getAttribute("data-shape")) ?? "";
    expect(picked, "the id picks a shape").toMatch(/^[a-z-]+$/);
    await expect(hero).not.toHaveAttribute("data-skin", /./);
    expect(yaml(), "the picked look is saved with the Bot").toContain(picked);
    const next = picked === "ghost" ? "cloud" : "ghost";

    // Discard puts back what Hermes keeps and takes the save bar away.
    await openEditor(page);
    const nameInput = editor(page).locator("input").first();
    await nameInput.fill(`Discarded ${tag}`);
    await expect(saveButton(page), "an edit brings the save bar").toBeVisible();
    await page.locator('main button[name="discard"]').click();
    await expect(nameInput).toHaveValue(`Look ${tag}`);
    await expect(saveButton(page)).toHaveCount(0);

    // Name, title, shape and a colour of its own, saved together from the drawer.
    await nameInput.fill(`Renamed ${tag}`);
    await editor(page).locator('input[name="role"]').fill(`Keeps its looks ${tag}`);
    await openLook("shape");
    await expect(shape(picked)).toHaveAttribute("aria-checked", "true");
    await shape(next).click();
    await page.keyboard.press("ArrowRight");
    await expect(shape(next), "arrows move the choice").toHaveAttribute("aria-checked", "false");
    await page.keyboard.press("ArrowLeft");
    await expect(shape(next)).toBeFocused();
    await expect(drawer.locator(".ng-face").first(), "the preview wears it").toHaveAttribute(
      "data-shape",
      next,
    );
    await drawer.locator('[data-avatar-tab="skin"]').click();
    const colours = drawer.getByRole("radiogroup").first();
    await expect(
      colours.getByRole("radio", { checked: true }),
      "hue 30 is none of the twelve colours, so none is checked",
    ).toHaveCount(0);
    await colours.getByRole("radio").nth(7).click();
    await expect(colours.getByRole("radio").nth(7)).toHaveAttribute("aria-checked", "true");
    await drawer.locator('input[name="custom-colour"]').fill("#2a2733");
    await expect(
      colours.getByRole("radio", { checked: true }),
      "a colour of its own checks no palette hue",
    ).toHaveCount(0);
    await saveLook();

    await page.reload();
    await expect(page.locator("main h1")).toHaveText(`Renamed ${tag}`, { timeout: 60_000 });
    await expect(hero).toHaveAttribute("data-shape", next);
    expect(yaml(), "Hermes keeps the new name").toContain(`Renamed ${tag}`);
    expect(yaml(), "the look beside it").toContain(next);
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
    await expect(rosterFace(page)).toHaveAttribute("data-shape", next);

    // The shuffle keeps the colour; a palette colour then takes the Bot's own colour away.
    await openEditor(page);
    await openLook("skin");
    await drawer.locator('button[name="shuffle-look"]').click();
    await colours.getByRole("radio").nth(2).click();
    await expect(colours.getByRole("radio").nth(2)).toHaveAttribute("aria-checked", "true");
    await saveLook();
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
  const profileName = `soul-${tag}`;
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
  const id = await createBot(
    stack,
    { profileName, name: `Soul ${tag}`, hue: 200, role: "", soul: "Answer in one line." },
    cookies,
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
    const profile = join(devHermesHome, "profiles", profileName);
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

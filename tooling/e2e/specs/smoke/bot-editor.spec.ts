import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { createdChat, expectWritten } from "../../src/chat.ts";
import { devHermesHome } from "../../src/paths.ts";
import { checkBotPlacement } from "../../src/model-homes.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Making and shaping a Bot on /bots/new and /bots/$botId/about against the development Hermes.
// The run makes its own Bot (and the copy it imports from that Bot's file) under a name no other
// run uses, and deletes both before it ends, so the development Hermes keeps only ada and bora.

const CREATE = /\/rpc\/botAdmin\/create/;
/** No step waits forever: a control that never becomes usable fails the run with its name. */
const ACT = { timeout: 30_000 };
const form = (page: Page) => page.locator("main form");
const nameField = (page: Page) => form(page).locator("input").first();
const submit = (page: Page) => page.locator('main button[type="submit"]');
const sheet = (page: Page) => page.locator("dialog[open]").last();
// Fields by their name, not their place: the form gains fields (the look came before the role).
const roleField = (scope: Locator) => scope.locator('input[name="role"]');
const tones = (scope: Locator) => scope.locator('[role="radiogroup"][aria-labelledby$="-tone"]');
const instructions = (scope: Locator) => scope.locator('textarea[name="instructions"]');
/** A picture a person picks for a Bot: a PNG the browser draws and the editor makes square. */
const PICTURE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

async function openPicker(page: Page): Promise<void> {
  await page.goto("/bots/new");
  await expect(page.locator("main ul li button").first()).toBeVisible({ timeout: 60_000 });
}

async function openTemplate(page: Page): Promise<void> {
  await page.goto("/bots/new?start=researcher");
  await expect(nameField(page)).not.toHaveValue("", { timeout: 60_000 });
}

/** The look and behaviour the Bot's page edits in place. */
const look = (page: Page) => page.locator("main #look");

/** Opens a Bot's page at its look and behaviour. */
async function openEditor(page: Page, bot: string): Promise<void> {
  await page.goto(`/bots/${bot}/about`);
  await expect(page.locator(`main a[href="/bots/${bot}"]`)).toBeVisible({ timeout: 60_000 });
  await look(page).scrollIntoViewIfNeeded(ACT);
  await expect(look(page).locator("input").first()).toBeVisible();
}

/** Saves the page's edit; the save bar leaves once nothing differs from what Hermes keeps. */
async function saveLook(page: Page): Promise<void> {
  await page.locator('main button[name="save"]').click(ACT);
  await expect(page.locator('main button[name="save"]')).toHaveCount(0, { timeout: 60_000 });
}

/**
 * A new Bot's browser opens on its computer, where the host gives Bots one (a Linux host); elsewhere
 * it would open on the host's own desktop, so it stays hidden.
 */
async function expectComputerReady(
  stack: Parameters<typeof rpc>[0],
  botId: string,
  cookies: Parameters<typeof rpc>[3],
): Promise<void> {
  const computer = await rpc(stack, "computer/status", { botId }, cookies);
  const supported = JSON.stringify(computer).includes('"supported":true');
  expect(
    await rpc(stack, "computer/settings", { botId }, cookies),
    "its computer starts when it works, with its browser on it",
  ).toEqual({ browserOnScreen: supported });
}

/** Deletes a Bot from its page, as a person does, and lands on the roster. */
async function deleteBot(page: Page, bot: string): Promise<void> {
  await page.goto(`/bots/${bot}/about`);
  await page.locator("main #bot-delete").click({ timeout: 60_000 });
  await expect(sheet(page).getByRole("heading")).toBeVisible();
  // The first choice leaves the work to its lead; the next is a Bot that takes it over.
  await sheet(page).locator('[data-name="successor"]').click(ACT);
  await page.getByRole("option").nth(1).click(ACT);
  await sheet(page).locator('button[name="confirm-delete"]').click(ACT);
  await expect(page).toHaveURL(/\/$/, { timeout: 120_000 });
  // Hermes lists a deleted profile until its gateway's next rescan; the roster drops it at once.
  await expect(page.locator(`a[href="/bots/${bot}"]`)).toHaveCount(0, { timeout: 5_000 });
}

test("the new Bot screen offers the templates, a blank start and an import, by keyboard", async ({
  page,
  capture,
}) => {
  await openPicker(page);
  await expect(page.locator("main ul li")).toHaveCount(9);
  await capture("new-bot-pick", openPicker);

  await page.locator("main ul li button").first().focus();
  await page.keyboard.press("Enter");
  await expect(page, "the cards stand in the order of their titles").toHaveURL(/start=finance/);
  await expect(nameField(page)).not.toHaveValue("");
  await capture("new-bot-template", openTemplate);
});

test("a new Bot and its retry stay on the chosen computer", async ({ page, stack }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await checkBotPlacement(page, stack, fixtures);
});

test("a create that fails keeps the draft and says what to do", async ({ capture }) => {
  await capture("new-bot-create-failed", async (page) => {
    await page.route(CREATE, (route) => route.abort("connectionrefused"));
    await page.goto("/bots/new?start=scratch");
    await nameField(page).fill("Nobody");
    await submit(page).click();
    await expect(page.locator("main").getByRole("alert")).toBeVisible({ timeout: 30_000 });
    await expect(nameField(page), "the draft stays for a retry").toHaveValue("Nobody");
    await expect(submit(page)).toBeEnabled();
  });
});

test("a Bot made from a template answers its first message with the template's habits and its skills", async ({
  page,
  stack,
  owner,
}) => {
  test.setTimeout(600_000);
  const tag = randomBytes(3).toString("hex");
  const { cookies } = await owner.session();
  const composer = page.locator("#composer");
  const replies = page.getByRole("log").locator("article");
  // The fake model quotes the line of its instructions that holds the word. A message sent while a
  // reply still streams joins that turn, so each question waits for the one before it to end.
  const ask = async (word: string) => {
    await expect(composer).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("log").locator('article[aria-busy="true"]')).toHaveCount(0, {
      timeout: 60_000,
    });
    await composer.fill(`What do you know about ${word}? [[scenario: recall ${word}]]`);
    await composer.press("Enter");
  };
  let id = "";
  try {
    await openTemplate(page);
    await nameField(page).fill(`Iris ${tag}`, ACT);
    // Its first task is a card on the board every run shares, so this Bot starts without it.
    await page.locator("#comes-first-task").getByRole("switch").click(ACT);
    await submit(page).click(ACT);
    await expect(
      page.locator("main [data-making] li[data-step]"),
      "what comes with the template is a step of its own",
    ).toHaveCount(6, { timeout: 60_000 });
    id = (await createdChat(page, stack, cookies, `iris-${tag}`)).id;
    await ask("disagree");
    await expect(
      replies.filter({ hasText: "I remember: - When sources disagree or you are unsure" }),
      "the researcher's habits are in the first turn",
    ).toBeVisible({ timeout: 120_000 });
    await ask("arxiv");
    await expect(
      replies.filter({ hasText: /I remember: .*arxiv/i }),
      "and so are the skills it was made with",
    ).toBeVisible({ timeout: 120_000 });
  } finally {
    if (id) await deleteBot(page, id);
  }
});

test("a Bot is made from scratch, edited, exported, brought back in and deleted", async ({
  page,
  owner,
  stack,
  capture,
}, info) => {
  test.setTimeout(900_000);
  const tag = randomBytes(3).toString("hex");
  const name = `Smoke ${tag}`;
  const profileName = `smoke-${tag}`;
  const { cookies } = await owner.session();
  let id = "";
  let copy = "";
  const made: string[] = [];
  try {
    await test.step("make the Bot from scratch", async () => {
      await page.goto("/bots/new?start=scratch");
      await expect(submit(page), "a Bot needs a name").toBeDisabled({ timeout: 60_000 });
      await nameField(page).fill(name, ACT);
      // The colour grid is one tab stop; arrows move the choice.
      await form(page).getByRole("radio", { checked: true }).first().focus(ACT);
      await page.keyboard.press("ArrowRight");
      await roleField(form(page)).fill("Checks the smoke stack", ACT);
      const written = await instructions(form(page)).inputValue(ACT);
      expect(written, "the instructions open on its name and purpose").toContain(name);
      for (const tone of ["direct", "plain"]) {
        await tones(form(page)).locator(`[data-tone="${tone}"]`).click(ACT);
        await expect(
          instructions(form(page)),
          "a tone leaves them open and as written",
        ).toHaveValue(written);
      }
      await expect(submit(page)).toBeEnabled();
      await submit(page).click(ACT);
      const making = page.locator("main [data-making]");
      await expect(making, "the steps of making it take the editor's place").toBeVisible();
      await expect(making.locator("h2"), "its title takes focus").toBeFocused();
      await expect(making.locator("li[data-step]")).toHaveCount(5, { timeout: 60_000 });
      await expect(
        making.locator('li[data-state="done"]').first(),
        "each step is checked off as the server finishes it",
      ).toBeVisible({ timeout: 300_000 });
      id = (await createdChat(page, stack, cookies, profileName)).id;
      made.push(id);
      await expectComputerReady(stack, id, cookies);
    });

    await test.step("its page shows it, and an edit is saved", async () => {
      await page.goto(`/bots/${id}/about`);
      await expect(page.locator("main h1")).toHaveText(name, { timeout: 60_000 });
      await expect(page.locator("main section p").first()).toHaveText("Checks the smoke stack");
      await openEditor(page, id);
      await capture("editor-edit", (each) => openEditor(each, id));
      await expect(
        page.locator('main button[name="save"]'),
        "nothing to save before an edit",
      ).toHaveCount(0);
      await roleField(look(page)).fill("Watches the smoke stack", ACT);
      await saveLook(page);
      await page.reload();
      await expect(page.locator("main section p").first()).toHaveText("Watches the smoke stack", {
        timeout: 60_000,
      });
    });

    await test.step("the starters written for it are the buttons of its empty chat", async () => {
      await openEditor(page, id);
      const label = look(page).locator('input[name="starter-label-1"]');
      const message = look(page).locator('textarea[name="starter-message-1"]');
      await label.fill("Check a page", ACT);
      await expect(
        page.locator('main button[name="save"]'),
        "one part alone is not a starter",
      ).toHaveCount(0);
      await message.fill("Check this page for me. The address:", ACT);
      await saveLook(page);
      await page.goto(`/bots/${id}`);
      const buttons = page.locator("[data-starters] button");
      await expect(buttons).toHaveText(["Check a page"], { timeout: 60_000 });
      await buttons.first().click(ACT);
      await expectWritten(page.locator("#composer"), "Check this page for me. The address:", ACT);
      await page.locator("#composer").fill("", ACT);
    });

    await test.step("it wears a picture of its own on every screen, then its drawing again", async () => {
      await openEditor(page, id);
      const choice = look(page).locator('[data-picture-choice="bot-picture"]');
      await look(page)
        .locator('input[data-picture-file="bot-picture"]')
        .setInputFiles({ name: "face.png", mimeType: "image/png", buffer: PICTURE }, ACT);
      await expect(choice.locator("img.ng-face-picture"), "the editor shows it").toBeVisible();
      await expect(
        look(page).locator(".ng-face[data-picture]").first(),
        "and so does the editor's own face",
      ).toBeVisible();
      await capture("editor-picture", async (each) => {
        await openEditor(each, id);
        await look(each)
          .locator('input[data-picture-file="bot-picture"]')
          .setInputFiles({ name: "face.png", mimeType: "image/png", buffer: PICTURE }, ACT);
        await expect(look(each).locator("img.ng-face-picture").first()).toBeVisible();
      });
      await saveLook(page);

      const worn = page.locator(".ng-face[data-picture] img").filter({ visible: true });
      await expect(worn.first(), "the Bot's page and list wear it").toBeVisible({
        timeout: 60_000,
      });
      const src = (await worn.first().getAttribute("src")) ?? "";
      expect(src).toMatch(new RegExp(`/bot-images/${id}\\?v=[1-9]\\d*$`));
      const served = await page.request.get(src);
      expect(served.status()).toBe(200);
      expect(served.headers()["content-type"]).toMatch(/^image\/(webp|png|jpeg)$/);
      expect(
        readdirSync(join(devHermesHome, "profiles", profileName, "assets")),
        "it is the profile's own avatar, which every Hermes app shows",
      ).toEqual([expect.stringMatching(/^avatar\.(webp|png|jpg)$/)]);
      const stranger = await fetch(new URL(new URL(src).pathname, stack.server));
      expect(stranger.status, "only a signed-in person sees it").toBe(401);

      await openEditor(page, id);
      await look(page).locator('[data-action="bot-picture-remove"]').click(ACT);
      await expect(look(page).locator(".ng-face[data-shape]").first()).toBeVisible();
      await saveLook(page);
      await expect(page.locator(".ng-face[data-picture]"), "the drawing is back").toHaveCount(0, {
        timeout: 60_000,
      });
    });

    await test.step("how hard it thinks is kept on the Bot", async () => {
      await page.locator("main section button").first().click(ACT);
      const deep = sheet(page).locator('section[aria-labelledby="model-thinking"] label').nth(2);
      // The level shows before the server has it, so the reload below waits for the save.
      const saved = page.waitForResponse(
        (response) => response.url().endsWith("/rpc/models/setThinking") && response.ok(),
      );
      await deep.click(ACT);
      await expect(deep.getByRole("radio")).toBeChecked();
      await saved;
      await page.keyboard.press("Escape");
      await expect(sheet(page)).toHaveCount(0);
      await page.reload();
      await page.locator("main section button").first().click(ACT);
      await expect(deep.getByRole("radio")).toBeChecked({ timeout: 60_000 });
      await page.keyboard.press("Escape");
    });

    const file = info.outputPath(`${profileName}.tar.gz`);
    await test.step("its file downloads", async () => {
      await page.goto(`/bots/${id}/about`);
      const download = page.waitForEvent("download", { timeout: 120_000 });
      await page.locator("main #bot-export").click({ timeout: 60_000 });
      await (await download).saveAs(file);
    });

    await test.step("the file brings it back in as a copy, once its text is read", async () => {
      await openPicker(page);
      const calls: string[] = [];
      page.on("request", (request) => {
        if (request.url().endsWith("/rpc/botAdmin/import")) calls.push(request.url());
      });
      const review = page.locator("dialog[open] #arrival-review");
      await page.locator('input[type="file"]').setInputFiles(file, ACT);
      await expect(review, "the file's instructions show first").toContainText("SOUL.md", {
        timeout: 60_000,
      });
      const soul = review.locator('[data-text-file="SOUL.md"]');
      await soul.locator("summary").click(ACT);
      await expect(
        soul.locator("details > p"),
        "a file in the list opens its text",
      ).not.toBeEmpty();
      await page.keyboard.press("Escape");
      await expect(review).toHaveCount(0);
      expect(calls, "a file left unread is not brought in").toEqual([]);
      await page.locator('input[type="file"]').setInputFiles(file, ACT);
      await expect(review).toBeVisible({ timeout: 60_000 });
      await sheet(page).locator('button[name="accept-arrival"]').click(ACT);
      const imported = await createdChat(page, stack, cookies);
      copy = imported.id;
      made.unshift(copy);
      expect(imported.profileName).toBe(`${profileName}-2`);
      expect(await rpc(stack, "bots/history", { botId: copy }, cookies)).toMatchObject({
        items: [],
      });
      expect(await rpc(stack, "botAdmin/week", { botId: copy }, cookies)).toMatchObject({
        messages: [],
      });
      await page.goto(`/bots/${copy}/about`);
      await expect(page.locator("main h1"), "it keeps its name").toHaveText(name, {
        timeout: 60_000,
      });
      // The file leaves out the plugin's link; bringing it in puts the copy under the company again.
      expect(await rpc(stack, "company/botTools", { botId: copy }, cookies)).toMatchObject({
        on: true,
      });
    });

    await capture("delete-confirm", async (each) => {
      await each.goto(`/bots/${copy}/about`);
      await each.locator("main #bot-delete").click({ timeout: 60_000 });
      await expect(sheet(each).getByRole("heading")).toBeVisible();
    });
  } finally {
    // Only what this run made, newest first.
    for (const bot of made) await deleteBot(page, bot);
  }
  await page.goto(`/bots/${id}/about`);
  await expect(page.locator('main [role="alert"]'), "the deleted Bot is gone").toBeVisible({
    timeout: 60_000,
  });

  unreached(
    info,
    "new-bot-look-unavailable",
    "the development Hermes serves profiles.configure, so a Bot whose name and colour cannot be kept does not happen there",
  );
  unreached(
    info,
    "new-bot-import-failed",
    "needs a file Hermes refuses; every file this run can make is a valid Bot file",
  );
});

test("an old chat link and action cannot reach a new Bot with the same profile name", async ({
  owner,
  page,
  stack,
}) => {
  test.setTimeout(600_000);
  const { cookies } = await owner.session();
  const tag = randomBytes(5).toString("hex");
  const make = () =>
    createBot(
      stack,
      {
        profileName: `reuse-${tag}`,
        name: `Reuse ${tag}`,
        role: "Read a report",
        hue: 120,
        soul: "Read the report.",
      },
      cookies,
    );
  // Deleted for good, so the next Bot gets the same profile name.
  const remove = async (botId: string) => {
    const { trash: id } = (await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000)) as {
      trash: string;
    };
    expect(await rpc(stack, "trash/purge", { id }, cookies, 300_000)).toEqual({ gone: true });
  };
  const prior = await make();
  await remove(prior);
  const replacement = await make();
  try {
    expect(replacement).not.toBe(prior);
    await page.goto(`/bots/${prior}`);
    await expect(page.locator('#chat-gone a[href="/"]')).toBeVisible({ timeout: 60_000 });
    await expect(
      rpc(stack, "botAdmin/setInstructions", { botId: prior, soul: "Wrong destination." }, cookies),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    const details = await rpc(stack, "botAdmin/get", { botId: replacement }, cookies);
    expect(details).toMatchObject({
      bot: { id: replacement },
      soul: expect.stringContaining("Read the report."),
    });
    await expect(
      rpc(stack, "company/botTools", { botId: replacement }, cookies),
    ).resolves.toMatchObject({ on: true });
    await expect(rpc(stack, "board/list", undefined, cookies)).resolves.toHaveProperty("columns");
  } finally {
    await remove(replacement);
  }
});

test("a Bot made by chat asks what it should do, sets itself up and its next turn is the new Bot", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  test.setTimeout(600_000);
  const cookies = (await owner.session()).cookies;
  const tag = randomBytes(3).toString("hex");
  const name = `Scout ${tag}`;
  const word = `quill${tag}`;
  const composer = page.locator("#composer");
  const replies = page.getByRole("log").locator("article");
  let id = "";
  try {
    await openPicker(page);
    await capture("new-bot-pick-chat", openPicker);
    await page.locator('main button[name="by-chat"]').click(ACT);
    await expect(
      page.locator("main [data-making] li[data-step]"),
      "the page shows what making it takes, at once",
    ).toHaveCount(5, { timeout: 60_000 });
    const created = await createdChat(page, stack, cookies);
    id = created.id;
    const profile = join(devHermesHome, "profiles", created.profileName);
    expect(readFileSync(join(profile, "config.yaml"), "utf8"), "the plugin is on").toMatch(
      /enabled:[\s\S]*- novogent/,
    );
    await expectComputerReady(stack, id, cookies);
    await expect(page.locator("[data-setup]"), "it asks what it should do").toBeVisible({
      timeout: 60_000,
    });
    await capture("chat-setup", async (each) => {
      await each.goto(`/bots/${id}`);
      await expect(each.locator("[data-setup]")).toBeVisible({ timeout: 60_000 });
    });

    await composer.fill(
      `Watch the news for me [[scenario: set-up ${name}|Watches the news|${word}]]`,
    );
    await composer.press("Enter");
    await expect(replies.filter({ hasText: `I am ${name} now` })).toBeVisible({
      timeout: 120_000,
    });
    await expect(
      page.locator('[data-event="setup"]').filter({ hasText: name }),
      "the chat says what it became",
    ).toBeVisible();
    await expect(
      page.locator('[data-event="routine"]').filter({ hasText: `${name} digest` }),
    ).toBeVisible();
    expect(readFileSync(join(profile, "SOUL.md"), "utf8")).toContain(word);
    expect(readFileSync(join(profile, "profile.yaml"), "utf8")).toContain(name);
    expect(readFileSync(join(profile, "cron", "jobs.json"), "utf8")).toContain(`${name} digest`);
    const row = page.locator(`a[data-roster-link="${id}"]`).filter({ visible: true }).first();
    await expect(row, "the Bot list shows the name it gave itself").toContainText(name, {
      timeout: 60_000,
    });

    // A message sent while the reply still streams joins that turn; the next turn is the new Bot.
    await expect(page.getByRole("log").locator('article[aria-busy="true"]')).toHaveCount(0, {
      timeout: 60_000,
    });
    const renamed = join(devHermesHome, "profiles", `scout-${tag}`);
    await expect
      .poll(() => existsSync(renamed) && !existsSync(profile), {
        message: "its profile takes the name too, once it rests",
        timeout: 120_000,
      })
      .toBe(true);
    await composer.fill(`What do you sign with? [[scenario: recall ${word}]]`);
    await composer.press("Enter");
    await expect(
      replies.filter({ hasText: `I remember: You are ${name}. You sign every note with ${word}.` }),
      "the next turn speaks as the new Bot, in the chat that stayed open",
    ).toBeVisible({ timeout: 120_000 });
    await expect(replies.filter({ hasText: `I am ${name} now` })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/bots/${id}`);
    expect(
      await rpc(stack, "bots/starters", { botId: id, language: "en" }, cookies),
      "it brought three starters of its own",
    ).toMatchObject({
      starters: [
        { label: "News of today" },
        { label: "News of this week" },
        { label: "News of this month" },
      ],
    });
    expect(readFileSync(join(renamed, "cron", "jobs.json"), "utf8")).toContain(`${name} digest`);

    await page.locator('[data-event="setup"] a').click(ACT);
    await expect(page.locator("main h1")).toHaveText(name, { timeout: 60_000 });
    await expect(page.locator("main section p").first()).toHaveText("Watches the news");
  } finally {
    if (id)
      await rpc(stack, "botAdmin/delete", { botId: id }, cookies, 300_000).catch(() => undefined);
  }
});

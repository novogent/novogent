import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ElectronApplication } from "@playwright/test";

import { createBot, policyNow, restorePolicy, rpc } from "../../src/account.ts";
import { createdChat } from "../../src/chat.ts";
import { selectNamed } from "../../src/controls.ts";
import { checkBotPlacement, checkModelHomes } from "../../src/model-homes.ts";
import { devHermesHome } from "../../src/paths.ts";
import { openNamesakes } from "../../src/roster.ts";
import { expect, useDevelopmentBots } from "../../src/test.ts";
import { openWorkspace, resize, shoot, test } from "./window.ts";

const fixtures = useDevelopmentBots();

// The company's pages in the desktop window: the Bots, the operating policy, goals and the Board.

let shell: ElectronApplication | null = null;

test("namesakes in the window keep their faces, activity and chat links", async ({
  stack,
  owner,
  launch,
  shellData,
}) => {
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await expect(page.locator("a[data-roster-link]").first()).toBeVisible({ timeout: 60_000 });
  await openNamesakes(page, stack, owner, fixtures);
});

test("a new Bot in the window and its retry stay on the chosen computer", async ({
  stack,
  launch,
  shellData,
}) => {
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await expect(page.locator("a[data-roster-link]").first()).toBeVisible({ timeout: 60_000 });
  await checkBotPlacement(page, stack, fixtures);
});

test("Models in the window keeps the selected computer when its local engine is unavailable", async ({
  stack,
  launch,
  shellData,
}) => {
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await expect(page.locator("a[data-roster-link]").first()).toBeVisible({ timeout: 60_000 });
  await checkModelHomes(page, stack, fixtures);
});

test("a Bot's page in the window changes its name, title, look, model, abilities and connections, and the Bot list shows them", async ({
  stack,
  owner,
  launch,
  shellData,
}) => {
  test.setTimeout(360_000);
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `desk-${tag}`;
  const id = await createBot(
    stack,
    { profileName, name: `Desk ${tag}`, hue: 120, role: "", soul: "" },
    cookies,
  );
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    const row = page.locator(`a[data-roster-link="${id}"]`).filter({ visible: true }).first();
    await expect(row).toBeVisible({ timeout: 60_000 });
    await page.goto(new URL(`/bots/${id}/about`, stack.web).href);
    const editor = page.locator("main #look");
    await expect(editor.locator("input").first()).toBeVisible({ timeout: 60_000 });
    // A new Bot's shape comes from its id, and the drawer saves only a look that differs from it.
    const worn = await page
      .locator('main [role="img"][data-shape]')
      .first()
      .getAttribute("data-shape");
    const shape = worn === "retro-bot" ? "ghost" : "retro-bot";
    await editor.locator("input").first().fill(`Desk renamed ${tag}`);
    await editor.locator('input[name="role"]').fill(`Works at the desk ${tag}`);
    await editor.locator('button[name="edit-look"]').click();
    const drawer = page.locator("dialog[data-avatar-drawer]");
    await drawer.locator(`[role="radio"]:has([data-shape-option="${shape}"])`).click();
    await drawer.locator('button[name="look-done"]').click();
    await expect(drawer).toHaveCount(0, { timeout: 60_000 });

    await expect(page.locator("main h1")).toHaveText(`Desk renamed ${tag}`, { timeout: 60_000 });
    await expect(page.locator('main [role="img"]').first()).toHaveAttribute("data-shape", shape);
    await expect(row, "the Bot list in the window shows the new name").toContainText(
      `Desk renamed ${tag}`,
      { timeout: 30_000 },
    );
    await expect(row, "and the new title").toContainText(`Works at the desk ${tag}`);
    const face = row.locator("xpath=..").locator("[data-shape]").first();
    await expect(face).toHaveAttribute("data-shape", shape);
    const yaml = readFileSync(join(devHermesHome, "profiles", profileName, "profile.yaml"), "utf8");
    expect(yaml, "Hermes keeps the name and the look").toContain(`Desk renamed ${tag}`);
    expect(yaml).toContain(`shape: ${shape}`);

    // The model, a tool family, a skill and a connection (an MCP server) change in the window too.
    const config = () =>
      readFileSync(join(devHermesHome, "profiles", profileName, "config.yaml"), "utf8");
    const pill = page.locator("main section button").first();
    await expect(pill).toContainText(/\S/, { timeout: 60_000 });
    await pill.click();
    await page.locator("dialog[open]").getByRole("radio", { name: "Novogent Fake 2" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0, { timeout: 30_000 });
    await expect
      .poll(config, { message: "Hermes keeps the new model" })
      .toContain("novogent-fake-2");

    await page.goto(new URL(`/bots/${id}/abilities`, stack.web).href);
    const switches = [
      page.locator("li[data-tool='todo'] [role='switch']"),
      page.locator("section[aria-labelledby='skills-title'] [role='switch']").first(),
    ];
    for (const each of switches) {
      await expect(each).toHaveAttribute("aria-checked", "true", { timeout: 60_000 });
      await each.click();
      await expect(each).toHaveAttribute("aria-checked", "false");
      await expect(each).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });
    }
    await page.reload();
    for (const each of switches)
      await expect(each, "Hermes keeps the switch").toHaveAttribute("aria-checked", "false", {
        timeout: 60_000,
      });

    const connection = `desk-connection-${tag}`;
    await page.goto(new URL(`/bots/${id}/connections?add=address`, stack.web).href);
    await page.locator("#connection-address").fill("http://localhost:9/mcp");
    await page.locator("#connection-name").fill(connection);
    await page.locator("#connection-name").press("Enter");
    await expect(page).toHaveURL(new RegExp(`connection=${connection}$`), { timeout: 60_000 });
    await expect.poll(config, { message: "Hermes keeps the connection" }).toContain(connection);
    await page.getByRole("switch").click();
    await expect(page.getByRole("switch")).toHaveAttribute("aria-checked", "false", {
      timeout: 30_000,
    });
    await page.reload();
    await expect(page.getByRole("switch"), "Hermes keeps it off").toHaveAttribute(
      "aria-checked",
      "false",
      { timeout: 60_000 },
    );
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: id }, cookies, 300_000).catch(() => undefined);
  }
});

test("a Bot made in the window from a template or by chat answers its first turns as the Bot it was made to be", async ({
  stack,
  owner,
  launch,
  shellData,
}) => {
  test.setTimeout(480_000);
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const made: string[] = [];
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await expect(page.locator("a[data-roster-link]").first()).toBeVisible({ timeout: 60_000 });
    const composer = page.locator("#composer");
    const replies = page.getByRole("log").locator("article");
    const settled = () =>
      expect(page.getByRole("log").locator('article[aria-busy="true"]')).toHaveCount(0, {
        timeout: 60_000,
      });
    // The fake model quotes the line of the Bot's instructions that holds the word.
    const recall = async (word: string, quoted: string | RegExp) => {
      await settled();
      await composer.fill(`What do you know about ${word}? [[scenario: recall ${word}]]`);
      await composer.press("Enter");
      await expect(replies.filter({ hasText: quoted })).toBeVisible({ timeout: 120_000 });
    };

    await page.goto(new URL("/bots/new?start=researcher", stack.web).href);
    const nameField = page.locator("main form input").first();
    await expect(nameField).not.toHaveValue("", { timeout: 60_000 });
    await nameField.fill(`Wren ${tag}`);
    await page.locator('main button[type="submit"]').click();
    made.push((await createdChat(page, stack, cookies, `wren-${tag}`)).id);
    await recall("disagree", "I remember: - When sources disagree or you are unsure");
    await recall("arxiv", /I remember: .*arxiv/i);

    await page.goto(new URL("/bots/new", stack.web).href);
    await page.locator('main button[name="by-chat"]').click({ timeout: 60_000 });
    const { id } = await createdChat(page, stack, cookies);
    made.push(id);
    await expect(page.locator("[data-setup]"), "it asks what it should do").toBeVisible({
      timeout: 60_000,
    });
    const name = `Lark ${tag}`;
    const word = `ink${tag}`;
    await composer.fill(`Plan my week [[scenario: set-up ${name}|Plans the week|${word}]]`);
    await composer.press("Enter");
    await expect(page.locator('[data-event="setup"]').filter({ hasText: name })).toBeVisible({
      timeout: 120_000,
    });
    const row = page.locator(`a[data-roster-link="${id}"]`).filter({ visible: true }).first();
    await expect(row, "the Bot list in the window shows the name it gave itself").toContainText(
      name,
      { timeout: 60_000 },
    );
    await recall(word, `I remember: You are ${name}. You sign every note with ${word}.`);
  } finally {
    for (const id of made)
      await rpc(stack, "botAdmin/delete", { botId: id }, cookies, 300_000).catch(() => undefined);
  }
});

test("the operating policy in the window: the sidebar opens it, a change that holds sends saves, and the change log undoes it", async ({
  stack,
  owner,
  launch,
  shellData,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const { policy: before } = await policyNow(stack, cookies);
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  try {
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    // The window restores the last test's size once it shows; the rail needs a wide one.
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await openWorkspace(page);
    await page.locator("main a#company-policy").click();
    const form = page.locator("form#policy");
    // The wide page shows one part of the policy at a time.
    await form.locator('[data-group="closed"]').click();
    const topic = form.locator('li#topic-account-health [role="switch"]');
    await expect(topic).toBeEnabled({ timeout: 60_000 });
    await shoot(shell, page, info, "company-policy", "en", { widths: [1280] });
    await topic.click();
    await form.locator('[data-group="safety"]').click();
    const hold = page.locator('#hold-sends [role="switch"]');
    await expect(hold).toHaveAttribute("aria-checked", "true");
    await hold.focus();
    await page.keyboard.press("Space");
    await expect(hold).toHaveAttribute("aria-checked", "false");
    // The wide page saves from beside its title, outside the form.
    const save = page.locator('button[type="submit"][form="policy"]');
    await save.click();
    await expect(save, "the saved policy is the form's new start").toBeDisabled({
      timeout: 60_000,
    });
    expect((await policyNow(stack, cookies)).policy).toMatchObject({ holdSends: false });
    await form.locator('a[href="/settings/changes"]').first().click();
    const changes = page.locator('main li[id^="change-"]');
    await changes.first().locator("button").click();
    await expect(changes.nth(1).locator("button"), "the change is undone").toHaveCount(0, {
      timeout: 60_000,
    });
    expect((await policyNow(stack, cookies)).policy).toEqual(before);
  } finally {
    await restorePolicy(stack, cookies, before);
  }
});

test("a goal and its project are set in the window, the Hub and the week's scorecard show it, and the organization chart reads there", async ({
  stack,
  owner,
  launch,
  shellData,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const title = `Desktop goal ${tag}`;
  const project = `Desktop project ${tag}`;
  let goalId: string | undefined;
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await openWorkspace(page);
    await page.locator("main a#company-goals").click();
    await page.locator('main [data-action="add-goal"]').first().click();
    const sheet = page.locator("dialog[open]");
    await sheet.locator('input[name="title"]').fill(title);
    // English notation in an English window: "1,500" is fifteen hundred.
    await sheet.locator('input[name="target"]').fill("1,500");
    await sheet.locator('input[name="unit"]').fill("customers");
    await sheet.locator('input[name="source"]').fill(`sales/customers-${tag}.md`);
    await sheet.locator('button[type="submit"]').click();
    await expect(sheet).toHaveCount(0, { timeout: 30_000 });
    const state = await rpc(stack, "goals/state", undefined, cookies);
    const goals: unknown[] =
      typeof state === "object" && state !== null && "goals" in state && Array.isArray(state.goals)
        ? state.goals
        : [];
    const saved = goals.find(
      (each): each is { id: string; target: number } =>
        typeof each === "object" && each !== null && "title" in each && each.title === title,
    );
    goalId = saved?.id;
    expect(saved?.target, "the window saved the goal with its target").toBe(1_500);
    const card = page.locator(`#goal-${goalId}`);
    await card.locator('[data-action="add-project"]').click();
    await sheet.locator('input[name="project"]').fill(project);
    await sheet.locator('button[type="submit"]').click();
    await expect(card).toContainText(project, { timeout: 30_000 });
    await shoot(shell, page, info, "company-goals", "en", { widths: [1280] });

    // Company opens on the Hub: the month's spend, where the Bots stand and how the goal is going.
    await openWorkspace(page);
    await expect(page.locator("section#hub-now")).toHaveAttribute("aria-busy", "false", {
      timeout: 60_000,
    });
    await expect(page.locator("a#company-spend")).toBeVisible();
    const going = page.locator(`section#hub-going a[data-goal="${goalId}"]`);
    await expect(going).toContainText(title, { timeout: 30_000 });
    await expect(going).toContainText("1,500");
    await shoot(shell, page, info, "company-hub", "en", { widths: [1280] });
    await going.click();
    await expect(page.locator(`#goal-${goalId}`)).toBeVisible({ timeout: 30_000 });

    await openWorkspace(page);
    await page.locator("main a#company-organization").click();
    await expect(page.locator('#organization-chart [data-member^="person:"]').first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      page.locator(`#organization-chart [data-member="bot:${fixtures.ada}"]`),
    ).toBeVisible();
    await shoot(shell, page, info, "company-organization", "en", { widths: [1280] });

    // Reports: who writes the reviews, and this week's scorecard with the goal at the top.
    await openWorkspace(page);
    await page.locator("main a#company-reports").click();
    await expect(selectNamed(page, "review-bot")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(`#scorecard-line-${goalId}`)).toBeVisible({ timeout: 30_000 });
    await shoot(shell, page, info, "company-scorecard", "en", { widths: [1280] });
  } finally {
    if (goalId) await rpc(stack, "goals/archive", { id: goalId }, cookies).catch(() => undefined);
  }
});

test("a card opened for a Bot moves on the Board in the window as the Bot works it, without a reload", async ({
  stack,
  owner,
  launch,
  shellData,
}, info) => {
  const cookies = (await owner.session()).cookies;
  let id: string | undefined;
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await page.locator('[data-rail] a[href="/board"]').click();
    await expect(page.locator("#board, #board-empty").first()).toBeVisible({ timeout: 60_000 });

    const created: unknown = await rpc(
      stack,
      "board/create",
      {
        title: `Desktop card ${Date.now().toString(36)}`,
        body: "Write two lines for the launch post.",
        botId: fixtures.bora,
        goalMode: false,
      },
      cookies,
      60_000,
    );
    if (typeof created !== "object" || created === null || !("id" in created))
      throw new Error("board/create answered no card");
    id = String(created.id);
    const tile = (status: string) =>
      page.locator(`#board section[data-column="${status}"] [id="card-${id}"]`);
    await expect(tile("running"), "the Bot picked the card up").toBeVisible({ timeout: 90_000 });
    await expect(tile("done"), "the Bot finished the card").toBeVisible({ timeout: 90_000 });
    await shoot(shell, page, info, "board-done", "en", { widths: [1280] });
    await tile("done").click();
    await expect(page.locator("#card-standing [data-status]")).toHaveAttribute(
      "data-status",
      "done",
      { timeout: 30_000 },
    );
  } finally {
    if (id) await rpc(stack, "board/move", { id, to: "archived" }, cookies).catch(() => undefined);
  }
});

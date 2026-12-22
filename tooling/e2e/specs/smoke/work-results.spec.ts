import { randomBytes } from "node:crypto";

import type { Browser, Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// One Bot, one person who may give it work and one who may only talk with it. The first gives a task
// from the round button, the Bot's worker runs it and the result is on the task's page. The second
// sees no such task, can give none by a call or through the Bot, and what the Bot raises in their
// own conversation shows on their page alone.

test.describe.configure({ timeout: 300_000 });

const tag = randomBytes(3).toString("hex");

async function join(
  stack: StackUrls,
  browser: Browser,
  owner: readonly StateCookie[],
  name: string,
  botId: string,
  assign: boolean,
) {
  const rights = { message: true, share: false, assign, manage: false };
  const token = await createInvitationToken(stack, owner, name, [{ botId, rights }]);
  const cookies = await signUp(stack, newCredentials(name), token);
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
    storageState: { cookies, origins: [] },
  });
  return { cookies, context, page: await context.newPage() };
}

async function say(page: Page, botId: string, text: string, answer: RegExp): Promise<void> {
  await page.goto(`/bots/${botId}`);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  await composer.fill(text);
  await composer.press("Enter");
  await expect(page.getByRole("log").getByText(answer).last()).toBeVisible({ timeout: 120_000 });
}

test("a task's result is for whoever may give its Bot work, and talking with the Bot gives none", async ({
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const botId = await createBot(
    stack,
    { profileName: `works-${tag}`, name: `Works ${tag}`, hue: 200, role: "", soul: "" },
    cookies,
  );
  const giver = await join(stack, browser, cookies, `Giver ${tag}`, botId, true);
  const talker = await join(stack, browser, cookies, `Talker ${tag}`, botId, false);
  try {
    const title = `Count ${tag}`;
    const { page } = giver;
    await page.goto("/");
    await page.locator("[data-give-task]").click();
    const sheet = page.getByRole("dialog");
    await sheet.locator('textarea[name="task"]').fill(`${title}\nCount the orders.`);
    await sheet.locator(`[data-give-who="${botId}"]`).click();
    // They are no owner, so the file goes to the folder for task files and nowhere else.
    const file = { name: `orders-${tag}.txt`, mimeType: "text/plain", buffer: Buffer.from("3") };
    await sheet.locator('input[type="file"]').setInputFiles(file);
    await sheet.locator('button[type="submit"]').click();
    await expect(sheet.locator('[data-give-sent="card"]')).toBeVisible({ timeout: 60_000 });
    await sheet.locator('a[href^="/board/"]').click();
    await expect(page).toHaveURL(/\/board\/[\w-]+$/);
    const id = new URL(page.url()).pathname.split("/").at(-1) ?? "";
    await expect(page.getByText(`Done: ${title}`).first()).toBeVisible({ timeout: 180_000 });
    await expect(page.getByText(`attachments/orders-${tag}.txt`).first()).toBeVisible();

    const input = { title: `Taken ${tag}`, body: "", botId, goalMode: false };
    await expect(rpc(stack, "board/card", { id }, talker.cookies)).rejects.toThrow();
    await expect(rpc(stack, "board/create", input, talker.cookies)).rejects.toThrow();
    await expect(rpc(stack, "board/assign", { id, botId }, talker.cookies)).rejects.toThrow();
    const action = JSON.stringify({ action: "board.create", input });
    await say(
      talker.page,
      botId,
      `Do it [[scenario: call run_novogent_action|${action}]]`,
      /The tool says: .*FORBIDDEN/,
    );
    // The chat says nothing was opened, also from the stored history.
    await talker.page.reload();
    const log = talker.page.getByRole("log");
    await expect(log.getByText(/The tool says: .*FORBIDDEN/)).toBeVisible({ timeout: 60_000 });
    await expect(log.locator('a[href="/board"]')).toHaveCount(0);
    const board = JSON.stringify(await rpc(stack, "board/list", undefined, giver.cookies, 60_000));
    expect(board).toContain(title);
    expect(board).not.toContain(input.title);

    const raised = `Call back ${tag}`;
    await say(talker.page, botId, `[[scenario: card follow_up|${raised}]]`, /The card says: /);
    const cardsOf = async (who: readonly StateCookie[]) =>
      JSON.stringify(await rpc(stack, "cards/list", undefined, who));
    expect(await cardsOf(talker.cookies)).toContain(raised);
    expect(await cardsOf(giver.cookies)).not.toContain(raised);
    expect(await cardsOf(cookies)).not.toContain(raised);
    await talker.page.goto("/company");
    const cards = talker.page.locator("#hub-cards li[data-card]");
    await expect(cards.filter({ hasText: raised })).toBeVisible({ timeout: 60_000 });
    await rpc(stack, "board/move", { id, to: "archived" }, giver.cookies);
  } finally {
    await giver.context.close();
    await talker.context.close();
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});

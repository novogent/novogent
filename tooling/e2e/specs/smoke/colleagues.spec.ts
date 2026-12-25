import { randomBytes } from "node:crypto";

import {
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

// The owner asks three colleagues for something by a day. One hands it to a Bot and sends what they
// choose of its reply, one answers without a Bot, one declines. The owner then finds all three on
// one page, and nothing of the first one's chat before they sent it.

const fixtures = useDevelopmentBots();

test.describe.configure({ timeout: 240_000 });
test.use({ actionTimeout: 30_000 });

const tag = randomBytes(3).toString("hex");
const TITLE = `Figures ${tag}`;

test("two colleagues answer, one declines, and the owner reads all three", async ({
  page,
  browser,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const join = async (name: string) => {
    const token = await createInvitationToken(stack, cookies, name, [
      {
        botId: fixtures.ada,
        rights: { message: true, share: false, assign: false, manage: false },
      },
    ]);
    const session: StateCookie[] = await signUp(stack, newCredentials(`${name} ${tag}`), token);
    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      viewport: { width: 390, height: 844 },
      storageState: { cookies: session, origins: [] },
    });
    return { name: `${name} ${tag}`, context, page: await context.newPage() };
  };
  const mate = await join("Mate");
  const writer = await join("Writer");
  const refuser = await join("Refuser");
  const people = [mate, writer, refuser];
  let id = "";
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/waiting");
    await page.locator("#for-you-ask-colleagues").click();
    await expect(page).toHaveURL(/\/colleagues$/);
    await page.locator('[data-action="ask-colleagues"]').click();
    const sheet = page.locator("dialog[open]");
    for (const { name } of people) await sheet.locator("label").filter({ hasText: name }).click();
    await sheet.locator('[name="request-title"]').fill(TITLE);
    await sheet.locator('[name="request-prompt"]').fill("Write the figures as one line.");
    await sheet.locator('[data-action="send-request"]').click();
    await expect(page).toHaveURL(/\/colleagues\?open=/);
    id = new URL(page.url()).searchParams.get("open") ?? "";
    const sent = page.locator(`[data-sent-request="${id}"]`);
    await expect(sent.locator('[data-state="waiting"]')).toHaveCount(3);

    const card = (at: (typeof people)[number]) => at.page.locator(`[data-request="${id}"]`);
    await mate.page.goto("/waiting");
    await expect(card(mate)).toContainText(TITLE);
    await card(mate).locator('[data-action="accept-request"]').click();
    await mate.page.locator('dialog[open] [data-action="start-request"]').click();
    await expect(card(mate)).toHaveAttribute("data-state", "accepted", { timeout: 60_000 });
    await expect(sent.locator('[data-state="accepted"]')).toHaveCount(1);
    await card(mate).locator('[data-action="answer-request"]').click();
    const answer = mate.page.locator('dialog[open] [name="request-answer"]');
    await expect(answer).not.toHaveValue("", { timeout: 90_000 });
    await answer.fill("120 orders");
    await mate.page.locator('dialog[open] [data-action="send-answer"]').click();
    await expect(card(mate)).toHaveCount(0);

    await writer.page.goto("/waiting");
    await card(writer).locator('[data-action="answer-request"]').click();
    await writer.page.locator('dialog[open] [name="request-answer"]').fill("80 orders");
    await writer.page.locator('dialog[open] [data-action="send-answer"]').click();
    await expect(card(writer)).toHaveCount(0);

    await refuser.page.goto("/waiting");
    await card(refuser).locator('[data-action="decline-request"]').click();
    await refuser.page.locator('dialog[open] [name="decline-word"]').fill("No sales here");
    await refuser.page.locator('dialog[open] [data-action="confirm-decline"]').click();
    await expect(card(refuser)).toHaveCount(0);

    await expect(sent.locator('[data-state="answered"]')).toHaveCount(2);
    await expect(sent).toContainText("120 orders");
    await expect(sent).toContainText("80 orders");
    await expect(sent.locator('[data-state="declined"]')).toContainText("No sales here");
    await capture("colleagues-answered", async (each) => {
      await each.goto(`/colleagues?open=${id}`);
      await expect(each.locator(`[data-sent-request="${id}"]`)).toContainText("120 orders");
    });
  } finally {
    if (id) await rpc(stack, "colleagues/withdraw", { id }, cookies).catch(() => undefined);
    for (const { context } of people) await context.close();
  }
});

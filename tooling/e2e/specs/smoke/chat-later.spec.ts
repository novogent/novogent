import { randomBytes } from "node:crypto";

import { createBot, rpc } from "../../src/account.ts";
import { expectWritten } from "../../src/chat.ts";
import { expect, test } from "../../src/test.ts";

// A message a person writes now and has sent later: it waits over the message box, changes there,
// comes back when it is taken back, and arrives as an ordinary message once it goes.

const tag = randomBytes(3).toString("hex");
let botId: string;

test.describe.configure({ timeout: 600_000 });

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  botId = await createBot(
    stack,
    { profileName: `later-${tag}`, name: `Later ${tag}`, hue: 120, role: "", soul: "" },
    cookies,
  );
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
});

test("a message set for later waits with its file, changes, and is sent as it stands", async ({
  page,
}) => {
  await page.goto(`/bots/${botId}`);
  const words = `Send the offer ${tag}`;
  const box = page.locator("#composer");
  await box.fill(words, { timeout: 60_000 });
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: `offer-${tag}.txt`,
      mimeType: "text/plain",
      buffer: Buffer.from("Two pages"),
    });
  await expect(page.locator('form [role="status"]')).toHaveCount(0, { timeout: 60_000 });
  await page.locator("#chat-send-menu").click();
  await page.locator('[data-send-later="tomorrow"]').click();

  const waiting = page.locator('[data-later] [data-state="waiting"]');
  await expect(waiting).toContainText(words, { timeout: 60_000 });
  await expectWritten(box, "");
  await expect(page.locator('[data-role="user"]', { hasText: words })).toHaveCount(0);

  const menu = waiting.locator('[data-action="later-menu"]');
  await menu.click();
  await page.locator('[data-action="later-edit"]').click();
  const changed = `${words} to Ela`;
  await page.locator("form textarea").fill(changed);
  await page.locator('[data-action="save-later-edit"]').click();
  await expect(waiting).toContainText(changed);

  await menu.click();
  await page.locator('[data-action="later-take-back"]').click();
  await expect(waiting).toHaveCount(0);
  await page.locator('[data-sonner-toast][data-front="true"] [data-button]').click();
  await expect(waiting).toContainText(changed);

  await menu.click();
  await page.locator('[data-action="later-now"]').click();
  await expect(page.locator('[data-role="user"]', { hasText: changed }).last()).toBeVisible({
    timeout: 120_000,
  });
  await expect(waiting).toHaveCount(0);
});

test("a command is not kept for later and stays in the box", async ({ page }) => {
  await page.goto(`/bots/${botId}`);
  const box = page.locator("#composer");
  await box.fill("/goal ship it", { timeout: 60_000 });
  await page.locator("#chat-send-menu").click();
  await page.locator('[data-send-later="tomorrow"]').click();
  await expectWritten(box, "/goal ship it");
  await expect(page.locator("[data-later]")).toHaveCount(0);
  await box.fill("");
});

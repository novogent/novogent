import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { settleChat } from "../../src/chat.ts";
import { expect, test } from "../../src/test.ts";

// Views (ADR-025) on the development Hermes with the fake model, which answers with the words it
// was sent: a view registered through the API draws a reply's data in a closed frame, data that
// misses the view's schema shows an empty card, the Views page draws the view on its sample, and
// removing it there leaves the reply already drawn as it was. Elements are found by id and data
// attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const BOT = "bora";
const NAME = `smoke-clicks-${randomBytes(3).toString("hex")}`;
const log = (page: Page) => page.getByRole("log");

const view = {
  name: NAME,
  title: "Clicks",
  use: "Clicks of a campaign, as one figure",
  template: `<div class="ng-card"><span class="ng-label">Clicks</span><span id="clicks" class="ng-figure"></span></div>
<script>document.getElementById("clicks").textContent=novogent.format.number(novogent.data.clicks)</script>`,
  schema: { type: "object", properties: { clicks: { type: "number" } }, required: ["clicks"] },
  sample: { clicks: 1200 },
};

test("a reply draws its data with a registered view, which the Views page shows and removes", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  await rpc(stack, "views/save", view, cookies);

  await settleChat(page, BOT);
  const asked = `view ${NAME}`;
  await page
    .locator("#composer")
    .fill(
      `${asked}\n\n\`\`\`view ${NAME}\n{"clicks": 4321}\n\`\`\`\n\n\`\`\`view ${NAME}\n{"clicks": "many"}\n\`\`\``,
    );
  await page.locator("#composer").press("Enter");
  const reply = log(page).locator("article", { hasText: `Fake reply: ${asked}` });
  await expect(reply).toBeVisible({ timeout: 60_000 });
  const drawn = reply.locator(`[data-view="${NAME}"] iframe`);
  await expect(drawn).toBeVisible({ timeout: 30_000 });
  await expect(drawn.contentFrame().locator("#clicks")).toHaveText(/^4.?321$/);
  await expect(reply.locator("[data-view-unread]"), "data that misses the schema").toHaveCount(1);

  await page.goto("/company");
  await page.locator("a#company-views").click();
  await expect(page).toHaveURL(/\/company\/views$/);
  const row = page.locator(`[data-view-row="${NAME}"]`);
  await expect(row).toBeVisible({ timeout: 60_000 });
  await row.click();
  await expect(page).toHaveURL(new RegExp(`view=${NAME}`));
  const sample = page.locator(`[data-view="${NAME}"] iframe`);
  await expect(sample.contentFrame().locator("#clicks")).toHaveText(/^1.?200$/, {
    timeout: 30_000,
  });
  await capture("views-list", async (each) => {
    await each.goto("/company/views");
    await expect(each.locator(`[data-view-row="${NAME}"]`)).toBeVisible({ timeout: 60_000 });
  });
  await capture("views-open", async (each) => {
    await each.goto(`/company/views?view=${NAME}`);
    await expect(
      each.locator(`[data-view="${NAME}"] iframe`).contentFrame().locator("#clicks"),
    ).toBeVisible({ timeout: 60_000 });
  });

  await page.locator('[data-action="remove-view"]').first().click();
  await expect(row).toHaveCount(0, { timeout: 30_000 });
  const listed = (await rpc(stack, "views/list", undefined, cookies)) as { name: string }[];
  expect(listed.map((each) => each.name)).not.toContain(NAME);

  // The reply was written while the view stood, so it keeps drawing it.
  await settleChat(page, BOT);
  const again = log(page).locator("article", { hasText: `Fake reply: ${asked}` });
  await expect(
    again.locator(`[data-view="${NAME}"] iframe`).contentFrame().locator("#clicks"),
  ).toHaveText(/^4.?321$/, { timeout: 30_000 });
});

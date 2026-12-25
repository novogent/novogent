import type { Page } from "@playwright/test";

import { expectWritten } from "../../src/chat.ts";
import { rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { expect, test } from "../../src/test.ts";

// Setup as the run's owner, on the stack's scratch installation: Settings leads to the list of what
// the installation has and still needs, every item a row, and the one action that asks the main
// Bot to finish setup opens its chat with the message waiting in the composer, unsent. Elements
// are found by id, never by translated text.

const ACT = { timeout: 30_000 };

async function open(page: Page): Promise<void> {
  await page.goto("/settings/setup");
  await expect(page.locator("#readiness-list")).toBeVisible({ timeout: 60_000 });
}

test("Settings leads the owner to setup, whose list asks the main Bot to finish it", async ({
  page,
  capture,
  stack,
  owner,
}, info) => {
  // The specs before this one share its company, and one may have left the setup running.
  const { cookies } = await owner.session();
  await rpc(stack, "setup/closeOnboarding", undefined, cookies);

  await page.goto("/settings");
  await page.locator('a[href="/settings/setup"]').click(ACT);
  await expect(page.locator("#readiness-list")).toBeVisible({ timeout: 60_000 });

  const readiness = (await rpc(stack, "setup/readiness", undefined, cookies)) as {
    main: { id: string } | null;
    items: { id: string; optional: boolean; state: string }[];
  };
  for (const item of readiness.items) {
    await expect(page.locator(`#readiness-${item.id}`)).toBeVisible(ACT);
    if (item.optional) expect(item.state, item.id).not.toBe("missing");
  }

  // The owner starts the setup with the main Bot, whose chat opens with the message unsent, and
  // closes it again, so the smoke company's main Bot goes on without its note.
  await page.locator("#onboarding-start").click(ACT);
  await expectWritten(page.locator("#composer"), /\S/, { timeout: 60_000 });
  await open(page);
  const progress = page.locator("#onboarding-progress");
  await expect(progress).toHaveAttribute("data-status", "running", ACT);
  await expect(
    page.locator("#onboarding-firstWork, #onboarding-preferences").first(),
    "a piece of work comes before the settings",
  ).toHaveAttribute("id", "onboarding-firstWork", ACT);
  await capture("readiness-list", open);

  // A chat with nothing in it offers three pieces of work; one pressed waits in the box unsent.
  const botId = readiness.main?.id;
  const topic = (await rpc(stack, "topics/create", { botId }, cookies)) as { id: string };
  try {
    await page.goto(`/bots/${botId}?topic=${topic.id}`);
    const ways = page.locator("[data-starters] button");
    await expect(ways).toHaveCount(3, { timeout: 60_000 });
    await ways.first().click(ACT);
    await expectWritten(page.locator("#composer"), /:$/, ACT);
    await page.locator("#composer").fill("", ACT);
  } finally {
    await rpc(stack, "topics/archive", { botId, topic: topic.id, archived: true }, cookies);
  }
  await open(page);
  await progress.locator('button[name="close-onboarding"]').click(ACT);
  await expect(progress).toHaveAttribute("data-status", "closed", ACT);

  const ask = page.locator("#readiness-ask");
  await expect(ask).toHaveAttribute("href", new RegExp(`^/bots/${readiness.main?.id}\\?text=`));
  await ask.click(ACT);
  await expectWritten(page.locator("#composer"), /\S/, { timeout: 60_000 });
  await expect(page).not.toHaveURL(/[?&]text=/);
  unreached(info, "readiness-all-set", "the scratch installation has no phone and no backup run");
});

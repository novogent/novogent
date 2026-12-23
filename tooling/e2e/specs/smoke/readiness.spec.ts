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
  await page.goto("/settings");
  await page.locator('a[href="/settings/setup"]').click(ACT);
  await expect(page.locator("#readiness-list")).toBeVisible({ timeout: 60_000 });

  const { cookies } = await owner.session();
  const readiness = (await rpc(stack, "setup/readiness", undefined, cookies)) as {
    main: { id: string } | null;
    items: { id: string; optional: boolean; state: string }[];
  };
  for (const item of readiness.items) {
    await expect(page.locator(`#readiness-${item.id}`)).toBeVisible(ACT);
    if (item.optional) expect(item.state, item.id).not.toBe("missing");
  }
  await capture("readiness-list", open);

  const ask = page.locator("#readiness-ask");
  await expect(ask).toHaveAttribute("href", new RegExp(`^/bots/${readiness.main?.id}\\?text=`));
  await ask.click(ACT);
  await expectWritten(page.locator("#composer"), /\S/, { timeout: 60_000 });
  await expect(page).not.toHaveURL(/[?&]text=/);
  unreached(info, "readiness-all-set", "the scratch installation has no phone and no backup run");
});

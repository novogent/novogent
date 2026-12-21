import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { settleChat } from "../../src/chat.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Side notes in bora's Bot Chat of the development Hermes: the owner turns them on in Settings,
// a longer turn ("[[scenario: steps]]", four steps) ends, and the lookout's check, a side question
// the fake model answers with a fixed heads-up (scripts/dev/fake-model.mjs), shows in the chat
// tray. The owner opens it to the explanation it came with, has that rewritten in more detail, and
// quotes it in the message box to ask the Bot about it.

const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");
const noteChip = (page: Page) => page.locator('[data-tray-part="note"]');
const panel = (page: Page) => page.locator("[data-lookout-panel]");

test("a longer turn leaves a side note that opens, explains and is quoted to the Bot", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  try {
    await page.goto("/settings/profile");
    const on = page.locator("#settings-lookout").getByRole("switch");
    await expect(on).toHaveAttribute("aria-checked", "false", { timeout: 30_000 });
    await on.focus();
    await page.keyboard.press("Space");
    await expect(on).toHaveAttribute("aria-checked", "true");

    await settleChat(page, fixtures.bora);
    await composer(page).fill("Tidy the notes for the review [[scenario: steps]]");
    await composer(page).press("Enter");
    await expect(noteChip(page)).toBeVisible({ timeout: 90_000 });
    await expect(noteChip(page)).toHaveAttribute("data-lookout-tag", "heads_up");
    await expect(noteChip(page)).toContainText("earlier version is gone");

    await capture("lookout-note", async (each) => {
      await each.goto(`/bots/${fixtures.bora}`);
      await noteChip(each).click({ timeout: 60_000 });
      await expect(panel(each)).toContainText("earlier version is gone");
    });

    await noteChip(page).click();
    // The check wrote the explanation with the note, so opening it asks the model nothing.
    await panel(page).locator('[data-lookout="more"]').click();
    await expect(panel(page).getByRole("heading")).toHaveText("The earlier draft was replaced", {
      timeout: 2_000,
    });
    await expect(panel(page).getByRole("status")).toHaveCount(0);
    await panel(page).locator('[data-lookout="detail"]').click();
    await expect(panel(page).getByRole("heading")).toHaveText("The draft file was written over", {
      timeout: 60_000,
    });

    await capture("lookout-explained", async (each) => {
      await each.goto(`/bots/${fixtures.bora}`);
      await noteChip(each).click({ timeout: 60_000 });
      await expect(panel(each).getByRole("heading")).toHaveText("The draft file was written over");
    });

    // The note goes into an empty message box only, as a quote the person writes under.
    await composer(page).fill("Half a thought");
    await panel(page).locator('[data-lookout="ask"]').click();
    await expect(panel(page).getByRole("alert")).toBeVisible();
    await composer(page).fill("");
    await panel(page).locator('[data-lookout="ask"]').click();
    await expect(composer(page)).toHaveValue(
      /\n> \*\*[^*\n]+\*\* · The Bot saved the new draft over the old file[^\n]*\n>\n> \*\*The draft file was written over\*\*\n/,
    );
    await expect(composer(page)).toBeFocused();
    await expect(noteChip(page)).toHaveCount(0);
    await page.keyboard.type("Can you bring the old draft back?");
    await composer(page).press("Enter");
    await expect(composer(page)).toHaveValue("");
    await expect(noteChip(page)).toHaveCount(0);
    // Once the stored history holds the message, it shows the quote apart from the words.
    const sent = log(page)
      .locator('[data-role="user"]:not([data-pending])')
      .filter({ hasText: "Can you bring the old draft back?" })
      .last();
    await expect(sent.locator("[data-carried-note]")).toContainText(
      "The draft file was written over",
      { timeout: 60_000 },
    );
    await expect(sent).not.toContainText("[Novogent note");
  } finally {
    await rpc(stack, "settings/setAppearance", { lookout: false }, cookies);
  }
});

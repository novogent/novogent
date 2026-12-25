import type { Page } from "@playwright/test";

import { scriptLiveStream } from "../../src/live-socket.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A reply a backup model writes says so, while it is written and once it ended. The switch is
// answered at the network level: the development Hermes has one model, so none can stand in.

const backup = { model: "novogent-fake-2", usual: "novogent-fake-1", reason: "limit" };
const words = "The figures are in.";

async function open(page: Page, ended: boolean) {
  await scriptLiveStream(page, "bots.events", () => [
    { type: "sync", running: true },
    { type: "turn.start", at: Date.now() },
    { type: "backup", ...backup },
    { type: "text", text: words },
    ...(ended ? [{ type: "turn.end", status: "complete", text: words, backup }] : []),
  ]);
  await page.goto(`/bots/${fixtures.ada}`);
}

const line = (page: Page, state: "live" | "done") => page.locator(`[data-backup="${state}"]`);

test("a reply names the backup model that writes it, and opens the model picker", async ({
  page,
  context,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, false);
  await expect(line(page, "live")).toContainText("Novogent Fake 2", { timeout: 60_000 });

  const ended = await context.newPage();
  await ended.setViewportSize({ width: 390, height: 844 });
  await open(ended, true);
  await expect(line(ended, "done")).toContainText("Novogent Fake 1", { timeout: 60_000 });
  await capture("chat-backup", async (each) => {
    await open(each, true);
    await expect(line(each, "done")).toBeVisible({ timeout: 60_000 });
  });
  await line(ended, "done").click();
  await expect(ended.getByRole("dialog")).toBeVisible();
});

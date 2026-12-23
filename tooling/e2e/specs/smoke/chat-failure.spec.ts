import type { Page } from "@playwright/test";

import { scriptLiveStream } from "../../src/live-socket.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A failed reply offers what fits its cause. The fake model always answers, so the chat's live
// events are answered at the network level with the cause Hermes would name.

const failed = (failure: object | undefined) => [
  { type: "sync", running: false },
  { type: "turn.start", at: Date.now() },
  {
    type: "turn.end",
    status: "error",
    text: "",
    error: "HTTP 400: the provider's own words",
    ...(failure ? { failure } : {}),
  },
];

async function open(page: Page, failure: object | undefined) {
  await scriptLiveStream(page, "bots.events", () => failed(failure));
  await page.goto(`/bots/${fixtures.ada}`);
}

const card = (page: Page, cause: string) => page.locator(`main [data-failure="${cause}"]`);

test("a chat too long for the model is summarized from its failed reply", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(/\/rpc\/bots\/summarize/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ json: { summarized: true } }),
    }),
  );
  const cause = { layer: "provider", code: "context_overflow" };
  await open(page, cause);
  const shown = card(page, "summarize");
  await expect(shown).toBeVisible({ timeout: 60_000 });
  await capture("chat-failure", async (each) => {
    await open(each, cause);
    await expect(card(each, "summarize")).toBeVisible({ timeout: 60_000 });
  });
  await shown.locator('[data-action="summarize"]').click();
  await expect(shown.getByRole("status")).toBeVisible();
  await expect(shown.locator('[data-action="summarize"]')).toHaveCount(0);
});

test("a refused key leads an owner to the accounts, and an unknown cause keeps the plain card", async ({
  page,
  context,
}) => {
  await open(page, { layer: "auth", code: "auth", service: "OpenRouter", signsIn: false });
  const shown = card(page, "changeKey");
  await expect(shown).toContainText("OpenRouter", { timeout: 60_000 });
  await expect(shown.locator('a[data-action="fix"]')).toHaveAttribute("href", "/settings/models");
  await expect(shown.locator('[data-action="switch-model"]')).toBeVisible();

  const other = await context.newPage();
  await open(other, { layer: "provider", code: "a_later_cause" });
  const plain = card(other, "unknown");
  await expect(plain).toContainText("the provider's own words", { timeout: 60_000 });
  await expect(plain.locator('[data-action="fix"], [data-action="switch-model"]')).toHaveCount(0);
});

import type { Page } from "@playwright/test";

import { scriptLiveStream } from "../../src/live-socket.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A reply that stopped halfway says how it goes on, with what the person may do about it. The wait
// is answered at the network level: the development model has no usage limit to reach.

const HOUR = 60 * 60_000;
const failure = { layer: "provider", code: "rate_limit", service: "Example" };

async function open(page: Page, state: "waiting" | "offered" | "gaveUp", until?: number) {
  await scriptLiveStream(page, "bots.events", () => [
    { type: "sync", running: true },
    { type: "turn.start", at: Date.now() },
    { type: "turn.end", status: "error", text: "", failure },
    {
      type: "carry",
      carry: {
        id: "stopped-1",
        reason: "limit",
        state,
        by: "person:somebody",
        ...(until ? { until } : {}),
      },
    },
  ]);
  await page.goto(`/bots/${fixtures.ada}`);
}

const card = (page: Page) => page.locator("[data-carry]");
const action = (page: Page, name: string) => card(page).locator(`[data-action="${name}"]`);

test("a reply a limit stopped shows when it goes on, and the model can be changed instead", async ({
  page,
  context,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "waiting", Date.now() + HOUR);
  await expect(card(page)).toHaveAttribute("data-carry", "waiting", { timeout: 60_000 });
  await expect(action(page, "end")).toBeVisible();
  await expect(action(page, "go-on")).toHaveCount(0);
  await capture("chat-carry-on", async (each) => {
    await open(each, "waiting", Date.now() + HOUR);
    await expect(card(each)).toBeVisible({ timeout: 60_000 });
  });

  const later = await context.newPage();
  await later.setViewportSize({ width: 390, height: 844 });
  await open(later, "offered", Date.now() + 48 * HOUR);
  await expect(action(later, "go-on")).toBeVisible({ timeout: 60_000 });
  await action(later, "other-model").click();
  await expect(later.getByRole("dialog")).toBeVisible();
});

test("the notice names a routine that waits for the same limit, whose run can be left out", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const until = Date.now() + HOUR;
  let skip = false;
  await page.route(/\/rpc\/routines\/list/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        json: {
          routines: [
            {
              id: "stock",
              botId: fixtures.ada,
              name: "Stock check",
              instruction: "Look at the stock",
              schedule: { kind: "every", minutes: 120 },
              scheduleText: "every 120m",
              timezone: null,
              status: "on",
              running: false,
              nextRunAt: null,
              lastRun: null,
              failing: null,
              delivery: { chat: false, channels: [] },
              result: "card",
              reportsTo: null,
              report: null,
              check: null,
              waits: {
                cause: "limit",
                name: "",
                since: Date.now(),
                until,
                dueAt: until - HOUR / 2,
                skip,
                times: null,
                reason: null,
              },
              watch: null,
              onlyAfterChanges: false,
              ifMissed: "run",
              remembers: false,
              startsFrom: null,
              createdAt: null,
              review: null,
              model: null,
              thinking: "auto",
            },
          ],
          offline: [],
          scheduler: { running: true },
        },
      }),
    }),
  );
  await page.route(/\/rpc\/routines\/skipWaiting/, (route) => {
    skip = true;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ json: { saved: true } }),
    });
  });
  await open(page, "waiting", until);
  const waiting = page.locator("[data-limited-routines]");
  await expect(waiting).toContainText("Stock check", { timeout: 60_000 });
  await waiting.locator('[data-action="skip-run"]').click();
  await expect(waiting.locator('[data-action="keep-run"]')).toBeVisible();
});

test("a reply a restart cut off after an outward step names the step and waits for a yes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await scriptLiveStream(page, "bots.events", () => [
    { type: "sync", running: false },
    {
      type: "carry",
      carry: {
        id: "stopped-1",
        reason: "restart",
        state: "uncertain",
        by: "person:somebody",
        step: { tool: "send_message" },
      },
    },
  ]);
  await page.goto(`/bots/${fixtures.ada}`);
  await expect(card(page)).toHaveAttribute("data-carry", "uncertain", { timeout: 60_000 });
  await expect(action(page, "go-on")).toBeVisible();
  await expect(action(page, "other-model")).toHaveCount(0);
});

import { randomBytes } from "node:crypto";

import { rpc } from "../../src/account.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// What a routine is worth: on its page a person marks it as needed and says how long its job takes
// by hand; the opened result of a run then counts as time saved. "Worth a look" itself needs weeks
// of runs, which this stack does not have, so the usage page is checked to leave it out. Elements
// are found by id, name and data attributes, never by translated text. That a report nobody reads
// slows takes days too, so its wait is put into the list's real answer.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
let routineId: string | undefined;

test.afterAll(async ({ stack, owner }) => {
  if (!routineId) return;
  const { cookies } = await owner.session();
  await rpc(stack, "routines/remove", { botId: fixtures.bora, routineId }, cookies);
});

test("a person marks a routine as needed and sees the time its opened results saved", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const made = (await rpc(
    stack,
    "routines/create",
    {
      botId: fixtures.bora,
      name: `Smoke worth ${tag}`,
      when: { kind: "time", hour: 4, minute: 25, days: [2, 4] },
      timezone: "Europe/Istanbul",
      from: { kind: "own", instruction: "Say hello in one line." },
    },
    cookies,
    60_000,
  )) as { id: string };
  routineId = made.id;
  const at = { botId: fixtures.bora, routineId };
  const worth = async () =>
    (await rpc(stack, "routines/worth", at, cookies)) as {
      needed: boolean;
      byHandMinutes: number | null;
      opened: number;
    };
  await rpc(stack, "routines/opened", { ...at, runId: `smoke-${tag}` }, cookies);

  const open = async (each: typeof page) => {
    await each.goto(`/bots/${fixtures.bora}/routines/${made.id}`);
    await each.locator("details:has([data-routine-worth]) > summary").click();
    await expect(each.locator("[data-routine-worth]")).toBeVisible({ timeout: 60_000 });
  };
  await open(page);
  const section = page.locator("[data-routine-worth]");
  await section.getByRole("switch").click();
  await expect.poll(async () => (await worth()).needed).toBe(true);
  const minutes = section.locator('input[name="by-hand"]');
  await minutes.fill("0");
  await expect(minutes).toHaveAttribute("aria-invalid", "true");
  await minutes.fill("45");
  await minutes.press("Enter");
  await expect.poll(worth).toEqual({ needed: true, byHandMinutes: 45, opened: 1 });
  await expect(section).toContainText("45");
  await capture("routine-worth", open);

  let slowed = true;
  const answerSlowed = (each: typeof page) =>
    each.route(/\/rpc\/routines\/(?:list|all)(?:\?|$)/, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { json: { routines: { id: string }[] } };
      if (slowed)
        body.json.routines = body.json.routines.map((routine) =>
          routine.id === made.id
            ? {
                ...routine,
                nextRunAt: null,
                waits: {
                  cause: "unread",
                  name: "",
                  since: Date.UTC(2026, 11, 3, 9),
                  until: Date.now() + 86_400_000,
                  dueAt: Date.now() + 86_400_000,
                  skip: true,
                  times: null,
                  reason: null,
                },
              }
            : routine,
        );
      await route.fulfill({ response, json: body });
    });
  await answerSlowed(page);
  const slow = async (each: typeof page) => {
    // A capture opens a page of its own, which needs the same answer.
    if (each !== page) await answerSlowed(each);
    await each.goto(`/bots/${fixtures.bora}/routines/${made.id}`);
    await expect(each.locator('div[data-waits="unread"]')).toBeVisible({ timeout: 60_000 });
  };
  await slow(page);
  await capture("routine-unread", slow);
  await slow(page);
  const turnedOn = page.waitForResponse(/\/rpc\/routines\/setOn/);
  slowed = false;
  await page.locator('[data-action="run-as-before"]').click();
  expect((await turnedOn).ok()).toBe(true);
  await expect(page.locator('div[data-waits="unread"]')).toHaveCount(0);

  await page.goto("/company/usage");
  await expect(page.locator("[data-usage]")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(`#worth-a-look [data-routine="${made.id}"]`)).toHaveCount(0);
});

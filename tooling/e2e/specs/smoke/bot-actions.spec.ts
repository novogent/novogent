import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
} from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// A Bot changes Novogent's settings when a person asks it in chat, through the plugin's
// run_novogent_action on the development Hermes: the owner's request changes the company's colour
// and saves a goal, which the reply shows as a line opening the goals and the change log names
// under the Bot, and a member's request for the owner's setting is refused with the reason. The
// spec puts the colour back and archives its goal.

test.describe.configure({ timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `clerk-${tag}`;
let testBotId: string;

const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");
const lastReply = (page: Page) => log(page).locator("article").last();
const changes = (page: Page) => page.locator('main li[id^="change-"]');

async function say(page: Page, text: string): Promise<void> {
  await composer(page).fill(text);
  await composer(page).press("Enter");
  await expect(log(page).getByText(text, { exact: true }).last()).toBeVisible();
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, {
    timeout: 120_000,
  });
}

/** The company's colour as `company/appearance` answers it. */
function appearanceOf(value: unknown): { hue: number; colour: string | null } {
  const hue = typeof value === "object" && value !== null && "hue" in value ? value.hue : null;
  const colour =
    typeof value === "object" && value !== null && "colour" in value ? value.colour : null;
  if (typeof hue !== "number") throw new Error("company/appearance answered without a hue");
  return { hue, colour: typeof colour === "string" ? colour : null };
}

test("a member's routine acts with their rights until an owner takes them, and a Bot schedules nothing for whoever may not give it work", async ({
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const botId = await createBot(
    stack,
    { profileName: `night-${tag}`, name: `Night ${tag}`, hue: 80, role: "", soul: "" },
    cookies,
  );
  const title = `Night ${tag} orders`;
  type Goal = { id: string; title: string };
  const saved = async () =>
    ((await rpc(stack, "goals/state", undefined, cookies)) as { goals: Goal[] }).goals.filter(
      (goal) => goal.title === title,
    );
  try {
    const give = { message: true, share: false, assign: true, manage: false };
    const name = `Night ${tag}`;
    const token = await createInvitationToken(stack, cookies, name, [{ botId, rights: give }]);
    const member = await signUp(stack, newCredentials(name), token);
    const input = JSON.stringify({ title, target: 3, unit: "orders", sourceFile: null });
    const { id: routineId } = (await rpc(
      stack,
      "routines/create",
      {
        botId,
        name: `Orders ${tag}`,
        when: { kind: "time", hour: 3, minute: 15, days: [1] },
        from: { kind: "own", instruction: `Save it [[scenario: action goals.save|${input}]]` },
      },
      member,
      60_000,
    )) as { id: string };
    const ended = async () =>
      (
        (await rpc(stack, "routines/runs", { botId, routineId }, cookies)) as {
          endedAt: number | null;
        }[]
      ).filter((run) => run.endedAt !== null).length;
    await rpc(stack, "routines/runNow", { botId, routineId }, cookies, 60_000);
    await expect.poll(async () => (await saved()).length, { timeout: 120_000 }).toBe(1);
    await expect.poll(ended, { timeout: 120_000 }).toBe(1);

    const { grants } = (await rpc(stack, "botAccess/state", undefined, cookies)) as {
      grants: { userId: string; botId: string; rights: typeof give }[];
    };
    const userId = grants.find((each) => each.botId === botId && !each.rights.manage)?.userId;
    const rights = { ...give, assign: false };
    await rpc(stack, "botAccess/set", { userId, botId, rights, expected: give }, cookies);
    // It is paused without anyone asking, and giving the right back does not start it.
    const status = async () =>
      (
        (await rpc(stack, "routines/list", { botId }, cookies)) as {
          routines: { status: string }[];
        }
      ).routines[0]?.status;
    await expect.poll(status, { timeout: 60_000 }).toBe("paused");
    const again = { userId, botId, rights: give, expected: rights };
    await rpc(stack, "botAccess/set", again, cookies);
    const taken = { userId, botId, rights, expected: give };
    await rpc(stack, "botAccess/set", taken, cookies);
    expect(await status()).toBe("paused");
    expect(await saved(), "nothing ran meanwhile").toHaveLength(1);

    // The same person may still talk with the Bot, which may no longer make a routine for them.
    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      storageState: { cookies: member, origins: [] },
    });
    try {
      const view = await context.newPage();
      await view.goto(`/bots/${botId}`);
      await expect(composer(view)).toBeVisible({ timeout: 60_000 });
      await say(view, `Every week, please [[scenario: routine Weekly ${tag}]]`);
    } finally {
      await context.close();
    }
    const { routines } = (await rpc(stack, "routines/list", { botId }, cookies)) as {
      routines: { name: string }[];
    };
    expect(routines.map((routine) => routine.name)).toEqual([`Orders ${tag}`]);
  } finally {
    for (const { id } of await saved().catch(() => []))
      await rpc(stack, "goals/archive", { id }, cookies).catch(() => undefined);
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});

test("the owner's request changes a setting through the Bot, recorded under it; a member's is refused", async ({
  browser,
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const initial = appearanceOf(await rpc(stack, "company/appearance", undefined, cookies));
  const hue = initial.hue === 40 ? 190 : 40;
  testBotId = await createBot(
    stack,
    { profileName, name: `Clerk ${tag}`, hue: 220, role: "", soul: "" },
    cookies,
  );
  let goal: string | null = null;
  try {
    await page.goto(`/bots/${testBotId}`);
    await expect(composer(page)).toBeVisible({ timeout: 60_000 });

    const setColour = `[[scenario: action company.setAppearance|{"hue":${hue},"colour":null}]]`;
    await say(page, `Make the company ${hue} ${setColour}`);
    await expect(lastReply(page)).toContainText(
      new RegExp(`"as":\\s*"asked by \\\\?"${owner.name}\\\\?""`),
    );
    expect(appearanceOf(await rpc(stack, "company/appearance", undefined, cookies)).hue).toBe(hue);

    const title = `Open ${tag} shops`;
    const goalInput = JSON.stringify({ title, target: 3, unit: "shops", sourceFile: null });
    await say(page, `Add the goal [[scenario: action goals.save|${goalInput}]]`);
    await expect(lastReply(page)).toContainText(/"id":\s*"goal-/);
    const saved = (await lastReply(page).textContent()) ?? "";
    goal = /"id":\s*"(goal-[a-z0-9]+)"/.exec(saved)?.[1] ?? null;
    expect(goal, "the Bot's answer carries the goal's id").not.toBeNull();
    const line = log(page).locator('[data-event="goal"]').last();
    await expect(line, "the change shows as a line in the reply").toBeVisible();
    await line.getByRole("link").click();
    await expect(page).toHaveURL(/\/company\/goals$/);
    await expect(page.locator("main")).toContainText(title, { timeout: 60_000 });
    await page.goto("/settings/changes");
    await expect(changes(page).first()).toContainText(testBotId, { timeout: 60_000 });
    await expect(changes(page).first()).toContainText(title);

    const token = await createInvitationToken(stack, cookies, "Smoke Bot actions member");
    const member = await signUp(stack, newCredentials("Smoke Bot actions member"), token);
    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      storageState: { cookies: member, origins: [] },
    });
    try {
      const view = await context.newPage();
      await view.goto(`/bots/${testBotId}`);
      await expect(composer(view)).toBeVisible({ timeout: 60_000 });
      const back = `[[scenario: action company.setAppearance|{"hue":${initial.hue},"colour":null}]]`;
      await say(view, `Put the colour back ${back}`);
      await expect(lastReply(view)).toContainText("is not an owner");
      expect(appearanceOf(await rpc(stack, "company/appearance", undefined, cookies)).hue).toBe(
        hue,
      );
    } finally {
      await context.close();
    }
  } finally {
    await rpc(
      stack,
      "company/setAppearance",
      { hue: initial.hue, colour: initial.colour },
      cookies,
    ).catch(() => undefined);
    if (goal) await rpc(stack, "goals/archive", { id: goal }, cookies).catch(() => undefined);
    await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
      () => undefined,
    );
  }
});

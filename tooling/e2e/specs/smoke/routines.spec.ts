import { createHmac, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";

import { resetAppearance, rpc, type StateCookie } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { settleChat } from "../../src/chat.ts";
import { busy, choose, chooseTime, selectNamed } from "../../src/controls.ts";
import { workingFolder } from "../../src/files.ts";
import { devHermesHome } from "../../src/paths.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A Bot's routines (/bots/$botId/routines), one routine with its runs, the new-routine sheet and
// every Bot's routines (/routines), with bora of the development Hermes and the fake model. Every
// routine the spec makes is named "Smoke …" and removed again; a run's result lands in bora's
// Bot Chat, as a real routine's does. Elements are found by role, id and data attributes, never
// by translated text.

const LIST = /\/rpc\/routines\/list/;
const SET_ON = /\/rpc\/routines\/setOn/;

const sheet = (page: Page) => page.locator("dialog[open]");
const card = (page: Page, id: string) =>
  page
    .locator("main li")
    .filter({ has: page.locator(`a[href="/bots/${fixtures.bora}/routines/${id}"]`) });
const cardNamed = (page: Page, name: string) =>
  page.locator("main li").filter({
    has: page.locator(`a[href^="/bots/${fixtures.bora}/routines/"]`, { hasText: name }),
  });
const emptyAction = (page: Page) => page.locator("main section > button");

interface Made {
  id: string;
  name: string;
}

const tag = () => randomBytes(3).toString("hex");

async function cookiesOf(owner: { session(): Promise<{ cookies: StateCookie[] }> }) {
  return (await owner.session()).cookies;
}

/** Removes every routine of bora's this spec made in an earlier or failed run. */
async function cleanUp(stack: StackUrls, cookies: StateCookie[]): Promise<void> {
  const list = (await rpc(stack, "routines/list", { botId: fixtures.bora }, cookies, 60_000)) as {
    routines: Made[];
  };
  for (const routine of list.routines) {
    // One made with a scenario alone is named after it, with the word inside.
    if (routine.name.includes("Smoke")) {
      await rpc(stack, "routines/remove", { botId: fixtures.bora, routineId: routine.id }, cookies);
    }
  }
}

async function make(
  stack: StackUrls,
  cookies: StateCookie[],
  name: string,
  instruction = `${name}: say hello in one line.`,
): Promise<Made> {
  return (await rpc(
    stack,
    "routines/create",
    {
      botId: fixtures.bora,
      name,
      when: { kind: "time", hour: 3, minute: 15, days: [1, 3, 5] },
      timezone: "Europe/Istanbul",
      from: { kind: "own", instruction },
    },
    cookies,
    60_000,
  )) as Made;
}

async function openList(page: Page): Promise<void> {
  await page.goto(`/bots/${fixtures.bora}/routines`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(busy(page)).toHaveCount(0, { timeout: 60_000 });
}

async function openGallery(page: Page): Promise<void> {
  await page.goto(`/bots/${fixtures.bora}/routines?new=true`);
  await expect(sheet(page).locator('[data-preset="morning-brief"]')).toBeVisible({
    timeout: 60_000,
  });
}

async function openReminderForm(page: Page, words: string): Promise<void> {
  await openGallery(page);
  await sheet(page).locator('[data-preset="custom-reminder"]').click();
  const what = sheet(page).locator("input:not([type])").first();
  await expect(what).toBeVisible({ timeout: 60_000 });
  await what.fill(words);
  await chooseTime(page, sheet(page), "time", "07:30");
  await sheet(page).locator('[data-days="weekdays"]').click();
  await expect(sheet(page).locator("[data-routine-submit]")).toBeEnabled();
}

test("bora starts with no routines; the gallery sets up a reminder, and its card turns off and on by keyboard", async ({
  page,
  capture,
  owner,
  stack,
}, info) => {
  const cookies = await cookiesOf(owner);
  await cleanUp(stack, cookies);
  const list = (await rpc(stack, "routines/list", { botId: fixtures.bora }, cookies)) as {
    routines: Made[];
  };
  test.skip(list.routines.length > 0, "bora has routines of its own on this development Hermes");

  await openList(page);
  await expect(emptyAction(page)).toBeVisible();
  await capture("routines-empty", async (each) => {
    await openList(each);
    await expect(emptyAction(each)).toBeVisible();
  });

  await emptyAction(page).click();
  await expect(sheet(page).locator("[data-preset]")).toHaveCount(7, { timeout: 60_000 });
  await capture("new-routine-gallery", openGallery);

  const name = `Smoke stretch ${tag()}`;
  await capture("new-routine-form", (each) => openReminderForm(each, "Smoke stretch capture"));
  await openReminderForm(page, name);
  // Keyboard only: Enter in the reminder's own field adds the routine.
  await sheet(page).locator("input:not([type])").first().press("Enter");
  await expect(sheet(page)).toHaveCount(0, { timeout: 60_000 });
  const added = cardNamed(page, name);
  await expect(added).toBeVisible({ timeout: 60_000 });
  await expect(added.getByRole("switch")).toHaveAttribute("aria-checked", "true");

  await capture("routines-list", async (each) => {
    await openList(each);
    await expect(cardNamed(each, name)).toBeVisible();
  });

  await added.getByRole("switch").focus();
  await page.keyboard.press("Space");
  await expect(added.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  // Reload on optimistic feedback, before waiting for a response. The write must survive.
  await page.reload();
  await expect(cardNamed(page, name).getByRole("switch"), "Hermes keeps it paused").toHaveAttribute(
    "aria-checked",
    "false",
    { timeout: 60_000 },
  );
  await capture("routines-paused", async (each) => {
    await openList(each);
    await expect(cardNamed(each, name).getByRole("switch")).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  // A switch Hermes refuses goes back to how it was.
  await page.route(SET_ON, (route) => route.abort("connectionrefused"));
  const attempted = page.waitForRequest(SET_ON);
  await cardNamed(page, name).getByRole("switch").click();
  await attempted;
  await expect(cardNamed(page, name).getByRole("switch")).toHaveAttribute("aria-checked", "false", {
    timeout: 30_000,
  });
  await expect(cardNamed(page, name).getByRole("switch")).not.toHaveAttribute("aria-busy", "true");
  await page.unroute(SET_ON);
  await cardNamed(page, name).getByRole("switch").focus();
  const resumed = page.waitForResponse(SET_ON);
  await page.keyboard.press("Space");
  await expect(cardNamed(page, name).getByRole("switch")).toHaveAttribute("aria-checked", "true");
  expect((await resumed).ok()).toBe(true);
  await page.reload();
  await expect(cardNamed(page, name).getByRole("switch")).toHaveAttribute("aria-checked", "true");

  unreached(
    info,
    "new-routine-channels",
    "no messaging platform is connected on the development Hermes, so Results offers the Bot's chat only",
  );
  await cleanUp(stack, cookies);
});

test("a new routine is tried first: its message is shown and not sent, and it turns on from there", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const words = `Smoke numbers ${tag()}`;
  try {
    await openGallery(page);
    await sheet(page).locator('[data-preset="own"]').click();
    // The fake model writes to ada with Novogent's tool; Hermes's own exists only in a Bot Chat.
    await sheet(page).locator("textarea").first().fill(`[[scenario: ask ada|${words}]]`);
    await sheet(page).locator("[data-routine-try]").click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}/routines/[^/]+$`), {
      timeout: 60_000,
    });
    const trial = page.locator("[data-trial]");
    await expect(trial, "it runs twice, because it knows its last report").toHaveAttribute(
      "data-trial",
      "done",
      { timeout: 180_000 },
    );
    await expect(trial.locator("[data-trial-send]")).toHaveCount(1);
    await expect(trial.locator("[data-trial-send]")).toContainText(words);
    const address = page.url();
    await capture("routine-trial", async (each) => {
      await each.goto(address);
      await expect(each.locator('[data-trial="done"]')).toBeVisible({ timeout: 60_000 });
    });

    await page.locator('[data-action="trial-turn-on"]').click();
    await expect(page.locator("article").getByRole("switch").first()).toHaveAttribute(
      "aria-checked",
      "true",
      { timeout: 60_000 },
    );
    await expect(trial).toHaveCount(0, { timeout: 60_000 });
    const list = (await rpc(stack, "routines/list", { botId: fixtures.bora }, cookies)) as {
      routines: Made[];
    };
    expect(list.routines, "the trial left no routine behind").toHaveLength(1);
    await rpc(
      stack,
      "routines/remove",
      { botId: fixtures.bora, routineId: list.routines[0]?.id },
      cookies,
    );
  } finally {
    await cleanUp(stack, cookies);
  }
});

test("something else: a time already past keeps Add off, and an hourly routine is added", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const name = `Smoke hourly ${tag()}`;
  const openOwn = async (each: Page) => {
    await openGallery(each);
    await sheet(each).locator('[data-preset="own"]').click();
    await sheet(each).locator("textarea").fill(name);
  };
  const pastOnce = async (each: Page) => {
    await openOwn(each);
    await choose(each, selectNamed(sheet(each), "when"), "once");
    // From 23:00 on the form starts at tomorrow, whose midnight is ahead.
    await sheet(each).locator('button[aria-haspopup="dialog"]:has(.lucide-calendar-days)').click();
    await each.locator('[data-day][aria-current="date"]').click();
    await chooseTime(each, sheet(each), "time", "00:00");
    await expect(sheet(each).locator("[data-routine-submit]")).toBeDisabled();
  };
  try {
    await pastOnce(page);
    await capture("new-routine-past", pastOnce);

    await choose(page, selectNamed(sheet(page), "when"), "every");
    await sheet(page).locator('[data-field="every"]').fill("0");
    await expect(sheet(page).locator("[data-routine-submit]")).toBeDisabled();
    await sheet(page).locator('[data-field="every"]').fill("6");
    await expect(sheet(page).locator("[data-routine-submit]")).toBeEnabled();
    await sheet(page).locator("[data-routine-submit]").click();
    await expect(sheet(page)).toHaveCount(0, { timeout: 60_000 });
    await expect(cardNamed(page, name)).toBeVisible({ timeout: 60_000 });

    // Something that happens starts it: mail asks for a connection, a changed page needs none.
    const watching = `Smoke page ${tag()}`;
    const waiting = async (each: Page) => {
      await openGallery(each);
      await sheet(each).locator('[data-preset="own"]').click();
      await sheet(each).locator("textarea").first().fill(watching);
      await sheet(each).locator('input[type="radio"][value="event"]').check({ force: true });
      await expect(sheet(each).locator('[data-field="start-from"]')).toBeVisible();
      await expect(sheet(each).locator("[data-start-unconnected]")).toBeVisible();
    };
    await waiting(page);
    await capture("new-routine-starts", waiting);
    await choose(page, selectNamed(sheet(page), "routine-start"), "page");
    await expect(sheet(page).locator("[data-routine-submit]")).toBeDisabled();
    await sheet(page).locator('[data-field="start-page"]').fill("example.com/prices");
    await sheet(page).locator("[data-routine-submit]").click();
    await expect(sheet(page)).toHaveCount(0, { timeout: 60_000 });
    await expect(cardNamed(page, watching)).toContainText("example.com");

    // Esc closes the sheet without adding anything.
    await openOwn(page);
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
  } finally {
    await cleanUp(stack, cookies);
  }
});

test("a cron line that cannot run keeps Add off; one a form can say reads back as that form", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const name = `Smoke monthly ${tag()}`;
  const field = (each: Page, named: string) => selectNamed(sheet(each), named);
  const openOwn = async (each: Page, kind: string) => {
    await openGallery(each);
    await sheet(each).locator('[data-preset="own"]').click();
    await sheet(each).locator("textarea").fill(name);
    await choose(each, field(each, "when"), kind);
  };
  try {
    await capture("new-routine-times", (each) => openOwn(each, "times"));
    await capture("new-routine-yearly", (each) => openOwn(each, "year"));
    await capture("new-routine-monthly", async (each) => {
      await openOwn(each, "month");
      await choose(each, field(each, "month-day"), "31");
    });
    const badLine = async (each: Page) => {
      await openOwn(each, "cron");
      await sheet(each).locator('[data-field="line"]').fill("0 9 31 4 *");
      await expect(sheet(each).locator("[data-routine-submit]")).toBeDisabled();
    };
    await capture("new-routine-cron", badLine);
    await badLine(page);
    await sheet(page).locator('[data-field="line"]').fill("30 9 L * *");
    await sheet(page).locator("[data-routine-submit]").click();
    await expect(sheet(page)).toHaveCount(0, { timeout: 60_000 });

    // Opened by its address: a wide list shows the routine beside it already, so after a click on
    // the link Edit would be pressed on the page that is about to go.
    const link = cardNamed(page, name).getByRole("link");
    await page.goto((await link.getAttribute("href", { timeout: 60_000 })) ?? "");
    await page.locator("[data-action=edit]").click({ timeout: 60_000 });
    await expect(field(page, "when")).toHaveAttribute("data-value", "month");
    await expect(field(page, "month-day")).toHaveAttribute("data-value", "last");
  } finally {
    await cleanUp(stack, cookies);
  }
});

test("a run in progress stops from the routine's page, and its schedule stays on", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const made = await make(
    stack,
    cookies,
    `Smoke stop ${tag()}`,
    "[[scenario: plan hold]] routine smoke",
  );
  const read = async () => {
    const list = (await rpc(stack, "routines/list", { botId: fixtures.bora }, cookies)) as {
      routines: (Made & {
        running: boolean;
        status: string;
        lastRun: { outcome: string | null } | null;
      })[];
    };
    return list.routines.find((routine) => routine.id === made.id);
  };
  const openRunning = async (each: Page) => {
    await each.goto(`/bots/${fixtures.bora}/routines/${made.id}`);
    await expect(each.locator("[data-action=stop]").first()).toBeVisible({ timeout: 60_000 });
  };
  try {
    await rpc(
      stack,
      "routines/runNow",
      { botId: fixtures.bora, routineId: made.id },
      cookies,
      60_000,
    );
    await expect.poll(async () => (await read())?.running, { timeout: 60_000 }).toBe(true);
    await capture("routine-running", openRunning);
    await openRunning(page);
    const answer = page.waitForResponse(/\/rpc\/routines\/stop/);
    await page.locator("[data-action=stop]").first().click();
    expect((await answer).ok()).toBe(true);
    await expect(page.locator("[data-action=run]")).toBeVisible({ timeout: 60_000 });
    const after = await read();
    expect(after?.lastRun?.outcome, "Hermes books it as stopped, not failed").toBe("stopped");
    expect(after?.status).toBe("on");
    await expect
      .poll(
        async () => {
          const input = { botId: fixtures.bora, routineId: made.id };
          const listed = (await rpc(stack, "routines/runs", input, cookies)) as {
            outcome: string;
          }[];
          return listed[0]?.outcome;
        },
        { message: "the list of runs says stopped too", timeout: 60_000 },
      )
      .toBe("stopped");
  } finally {
    await cleanUp(stack, cookies);
  }
});

test("a routine's page runs it now and shows what it found, then edits it and deletes it after one confirmation", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const made = await make(stack, cookies, `Smoke run ${tag()}`);
  const detail = `/bots/${fixtures.bora}/routines/${made.id}`;
  const runs = (each: Page) => each.locator('main section[aria-labelledby="routine-runs"] ol > li');
  // A check lies in a folder of its own, never beside what else the working folder holds.
  const gateFolder = `smoke-gate-${tag()}`;
  const gate = `${gateFolder}/gate.sh`;
  const openDetail = async (each: Page) => {
    await each.goto(detail);
    await expect(each.locator("[data-action=run]")).toBeVisible({ timeout: 60_000 });
    await expect(busy(each)).toHaveCount(0, { timeout: 60_000 });
  };
  try {
    await openList(page);
    await card(page, made.id).getByRole("link").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${detail}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await capture("routine-detail", openDetail);

    // A routine starts with needs-only notices. Both personal choices persist across visits.
    const notify = (each: Page, value: "needs" | "every") =>
      sheet(each).locator(`#routine-notify input[value="${value}"]`);
    await page.locator("[data-action=result]").click();
    await expect(notify(page, "needs")).toBeChecked({ timeout: 30_000 });
    const every = page.waitForResponse(/\/rpc\/notifications\/setRoutine/);
    await sheet(page).locator('#routine-notify label:has(> input[value="every"])').click();
    expect((await every).ok()).toBe(true);
    await openDetail(page);
    await page.locator("[data-action=result]").click();
    await expect(notify(page, "every")).toBeChecked({ timeout: 30_000 });
    const muted = page.waitForResponse(/\/rpc\/notifications\/setRoutine/);
    await sheet(page).locator('#routine-notify label:has(> input[value="needs"])').click();
    expect((await muted).ok()).toBe(true);
    await openDetail(page);
    await page.locator("[data-action=result]").click();
    await expect(notify(page, "needs")).toBeChecked({ timeout: 30_000 });
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);

    await page.locator("[data-action=run]").click();
    await expect(runs(page).first()).toBeVisible({ timeout: 90_000 });
    await expect(runs(page).first(), "the run's result is the fake model's reply").toContainText(
      "Fake reply",
      { timeout: 90_000 },
    );
    // The run and the routine say what they cost once Hermes has booked the run's calls.
    await expect(runs(page).first().locator("[data-run-cost]")).toBeVisible({ timeout: 90_000 });
    await expect(page.locator("#routine-cost [data-action=ask-why]")).toBeVisible();
    await capture("routine-runs", async (each) => {
      await openDetail(each);
      await expect(runs(each).first()).toContainText("Fake reply", { timeout: 60_000 });
    });

    const renamed = `Smoke renamed ${tag()}`;
    await capture("routine-edit", async (each) => {
      await openDetail(each);
      await each.locator("[data-action=edit]").click();
      await expect(sheet(each).locator("textarea")).toBeVisible();
    });
    // The edit also gives the routine a file of the working folder to run before bora.
    mkdirSync(join(workingFolder(), gateFolder), { recursive: true });
    writeFileSync(join(workingFolder(), gate), `echo "$1"\necho '{"wakeAgent": false}'\n`);
    await page.locator("[data-action=edit]").click();
    await sheet(page).locator("input").first().fill(renamed);
    await sheet(page).locator('[data-field="check"]').fill(`${gate} quiet`);
    await sheet(page).locator("button[type=submit][form]").click();
    await expect(sheet(page)).toHaveCount(0, { timeout: 60_000 });
    await expect(page.getByRole("heading", { level: 1, name: renamed })).toBeVisible({
      timeout: 60_000,
    });
    await page.locator("main details > summary").last().click();
    await expect(page.locator("[data-routine-check]")).toHaveText(`${gate} quiet`);
    // A new routine makes up for a time the server was off; the details let the person skip it.
    const ifMissed = selectNamed(page, "routine-if-missed");
    await expect(ifMissed).toHaveAttribute("data-value", "run");
    const skipping = page.waitForResponse(/\/rpc\/routines\/update/);
    await choose(page, ifMissed, "skip");
    expect((await skipping).ok()).toBe(true);
    await expect(ifMissed).toHaveAttribute("data-value", "skip");
    // A routine that repeats knows its last report until the person turns that off.
    const remembers = page.locator("[data-routine-remembers]").getByRole("switch");
    await expect(remembers).toHaveAttribute("aria-checked", "true");
    // The switch takes no press while the choice before it is still being saved.
    await expect(remembers).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
    const forgetting = page.waitForResponse(/\/rpc\/routines\/update/);
    await remembers.click();
    expect((await forgetting).ok()).toBe(true);
    await expect(remembers).toHaveAttribute("aria-checked", "false");
    const scripts = join(devHermesHome, "profiles", "bora", "scripts");
    const written = readdirSync(scripts).filter((name) => name.startsWith("novogent-check-"));
    expect(written, "bora's home holds the routine's script").toHaveLength(1);
    expect(
      execFileSync("bash", [join(scripts, written[0] ?? "")], { encoding: "utf8" }),
      "the script runs the file and can keep bora asleep",
    ).toBe('quiet\n{"wakeAgent": false}\n');
    await expect(
      rpc(
        stack,
        "routines/setCheck",
        { botId: fixtures.bora, routineId: made.id, check: { file: "../outside.sh" } },
        cookies,
      ),
      "a file outside the working folder sets no check",
    ).rejects.toMatchObject({ status: 422 });
    await rpc(
      stack,
      "routines/update",
      { botId: fixtures.bora, routineId: made.id, check: null },
      cookies,
    );
    expect(
      readdirSync(scripts).filter((name) => name.startsWith("novogent-check-")),
      "a removed check leaves no script behind",
    ).toEqual([]);
    // Without a check the routine can wait for changes, by a script of Novogent's own.
    await openDetail(page);
    await page.locator("main details > summary").last().click();
    const after = selectNamed(page, "routine-after-changes");
    await expect(after).toHaveAttribute("data-value", "always");
    const waiting = page.waitForResponse(/\/rpc\/routines\/update/);
    await choose(page, after, "changes");
    expect((await waiting).ok()).toBe(true);
    await expect(after).toHaveAttribute("data-value", "changes");
    const loaders = () =>
      readdirSync(scripts).filter((name) => /^novogent-changes-.*\.py$/.test(name));
    expect(loaders()).toHaveLength(1);
    await rpc(
      stack,
      "routines/update",
      { botId: fixtures.bora, routineId: made.id, onlyAfterChanges: false },
      cookies,
    );
    expect(loaders()).toEqual([]);
    await rpc(
      stack,
      "routines/setCheck",
      { botId: fixtures.bora, routineId: made.id, check: { file: gate } },
      cookies,
    );

    await capture("routine-delete-confirm", async (each) => {
      await openDetail(each);
      await each.locator("[data-action=delete]").click();
      await expect(sheet(each).locator("[data-action=confirm-delete]")).toBeVisible();
    });
    await page.locator("[data-action=delete]").click();
    await sheet(page).locator("[data-action=confirm-delete]").click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}/routines$`), {
      timeout: 60_000,
    });
    await expect(card(page, made.id)).toHaveCount(0, { timeout: 60_000 });
    expect(
      readdirSync(scripts).filter((name) => name.startsWith("novogent-check-")),
      "a deleted routine takes its check's script along",
    ).toEqual([]);
  } finally {
    rmSync(join(workingFolder(), gateFolder), { recursive: true, force: true });
    await cleanUp(stack, cookies);
  }
});

test("a new routine takes the workspace's clock, one from another time zone names it, and one press moves it to the person's", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const made = await make(stack, cookies, `Smoke zone ${tag()}`);
  const openEdit = async (each: Page) => {
    await each.goto(`/bots/${fixtures.bora}/routines/${made.id}`);
    await each.locator("[data-action=edit]").click({ timeout: 60_000 });
    await expect(sheet(each).locator("[data-clock-choice]")).toBeVisible();
  };
  const clock = (each: Page, whose: string) =>
    sheet(each).locator(`[data-clock-choice] [role="radio"][data-value="${whose}"]`);
  const openNew = async (each: Page) => {
    await openGallery(each);
    await sheet(each).locator('[data-preset="morning-brief"]').click();
    await expect(clock(each, "company")).toHaveAttribute("aria-checked", "true");
  };
  const before = (await rpc(stack, "settings/clock", undefined, cookies)) as { company: string };
  const openSetting = async (each: Page) => {
    await each.goto("/settings/profile");
    await expect(selectNamed(each, "timeZone")).toBeVisible({ timeout: 60_000 });
  };
  try {
    await openSetting(page);
    const saved = page.waitForResponse(
      (response) =>
        /\/rpc\/settings\/setAppearance/.test(response.url()) &&
        (response.request().postData() ?? "").includes("Asia/Tokyo"),
    );
    await choose(page, selectNamed(page, "timeZone"), "Asia/Tokyo");
    expect((await saved).ok()).toBe(true);
    await capture("settings-time-zone", openSetting);

    await page.goto("/settings/company");
    const company = selectNamed(page, "companyTimeZone");
    await expect(company).toBeVisible({ timeout: 60_000 });
    const picked = page.waitForResponse(/\/rpc\/company\/setTimeZone/);
    await choose(page, company, "America/New_York");
    expect((await picked).ok()).toBe(true);
    await capture("routine-new-clock", openNew);
    await openNew(page);
    await expect(clock(page, "company")).toContainText("New York");
    await expect(clock(page, "mine")).toContainText("Tokyo");

    await openList(page);
    await expect(card(page, made.id), "the card names the other clock").toContainText("Istanbul");

    await capture("routine-other-clock", openEdit);
    await openEdit(page);
    await expect(clock(page, "routine")).toHaveAttribute("aria-checked", "true");
    await clock(page, "mine").click();
    await expect(clock(page, "mine")).toHaveAttribute("aria-checked", "true");
    await sheet(page).locator("button[type=submit][form]").click();
    await expect(sheet(page)).toHaveCount(0, { timeout: 60_000 });

    const list = (await rpc(stack, "routines/list", { botId: fixtures.bora }, cookies)) as {
      routines: (Made & { timezone: string | null; nextRunAt: string | number | null })[];
    };
    const moved = list.routines.find((routine) => routine.id === made.id);
    expect(moved?.timezone, "Hermes keeps the new zone with the job").toBe("Asia/Tokyo");
    expect(
      new Date(moved?.nextRunAt ?? 0).toISOString(),
      "03:15 in Tokyo is 18:15 UTC the day before",
    ).toContain("T18:15:00");
    await openList(page);
    await expect(card(page, made.id)).not.toContainText("Istanbul");
    await expect(card(page, made.id)).not.toContainText("Tokyo");
  } finally {
    await rpc(stack, "company/setTimeZone", { timeZone: before.company }, cookies);
    await resetAppearance(stack, cookies);
    await cleanUp(stack, cookies);
  }
});

test("a routine that fails says so once for the streak, with Hermes's reason", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  // The fake model refuses a request that carries this scenario, as a model that turns a run away.
  const made = await make(
    stack,
    cookies,
    `Smoke fail ${tag()}`,
    "[[scenario: fail]] routine smoke",
  );
  try {
    await rpc(
      stack,
      "routines/runNow",
      { botId: fixtures.bora, routineId: made.id },
      cookies,
      60_000,
    );
    await expect
      .poll(
        async () => {
          const list = (await rpc(stack, "routines/list", { botId: fixtures.bora }, cookies)) as {
            routines: (Made & { failing: unknown })[];
          };
          return Boolean(list.routines.find((r) => r.id === made.id)?.failing);
        },
        { timeout: 90_000 },
      )
      .toBe(true);
    await openList(page);
    await expect(card(page, made.id).locator("[data-failing=run]")).toBeVisible();
    await capture("routines-failing", async (each) => {
      await openList(each);
      await expect(card(each, made.id).locator("[data-failing=run]")).toBeVisible();
    });
    await capture("routine-failing-detail", async (each) => {
      await each.goto(`/bots/${fixtures.bora}/routines/${made.id}`);
      await expect(each.locator("main article [data-failing=run]")).toBeVisible({
        timeout: 60_000,
      });
      await expect(
        each.locator('main section[aria-labelledby="routine-runs"] ol > li').first(),
      ).toBeVisible({ timeout: 60_000 });
    });
  } finally {
    await cleanUp(stack, cookies);
  }
});

test("a routine's result shows its top as a card in the chat and opens in full beside it, and a failed run offers to run again", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const rich = await make(
    stack,
    cookies,
    `Smoke digest ${tag()}`,
    "[[scenario: widgets]] routine smoke",
  );
  const broken = await make(
    stack,
    cookies,
    `Smoke broken ${tag()}`,
    "[[scenario: fail]] routine smoke",
  );
  const result = (each: Page, name: string) =>
    each.getByRole("log").locator(`article[data-routine-result="${name}"]`);
  const openChat = async (each: Page) => {
    await each.goto(`/bots/${fixtures.bora}`);
    await expect(result(each, rich.name).locator("[data-result-peek=cut]")).toBeVisible({
      timeout: 60_000,
    });
    await expect(result(each, broken.name)).toBeVisible();
  };
  try {
    await Promise.all(
      [rich, broken].map(({ id }) =>
        rpc(stack, "routines/runNow", { botId: fixtures.bora, routineId: id }, cookies, 60_000),
      ),
    );
    await expect
      .poll(
        async () => {
          const runs = (await rpc(
            stack,
            "routines/recentRuns",
            { botId: fixtures.bora },
            cookies,
            60_000,
          )) as { routineId: string; outcome: string }[];
          return [rich, broken].map(
            ({ id }) => runs.find((run) => run.routineId === id)?.outcome ?? null,
          );
        },
        { timeout: 90_000 },
      )
      .toEqual(["ok", "failed"]);

    await openChat(page);
    const card = result(page, rich.name);
    await expect(
      card.locator("[data-widget]").first(),
      "the result's widgets draw in the card",
    ).toBeVisible();
    await expect(card.locator("[data-result-peek]")).toHaveAttribute("inert", "");
    await expect(card.locator("[data-routine-stripe=ok]")).toBeVisible();
    await expect(card.locator("[data-run-clock]")).toBeVisible();
    await expect(result(page, broken.name).locator("[data-routine-stripe=failed]")).toBeVisible();
    await expect(result(page, broken.name).locator("[data-action=run-again]")).toBeVisible();
    await capture("chat-routine-results", openChat);

    // The press covers the card, so a press on its name opens the run.
    await card.click({ position: { x: 90, y: 28 } });
    const reader = page.locator(`[data-panel-run="${rich.name}"]`);
    await expect(reader.locator("[data-widget=ranking]")).toBeVisible({ timeout: 30_000 });
  } finally {
    await cleanUp(stack, cookies);
  }
});

test("the routines show bones while loading, an error whose retry recovers, and when routines are not running", async ({
  page,
  capture,
  owner,
  stack,
}, info) => {
  const cookies = await cookiesOf(owner);
  const made = await make(stack, cookies, `Smoke state ${tag()}`);
  try {
    await capture(
      "routines-loading",
      async (each) => {
        // The list request is held unanswered, as on a slow connection.
        await each.route(LIST, () => undefined);
        await each.goto(`/bots/${fixtures.bora}/routines`);
        await expect(busy(each)).toBeVisible();
      },
      { ignore: LIST },
    );

    const refuse = async (each: Page) => {
      await each.route(LIST, (route) => route.abort("connectionrefused"));
      await each.goto(`/bots/${fixtures.bora}/routines`);
      // The query retries a failed connection three times with backoff before it reports it.
      await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
    };
    await refuse(page);
    await capture("routines-error", refuse);
    await page.unroute(LIST);
    await page.locator('main [role="alert"] button').click();
    await expect(card(page, made.id)).toBeVisible({ timeout: 60_000 });

    // Hermes's scheduler stopping is the operator's to fix; the answer is rewritten to say so.
    const stopped = async (each: Page) => {
      await each.route(LIST, async (route) => {
        const response = await route.fetch();
        const body = (await response.json()) as {
          json: { scheduler: { running: boolean }; offline: string[] };
        };
        expect(body.json.offline).toEqual([]);
        body.json.scheduler.running = false;
        await route.fulfill({ response, json: body });
      });
      await openList(each);
      await expect(each.locator("#routines-stopped")).toBeVisible();
    };
    await capture("routines-not-running", stopped);

    // A long list scrolls under the bar.
    for (let i = 0; i < 6; i += 1) await make(stack, cookies, `Smoke overflow ${i} ${tag()}`);
    await capture("routines-overflow", async (each) => {
      await openList(each);
      await expect(each.locator(`main li a[href^="/bots/${fixtures.bora}/routines/"]`)).toHaveCount(
        7,
        {
          timeout: 60_000,
        },
      );
    });
    unreached(
      info,
      "routines-offline",
      "the server cannot reach Hermes only when its API host fails to start; the refused list above shows the same notice and retry",
    );
  } finally {
    await cleanUp(stack, cookies);
  }
});

test("every Bot's routines on one page, the Bot chooser for a new one, and the Bot page's tile", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const made = await make(stack, cookies, `Smoke all ${tag()}`);
  const openAll = async (each: Page) => {
    await each.goto("/routines");
    await expect(
      each.locator(`main [data-bot="${fixtures.bora}"][data-routine="${made.id}"]`),
    ).toBeVisible({
      timeout: 60_000,
    });
  };
  try {
    await openAll(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await capture("all-routines", openAll);

    const chooser = async (each: Page) => {
      await openAll(each);
      await each.locator('[data-action="new-routine"]').click();
      await expect(
        sheet(each).locator(`a[href="/bots/${fixtures.bora}/routines?new=true"]`),
      ).toBeVisible();
    };
    await capture("all-routines-new", chooser);
    await chooser(page);
    await sheet(page).locator(`a[href="/bots/${fixtures.bora}/routines?new=true"]`).click();
    await expect(sheet(page).locator('[data-preset="morning-brief"]')).toBeVisible({
      timeout: 60_000,
    });

    await page.goto(`/bots/${fixtures.bora}/about`);
    const tile = page.locator(`main a[href="/bots/${fixtures.bora}/routines"]`);
    await expect(tile).toBeVisible({ timeout: 60_000 });
    await expect(tile, "the tile counts the routines that are on").toHaveAccessibleName(/\d/, {
      timeout: 60_000,
    });
    await tile.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}/routines$`));
  } finally {
    await cleanUp(stack, cookies);
  }
});

test("every Bot's routines on a calendar: next week lists the run ahead, and a month opens as a grid", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const made = await make(stack, cookies, `Smoke calendar ${tag()}`);
  const run = (each: Page) =>
    each
      .locator(`main [data-calendar-day] a[href="/bots/${fixtures.bora}/routines/${made.id}"]`)
      .first();
  const pick = (each: Page, value: string) =>
    each.locator(`main label:has(> input[type="radio"][value="${value}"])`).click();
  // Next week is wholly ahead, so its Monday, Wednesday and Friday runs all show.
  const openWeek = async (each: Page) => {
    await each.goto("/routines");
    // The view switch beside the title, or on a phone the bar's calendar.
    await each
      .locator(
        'main label:has(> input[type="radio"][value="calendar"]), header a[data-view="calendar"]',
      )
      .first()
      .click();
    await expect(each).toHaveURL(/view=calendar/);
    await each.getByRole("button", { name: /^(Next week|Sonraki hafta)$/ }).click();
    await expect(run(each)).toBeVisible({ timeout: 60_000 });
  };
  try {
    await openWeek(page);
    await capture("routines-calendar-week", openWeek);

    const openMonth = async (each: Page) => {
      await openWeek(each);
      await pick(each, "month");
      await expect(each.locator("main button[data-day]").nth(27)).toBeVisible();
    };
    await openMonth(page);
    await expect(page).toHaveURL(/span=month/);
    await capture("routines-calendar-month", openMonth);
    await pick(page, "day");
    await expect(page).toHaveURL(/span=day/);

    // Two Bots share a job ID while a third computer can't report its routines.
    await page.route(/\/rpc\/routines\/all/, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as {
        json: { routines: (Made & { botId: string })[]; offline: string[] };
      };
      const original = body.json.routines.find(
        (r) => r.botId === fixtures.bora && r.id === made.id,
      );
      if (!original) throw new Error("Missing calendar routine");
      body.json.routines = [original, { ...original, botId: fixtures.ada }];
      body.json.offline = [fixtures.main];
      await route.fulfill({ response, json: body });
    });
    await openWeek(page);
    await expect(
      page
        .locator(`main [data-calendar-day] a[href="/bots/${fixtures.ada}/routines/${made.id}"]`)
        .first(),
    ).toBeVisible();
    await expect(page.locator("#routines-unavailable")).toBeVisible();
    await expect(page.locator("#routines-stopped")).toHaveCount(0);
  } finally {
    await cleanUp(stack, cookies);
  }
});

test("a routine set up in chat runs at its time, and its result shows in the Bot's chat", async ({
  page,
  owner,
  stack,
}, info) => {
  test.setTimeout(360_000);
  const cookies = await cookiesOf(owner);
  const name = `Smoke soon ${tag()}`;
  const log = page.getByRole("log");
  type Listed = Made & {
    botId: string;
    status: string;
    lastRun: { at: number; outcome: string | null } | null;
    delivery: { chat: boolean; channels: string[] };
  };
  const find = async () => {
    const list = (await rpc(stack, "routines/list", { botId: fixtures.bora }, cookies, 60_000)) as {
      routines: Listed[];
    };
    return list.routines.find((routine) => routine.name === name);
  };
  try {
    await settleChat(page, fixtures.bora);
    // The Bot sets it up with Novogent's own action and reviews each result in its chat.
    const composer = page.locator("#composer");
    await composer.fill(`Every quarter of an hour, please [[scenario: routine-soon ${name}]]`);
    await composer.press("Enter");
    await expect(
      log.locator("article").filter({ hasText: `I set up the routine ${name}` }),
    ).toBeVisible({ timeout: 90_000 });
    await expect.poll(async () => (await find())?.status ?? null, { timeout: 60_000 }).toBe("on");
    const made = await find();
    if (!made) throw new Error("Missing scheduled routine");
    expect(made.botId).toBe(fixtures.bora);
    expect(made.delivery.chat, "the routine's page says its results come to this chat").toBe(true);
    const listed = (await rpc(
      stack,
      "routines/list",
      { botId: fixtures.bora },
      cookies,
      60_000,
    )) as {
      scheduler: { running: boolean };
      offline: string[];
    };
    expect(listed.offline).toEqual([]);
    expect(listed.scheduler.running, "Hermes's scheduler runs on the development Hermes").toBe(
      true,
    );
    const jobs = join(devHermesHome, "profiles", "bora", "cron", "jobs.json");
    if (existsSync(jobs)) {
      const stored: unknown = JSON.parse(readFileSync(jobs, "utf8"));
      const list: unknown[] = Array.isArray(stored)
        ? stored
        : typeof stored === "object" &&
            stored !== null &&
            "jobs" in stored &&
            Array.isArray(stored.jobs)
          ? stored.jobs
          : [];
      const job = list.find(
        (each) => typeof each === "object" && each !== null && "id" in each && each.id === made.id,
      );
      await info.attach("job", {
        body: JSON.stringify({ present: Boolean(job), chat: made.delivery.chat }),
        contentType: "application/json",
      });
    }

    // A Bot sets no more than four runs an hour; the person may choose every minute.
    await rpc(
      stack,
      "routines/update",
      { botId: made.botId, routineId: made.id, when: { kind: "every", minutes: 1 } },
      cookies,
      60_000,
    );
    // Hermes's scheduler checks every minute; the first run comes within two.
    await expect
      .poll(async () => (await find())?.lastRun?.outcome ?? null, {
        timeout: 200_000,
        intervals: [5_000],
      })
      .toBe("ok");
    // Hermes writes the result into the chat as a note. The card must contain this run's
    // reply, even when the chat already holds replies from earlier smoke runs.
    const result = log.locator(`article[data-routine-result="${name}"]`);
    const summary = result.locator("[data-result-peek]").filter({ hasText: "Fake reply" });
    await expect(result, "the result arrives in the open chat").toBeVisible({ timeout: 30_000 });
    await expect(summary).toBeVisible();
    const runs = (await rpc(
      stack,
      "routines/recentRuns",
      { botId: made.botId },
      cookies,
      60_000,
    )) as {
      botId: string;
      routineId: string;
      routine: string;
      outcome: string;
      output: string | null;
    }[];
    expect(
      runs.some(
        (run) =>
          run.botId === made.botId &&
          run.routineId === made.id &&
          run.routine === name &&
          run.outcome === "ok" &&
          run.output?.includes("Fake reply"),
      ),
      "the successful run belongs to the routine in this Bot's chat",
    ).toBe(true);
    await page.reload();
    await expect(result.first(), "the result stays in the Bot's chat").toBeVisible({
      timeout: 60_000,
    });
    await expect(summary.first()).toBeVisible();
    const history = (await rpc(
      stack,
      "bots/history",
      { botId: made.botId, limit: 6 },
      cookies,
    )) as {
      items: { kind: string; via?: string; routine?: string; text?: string }[];
    };
    expect(
      history.items.some(
        (item) =>
          item.kind === "message" &&
          item.via === "routine" &&
          item.routine === name &&
          item.text?.includes("Fake reply"),
      ),
      "the stored chat received the result from this routine",
    ).toBe(true);
  } finally {
    await cleanUp(stack, cookies);
  }
});

test("a routine's webhook is set up on its page, a signed call runs the routine, and off or unsigned calls are refused", async ({
  page,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const made = await make(stack, cookies, `Smoke hook ${tag()}`);
  const hookOf = () =>
    rpc(
      stack,
      "routines/hook",
      { botId: fixtures.bora, routineId: made.id },
      cookies,
      60_000,
    ) as Promise<{
      listener: string;
    }>;
  const runs = page.locator('main section[aria-labelledby="routine-runs"] ol > li');
  try {
    await page.goto(`/bots/${fixtures.bora}/routines/${made.id}`);
    await page.locator("[data-action=hook-set-up]").click({ timeout: 60_000 });
    await sheet(page).locator("[data-field=rule-field]").fill("note");
    await sheet(page).locator("[data-field=rule-words]").fill("finished, done");
    await sheet(page).locator("[data-action=hook-save]").click();
    const secret =
      (await page.locator("[data-hook-secret]").textContent({ timeout: 90_000 })) ?? "";
    const address = (await page.locator("[data-hook-address]").textContent()) ?? "";
    expect(secret.length, "a made secret is 32 random bytes").toBeGreaterThanOrEqual(43);
    // The smoke stack serves the web app in development, which calls the server at the address it
    // was opened at; Vite forwards `/hooks/` to the server, so the calls below take that path too.
    expect(address).toBe(`${stack.web}/hooks/${fixtures.bora}/${made.id}`);

    // Hermes restarts messaging to start its listener only while no Bot is busy; the owner can.
    await expect
      .poll(
        async () => {
          const { listener } = await hookOf();
          if (listener === "waiting")
            await rpc(stack, "messaging/restartGateway", { botId: fixtures.bora }, cookies, 60_000);
          return listener;
        },
        { timeout: 120_000, intervals: [3000] },
      )
      .toBe("listening");

    await expect(page.locator("[data-hook-rules] li")).toHaveCount(1);

    const signed = (note = "the build finished") => {
      const body = JSON.stringify({ event_type: "smoke", note });
      const at = String(Math.floor(Date.now() / 1000));
      const signature = createHmac("sha256", secret).update(`${at}.${body}`).digest("hex");
      return fetch(address, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-webhook-timestamp": at,
          "x-webhook-signature-v2": signature,
          "x-request-id": randomBytes(8).toString("hex"),
        },
        body,
      });
    };
    const unsigned = await fetch(address, { method: "POST", body: "{}" });
    expect(unsigned.status, "Hermes answers an unsigned call as an unknown route").toBe(404);
    expect((await signed("the build broke")).status, "a filtered call is no error").toBe(200);
    expect((await signed()).status).toBe(202);
    await page.reload();
    const calls = page.locator("[data-routine-calls] li");
    await expect(calls.nth(0)).toHaveAttribute("data-call", "started", { timeout: 30_000 });
    await expect(calls.nth(1)).toHaveAttribute("data-call", "skipped");
    await expect(calls.nth(1), "it names the condition the call missed").toContainText("finished");
    await expect(calls.nth(2)).toHaveAttribute("data-call", "refused");
    await expect(runs.first(), "the webhook ran the routine on the fake model").toContainText(
      "Fake reply",
      { timeout: 120_000 },
    );

    const ran = await runs.count();
    await page.locator("[data-action=hook-try]").click();
    await sheet(page).locator("textarea").fill("not JSON");
    await expect(sheet(page).locator("[data-action=hook-try-send]")).toBeDisabled();
    await sheet(page).locator("textarea").fill('{ "note": "a sample" }');
    await sheet(page).locator("[data-action=hook-try-send]").click();
    await expect(sheet(page).getByRole("alert")).toContainText("finished", { timeout: 30_000 });
    await sheet(page).locator("textarea").fill('{ "note": "it finished" }');
    await sheet(page).locator("[data-action=hook-try-send]").click();
    await expect(sheet(page)).toBeHidden({ timeout: 30_000 });
    await expect(runs, "a trial call runs the routine").toHaveCount(ran + 1, { timeout: 120_000 });

    const off = page.waitForResponse(/\/rpc\/routines\/setHookOn/);
    await page.locator('[data-hook] [role="switch"]').click();
    expect((await off).ok()).toBe(true);
    await expect(page.locator("[data-hook]")).toHaveAttribute("data-hook", "off");
    expect((await signed()).status, "an off webhook refuses even a signed call").toBe(403);
  } finally {
    await cleanUp(stack, cookies);
  }
});

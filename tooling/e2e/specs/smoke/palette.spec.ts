import { randomBytes } from "node:crypto";

import type { Locator, Page } from "@playwright/test";

import { expectWritten } from "../../src/chat.ts";
import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import { resetAppearance, rpc, type StateCookie } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Search and commands, opened from anywhere with Ctrl+K (the stack's Chromium runs on Linux, so
// the platform's modifier is Ctrl), from the sidebar's bar from 900 px and from the home's bar on
// phones. Signed in as the run's owner with the development Hermes's Bots: the main Bot, ada and
// bora. Elements are found by role, id and data attributes, so the specs hold in both languages.

const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const SEARCH = /\/rpc\/roster\/search/;
const ROUTINES = /\/rpc\/routines\/all/;

const dialog = (page: Page) => page.locator("dialog[data-palette-layer][open]");
// The palette's own field: the filters under it are comboboxes too.
const field = (page: Page) => dialog(page).locator('input[role="combobox"][enterkeyhint="go"]');
const option = (page: Page, id: string) => dialog(page).locator(`[data-palette-option="${id}"]`);
const group = (page: Page, index: number) => dialog(page).getByRole("group").nth(index);
const composer = (page: Page) => page.locator("#composer");
const tag = () => randomBytes(3).toString("hex");

async function cookiesOf(owner: { session(): Promise<{ cookies: StateCookie[] }> }) {
  return (await owner.session()).cookies;
}

/** The home with the roster drawn, so the palette has its Bots. */
async function openHome(page: Page): Promise<void> {
  await page.goto("/");
  await expect(
    page.locator(`a[data-roster-link="${fixtures.ada}"]`).filter({ visible: true }),
  ).toBeVisible({
    timeout: 60_000,
  });
}

async function openPalette(page: Page): Promise<void> {
  await page.keyboard.press("Control+k");
  await expect(field(page)).toBeFocused();
}

/** The id of the highlighted option, read through the field's aria-activedescendant. */
async function activeOption(page: Page): Promise<string | null> {
  const id = await field(page).getAttribute("aria-activedescendant");
  if (!id) return null;
  return page.evaluate((each) => document.getElementById(each)?.dataset.paletteOption ?? null, id);
}

test("Ctrl+K opens the palette over a chat without taking its text, and arrows, Enter and Esc drive it", async ({
  page,
  capture,
}) => {
  await page.setViewportSize(WIDE);
  await page.goto(`/bots/${fixtures.ada}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
  await composer(page).fill("half a thought");
  await composer(page).focus();

  // Opened while typing: the field takes the keys, the composer keeps its text.
  await openPalette(page);
  await expect(
    option(page, `bot:${fixtures.ada}:about`),
    "the Bot on screen leads the suggestions",
  ).toBeVisible();
  await page.keyboard.press("Alt+ArrowDown");
  await expect(page, "the roster's walk waits while the palette is open").toHaveURL(
    new RegExp(`/bots/${fixtures.ada}$`),
  );
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(composer(page)).toBeFocused();
  await expectWritten(composer(page), "half a thought");

  // A page by keyboard: the first match is highlighted, arrows move and wrap, Enter opens.
  await openPalette(page);
  await field(page).fill("sett");
  await expect(option(page, "page:settings")).toBeVisible();
  expect(await activeOption(page)).toBe("page:settings");
  await page.keyboard.press("ArrowUp");
  const wrapped = await activeOption(page);
  await page.keyboard.press("ArrowDown");
  expect(await activeOption(page)).toBe("page:settings");
  expect(wrapped).not.toBeNull();
  await page.keyboard.press("Enter");
  // A wide window goes on from Settings to its first section.
  await expect(page).toHaveURL(/\/settings(\/models)?$/);
  await expect(dialog(page)).toHaveCount(0);

  // Opened again with nothing typed, the settings just opened are among the recent entries.
  await openPalette(page);
  await expect(group(page, 0).locator('[data-palette-option="page:settings"]')).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(dialog(page), "Ctrl+K again closes it").toHaveCount(0);

  await capture("palette-open", async (each) => {
    await each.goto(`/bots/${fixtures.ada}`);
    await expect(composer(each)).toBeVisible({ timeout: 60_000 });
    await openPalette(each);
    await expect(option(each, `bot:${fixtures.ada}:about`)).toBeVisible();
  });
});

test("pages and single settings are found by name in both languages, and a setting opens lit with the focus on it", async ({
  page,
  owner,
  stack,
}) => {
  const expectFirst = async (query: string, id: string) => {
    await field(page).fill(query);
    await expect(option(page, id)).toBeVisible();
    expect(await activeOption(page), `the first result for ${query}`).toBe(id);
  };
  try {
    await page.setViewportSize(WIDE);
    await openHome(page);
    await openPalette(page);
    await expectFirst("backup", "page:section.backups");
    await expectFirst("budget", "page:menu.budget");
    await expectFirst("board", "page:menu.board");
    await expectFirst("quiet hours", "setting:quietHours");

    await expectFirst("hour region", "setting:timeZone");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/settings\/profile#settings-time-zone$/);
    const row = page.locator("#settings-time-zone");
    await expect(row).toHaveAttribute("data-arrived", "", { timeout: 30_000 });
    await expect(row).toBeInViewport();
    expect(await row.evaluate((each) => each.contains(document.activeElement))).toBe(true);
    await expect(row, "the light goes by itself").not.toHaveAttribute("data-arrived", "", {
      timeout: 10_000,
    });

    // A setting in another group of the policy page opens that group.
    await openPalette(page);
    await expectFirst("held sends", "setting:heldSends");
    await page.keyboard.press("Enter");
    await expect(page.locator("#hold-sends")).toBeInViewport({ timeout: 30_000 });

    await openPalette(page);
    await field(page).fill("türkçe");
    await option(page, "language:tr").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "tr");
    await openPalette(page);
    await expectFirst("yedek", "page:section.backups");
    await expectFirst("bütçe", "page:menu.budget");
    await expectFirst("pano", "page:menu.board");
    await expectFirst("sessiz saatler", "setting:quietHours");
  } finally {
    await page.goto("about:blank");
    await resetAppearance(stack, (await owner.session()).cookies);
  }
});

test("a Bot Chat and its topic each answer a search, and the topic's passage opens the topic", async ({
  page,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const word = `zebra${tag()}`;
  await rpc(stack, "bots/send", { botId: fixtures.ada, text: `remember the ${word}` }, cookies);
  const topic = (await rpc(
    stack,
    "topics/create",
    { botId: fixtures.ada, title: `Zebras ${word.slice(-4)}` },
    cookies,
  )) as { id: string };
  try {
    await rpc(
      stack,
      "bots/send",
      { botId: fixtures.ada, topic: topic.id, text: `the ${word} in a topic` },
      cookies,
    );
    // The palette keeps a search's answer a while, so it opens once the topic's message is found.
    await expect
      .poll(
        async () => {
          const found = (await rpc(stack, "roster/search", { query: word }, cookies)) as {
            matches?: { topic: { id: string } | null }[];
          };
          return found.matches?.some((match) => match.topic?.id === topic.id) ?? false;
        },
        { timeout: 90_000 },
      )
      .toBe(true);
    await page.setViewportSize(WIDE);
    await openHome(page);
    await openPalette(page);
    await field(page).fill(word);
    // Hermes's HTTP API starts on the first search.
    await expect(option(page, `message:${fixtures.ada}`).locator("mark").first()).toHaveText(word, {
      timeout: 90_000,
    });
    const inTopic = option(page, `message:${fixtures.ada}:${topic.id}`);
    await expect(inTopic).toContainText(`Zebras ${word.slice(-4)}`, { timeout: 90_000 });
    await inTopic.click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}\\?.*topic=${topic.id}`));
    await expect(
      page.getByRole("log").getByText(`the ${word} in a topic`, { exact: true }),
    ).toBeVisible({ timeout: 60_000 });
  } finally {
    await rpc(
      stack,
      "topics/archive",
      { botId: fixtures.ada, topic: topic.id, archived: true },
      cookies,
    );
  }
});

test("the filters leave the person's own words and find an older match, and an empty search asks the main Bot", async ({
  page,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const word = `ibis${tag()}`;
  const search = async (input: Record<string, unknown> = {}) =>
    (await rpc(stack, "roster/search", { query: word, ...input }, cookies)) as {
      matches: { from: string; at: number }[];
    };
  await rpc(stack, "bots/send", { botId: fixtures.ada, text: `first ${word}` }, cookies);
  await expect
    .poll(async () => (await search({ by: "me" })).matches.length, { timeout: 90_000 })
    .toBe(1);
  await rpc(stack, "bots/send", { botId: fixtures.ada, text: `second ${word}` }, cookies);
  // The fake model repeats the message, so both sides wrote the word.
  await expect
    .poll(async () => (await search({ by: "me" })).matches.length, { timeout: 90_000 })
    .toBe(2);
  await expect
    .poll(async () => (await search({ by: "bots" })).matches.length, { timeout: 90_000 })
    .toBeGreaterThan(0);
  const own = (await search({ by: "me" })).matches;
  expect(own.every((match) => match.from === "you")).toBe(true);
  expect((await search({ by: "me", botId: fixtures.bora })).matches).toHaveLength(0);
  expect((await search({ before: own.at(-1)?.at })).matches).toHaveLength(0);

  await page.setViewportSize(PHONE);
  await page.goto(`/bots/${fixtures.bora}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
  await openPalette(page);
  await field(page).fill(word);
  const filters = dialog(page).locator("[data-palette-filters]");
  await filters.locator('[data-filter="me"]').click({ timeout: 90_000 });
  await expect(filters.locator('[data-filter="me"]')).toHaveAttribute("aria-pressed", "true");
  await expect(dialog(page).locator("[data-palette-option]")).toHaveCount(2, { timeout: 30_000 });
  await expect(option(page, `message:${fixtures.ada}#2`)).toContainText(`first ${word}`);
  await filters.locator('[data-action="palette-period"]').click();
  await dialog(page).locator('[role="option"][data-value="days"]').click();
  await expect(filters.locator(".grid button")).toHaveCount(2);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const scanned = await scanAccessibility(page);
    expect(scanned, describeViolations(scanned)).toEqual([]);
  }

  // Nothing fits the filters: the question goes to the main Bot's composer and stays unsent.
  await page.emulateMedia({ colorScheme: null });
  const missing = `none${tag()}`;
  await field(page).fill(missing);
  await dialog(page).locator('[data-action="ask-main"]').click({ timeout: 90_000 });
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.main}(\\?|$)`));
  await expect(composer(page)).toContainText(missing, { timeout: 60_000 });
  await expect(page.getByRole("log").getByText(missing)).toHaveCount(0);
  await composer(page).fill("");
});

test("a topic is found by its title alone, archived or not, and a long list of topics narrows by name", async ({
  page,
  owner,
  stack,
}, info) => {
  const cookies = await cookiesOf(owner);
  const mark = tag();
  const made: string[] = [];
  const archive = (topic: string) =>
    rpc(stack, "topics/archive", { botId: fixtures.ada, topic, archived: true }, cookies);
  try {
    for (let at = 0; at < 9; at++) {
      const title = at === 0 ? `İzin ${mark}` : `Konu ${at} ${mark}`;
      const topic = (await rpc(
        stack,
        "topics/create",
        { botId: fixtures.ada, title },
        cookies,
      )) as { id: string };
      made.push(topic.id);
    }
    const [leave = "", second = ""] = made;

    // On a phone the sheet's field narrows the topics, and says when none is left.
    await page.setViewportSize(PHONE);
    await page.goto(`/bots/${fixtures.ada}`);
    await page.locator('[data-chat-bar-item="topics"]').click();
    const sheet = page.locator("dialog[open]");
    await expect(sheet.locator(`[data-topic="${second}"]`)).toBeVisible({ timeout: 60_000 });
    const filter = sheet.locator('[data-topic-filter] input[type="search"]');
    await filter.fill("izin");
    await expect(sheet.locator(`[data-topic="${leave}"]`)).toBeVisible();
    await expect(sheet.locator(`[data-topic="${second}"]`)).toHaveCount(0);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const scanned = await scanAccessibility(page);
      expect(scanned, describeViolations(scanned)).toEqual([]);
    }
    await filter.fill(`none${mark}`);
    await expect(sheet.locator("[data-topic-filter] [role=status]")).toContainText(`none${mark}`);
    await page.keyboard.press("Escape");
    await expect(filter, "Escape clears the words and keeps the sheet").toHaveValue("");

    // The Bot's row in the wide list: three topics, then more under a field that finds the rest.
    await page.emulateMedia({ colorScheme: null });
    await page.setViewportSize(WIDE);
    await page.goto(`/bots/${fixtures.ada}`);
    const more = page.locator(`[data-row-more-topics="${fixtures.ada}"]`).filter({ visible: true });
    await more.click({ timeout: 60_000 });
    const row = page.locator("ul:has([data-topic-filter])").filter({ visible: true });
    await row.locator('input[type="search"]').fill(`izin ${mark}`);
    await expect(row.locator("[data-row-topic]")).toHaveCount(1);
    await expect(row.locator(`[data-row-topic="${leave}"]`)).toBeVisible();
    await page.screenshot({ path: info.outputPath("row-filter.png") });
    await row.locator('input[type="search"]').fill("");
    await page.screenshot({ path: info.outputPath("row-more.png") });

    // The header's Topics opens a panel with the same field; Enter opens the first match, and the
    // track beside it opens the side panel at the routines.
    await page.locator('[data-menu="topics"]').click();
    const panel = page.locator("[data-topics-panel]");
    const wideFilter = panel.locator('input[type="search"]');
    await expect(wideFilter).toBeFocused({ timeout: 30_000 });
    await page.screenshot({ path: info.outputPath("topics-all.png") });
    await wideFilter.fill(`izin ${mark}`);
    await expect(panel.locator(`a[data-topic="${second}"]`)).toHaveCount(0);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const scanned = await scanAccessibility(page);
      expect(scanned, describeViolations(scanned)).toEqual([]);
      await page.screenshot({ path: info.outputPath(`topics-${colorScheme}.png`) });
    }
    await wideFilter.press("Enter");
    await expect(page).toHaveURL(new RegExp(`topic=${leave}`));
    await expect(panel).toHaveCount(0);
    const routines = page.locator('[data-tool="routines"]');
    await routines.click();
    await expect(page.locator('aside[data-chat-panel="routines"]')).toBeVisible();
    await expect(routines).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: info.outputPath("chat-track.png") });
    await routines.click();
    await page.emulateMedia({ colorScheme: null });

    await archive(leave);
    made.shift();
    await openHome(page);
    await openPalette(page);
    await field(page).fill(`izin ${mark}`);
    const found = option(page, `topic:${fixtures.ada}:${leave}`);
    await expect(found.locator("mark").first()).toHaveText(`İzin ${mark}`, {
      timeout: 90_000,
    });
    await expect(option(page, `message:${fixtures.ada}:${leave}`)).toHaveCount(0);
    await found.click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}\\?.*topic=${leave}`));
  } finally {
    for (const topic of made) await archive(topic);
  }
});

test("a search finds Bots, commands, pages, routines and chat passages, and a passage opens on its message", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = await cookiesOf(owner);
  const word = `heron${tag()}`;
  const name = `Palette smoke ${tag()}`;
  await rpc(
    stack,
    "bots/send",
    { botId: fixtures.ada, text: `remember the ${word} by the river` },
    cookies,
  );
  const made = (await rpc(
    stack,
    "routines/create",
    {
      botId: fixtures.ada,
      name,
      when: { kind: "time", hour: 3, minute: 15, days: [1, 3, 5] },
      timezone: "Europe/Istanbul",
      from: { kind: "own", instruction: `Count the ${word} birds in one line.` },
    },
    cookies,
    60_000,
  )) as { id: string };

  try {
    await page.setViewportSize(WIDE);
    await openHome(page);

    // A Bot by name, its commands, and a page.
    await openPalette(page);
    await field(page).fill("ada");
    await expect(option(page, `chat:${fixtures.ada}`)).toBeVisible();
    await expect(option(page, `bot:${fixtures.ada}:routines`)).toBeVisible();
    await expect(option(page, `chat:${fixtures.ada}`).locator("mark")).toHaveText("ada");

    // A routine by what it does, and the passage of the chat with the searched word marked.
    await field(page).fill(word);
    await expect(option(page, `routine:${fixtures.ada}:${made.id}`)).toBeVisible({
      timeout: 30_000,
    });
    const passage = option(page, `message:${fixtures.ada}`);
    // Hermes's HTTP API starts on the first search.
    await expect(passage.locator("mark").first()).toHaveText(word, { timeout: 90_000 });
    await capture("palette-messages", async (each) => {
      await openHome(each);
      await openPalette(each);
      await field(each).fill(word);
      await expect(option(each, `message:${fixtures.ada}`).locator("mark").first()).toBeVisible({
        timeout: 90_000,
      });
    });

    // Opening the passage lands on its message with the searched word marked.
    await passage.click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}\\?seek=`));
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const marks = CSS.highlights.get("palette-seek");
            const log = document.querySelector("[role='log']");
            if (!marks || !log) return false;
            const range = [...marks][0];
            if (!(range instanceof Range)) return false;
            const box = range.getBoundingClientRect();
            const view = log.getBoundingClientRect();
            return (
              range.toString().toLowerCase().includes("heron") &&
              box.top >= view.top &&
              box.bottom <= view.bottom
            );
          }),
        { timeout: 60_000 },
      )
      .toBe(true);
    // The marks go once the person carries on.
    await page.keyboard.press("Shift");
    expect(await page.evaluate(() => CSS.highlights.has("palette-seek"))).toBe(false);

    // Another Bot has the same routine ID, while the main Bot is unavailable.
    await page.route(ROUTINES, (route) =>
      route.fulfill({
        json: {
          json: {
            routines: [made, { ...made, botId: fixtures.bora }],
            scheduler: { running: true },
            offline: [fixtures.main],
          },
        },
      }),
    );
    await openHome(page);
    await openPalette(page);
    await field(page).fill(name);
    await expect(option(page, `routine:${fixtures.bora}:${made.id}`)).toBeVisible();
    await expect(dialog(page).getByRole("group").getByRole("status")).toBeVisible();
    await option(page, `routine:${fixtures.ada}:${made.id}`).click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}/routines/${made.id}$`));
  } finally {
    await rpc(stack, "routines/remove", { botId: fixtures.ada, routineId: made.id }, cookies);
  }
});

test("nothing found says so, and each searched section loads and fails on its own", async ({
  page,
  capture,
}) => {
  await page.setViewportSize(WIDE);
  await openHome(page);

  await openPalette(page);
  await field(page).fill("qqxqzzv");
  await expect(dialog(page).getByText(/qqxqzzv/)).toBeVisible({ timeout: 90_000 });
  await expect(dialog(page).getByRole("listbox")).toHaveCount(0);
  await capture("palette-none", async (each) => {
    await openHome(each);
    await openPalette(each);
    await field(each).fill("qqxqzzv");
    await expect(dialog(each).getByText(/qqxqzzv/)).toBeVisible({ timeout: 90_000 });
  });
  await page.keyboard.press("Escape");

  // Held: the chats show their own loading row while the pages and commands are already there.
  const held: (() => void)[] = [];
  await page.route(SEARCH, (route) => {
    held.push(() => void route.continue().catch(() => undefined));
  });
  await openPalette(page);
  await field(page).fill("set");
  await expect(option(page, "page:settings")).toBeVisible();
  await expect(dialog(page).locator('section[aria-busy="true"]')).toHaveCount(1, {
    timeout: 10_000,
  });
  await capture(
    "palette-loading",
    async (each) => {
      await each.route(SEARCH, () => undefined);
      await openHome(each);
      await openPalette(each);
      await field(each).fill("set");
      await expect(dialog(each).locator('section[aria-busy="true"]')).toHaveCount(1, {
        timeout: 10_000,
      });
    },
    { ignore: SEARCH },
  );
  await page.keyboard.press("Escape");
  await page.unroute(SEARCH);
  for (const release of held) release();

  // Refused: the chats say so with a retry, the rest still answers, and the retry asks again.
  await page.route(SEARCH, (route) => route.fulfill({ status: 500, body: "{}" }));
  await openPalette(page);
  await field(page).fill("set");
  const retry = dialog(page).locator('[role="option"][id$="retry%3Amessages"]');
  await expect(retry).toBeVisible({ timeout: 10_000 });
  await expect(option(page, "page:settings")).toBeVisible();
  await capture("palette-failed", async (each) => {
    await each.route(SEARCH, (route) => route.fulfill({ status: 500, body: "{}" }));
    await openHome(each);
    await openPalette(each);
    await field(each).fill("set");
    await expect(each.locator('dialog[open] [role="option"][id$="retry%3Amessages"]')).toBeVisible({
      timeout: 10_000,
    });
  });
  await page.unroute(SEARCH);
  await retry.click();
  await expect(retry).toHaveCount(0, { timeout: 90_000 });
  await expect(dialog(page), "a retry keeps the palette open").toHaveCount(1);
  await page.keyboard.press("Escape");

  // Routines that cannot load fail in their section only.
  await page.route(ROUTINES, (route) => route.fulfill({ status: 500, body: "{}" }));
  await page.reload();
  await expect(
    page.locator(`a[data-roster-link="${fixtures.ada}"]`).filter({ visible: true }),
  ).toBeVisible({
    timeout: 60_000,
  });
  await openPalette(page);
  await field(page).fill("ada");
  await expect(dialog(page).locator('[role="option"][id$="retry%3Aroutines"]')).toBeVisible({
    timeout: 10_000,
  });
  await expect(option(page, `chat:${fixtures.ada}`)).toBeVisible();
  await page.unroute(ROUTINES);
});

test("commands switch the theme, the text size and the language", async ({
  page,
  owner,
  stack,
}) => {
  await page.setViewportSize(WIDE);
  await openHome(page);
  const html = page.locator("html");
  try {
    await switchByCommands(page, html);
  } finally {
    // The choices are the owner's on every device; later tests follow their own browser again.
    await page.goto("about:blank");
    await resetAppearance(stack, (await owner.session()).cookies);
  }
});

async function switchByCommands(page: Page, html: Locator): Promise<void> {
  await openPalette(page);
  await field(page).fill("dark");
  await expect(option(page, "theme:dark")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(html).toHaveClass(/(^|\s)dark(\s|$)/);

  await openPalette(page);
  await field(page).fill("dark");
  await expect(
    option(page, "theme:dark").locator("svg.text-accent"),
    "the theme in use is ticked",
  ).toHaveCount(1);
  await page.keyboard.press("Escape");

  await openPalette(page);
  await field(page).fill("larg");
  await option(page, "text-size:largest").click();
  await expect(html).toHaveAttribute("data-text-size", "largest");

  await openPalette(page);
  await field(page).fill("türkçe");
  await option(page, "language:tr").click();
  await expect(html).toHaveAttribute("lang", "tr");
  // The Turkish words find the same command.
  await openPalette(page);
  await field(page).fill("koyu");
  await expect(option(page, "theme:dark")).toBeVisible();
  await field(page).fill("menüyü düzenle");
  await option(page, "edit-menu").click();
  await expect(page.locator("[data-menu-editor]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-menu-editor]")).toHaveCount(0);
}

test("Ctrl+N makes a Bot, Ctrl+/ lists every shortcut, and Stop ends a Bot's reply", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  await page.setViewportSize(WIDE);
  await page.goto(`/bots/${fixtures.ada}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
  // The frame offers a new Bot once the roster said the person may make one; the keys do too.
  await expect(page.locator('[data-menu="new"]')).toBeVisible();
  await composer(page).focus();
  await page.keyboard.press("Control+n");
  await expect(page).toHaveURL(/\/bots\/new$/);

  await page.keyboard.press("Control+/");
  const sheet = page.locator("dialog[open]").filter({ has: page.locator("[data-palette-layer]") });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator("kbd").first()).toBeVisible();
  await capture("shortcuts", async (each) => {
    await each.goto(`/bots/${fixtures.ada}`);
    await expect(composer(each)).toBeVisible({ timeout: 60_000 });
    await each.keyboard.press("Control+/");
    await expect(each.locator("dialog[open] [data-palette-layer]")).toBeVisible();
  });
  // Ctrl+K from the help goes straight to the palette; Esc closes the top layer.
  await page.keyboard.press("Control+k");
  await expect(field(page)).toBeFocused();
  await expect(sheet).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);

  // A held turn in bora's chat: the palette offers to stop it, and stopping ends it.
  const cookies = await cookiesOf(owner);
  await rpc(
    stack,
    "bots/send",
    { botId: fixtures.bora, text: "Tidy up [[scenario: steps hold]]" },
    cookies,
  );
  await openHome(page);
  await expect
    .poll(
      async () => {
        await openPalette(page);
        await field(page).fill("bora");
        const found = await option(page, `stop:${fixtures.bora}`).count();
        await page.keyboard.press("Escape");
        return found;
      },
      { timeout: 60_000, intervals: [1_000] },
    )
    .toBe(1);
  await openPalette(page);
  await field(page).fill("stop bora");
  await option(page, `stop:${fixtures.bora}`).click();
  await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(
      async () => {
        await openPalette(page);
        await field(page).fill("bora");
        const found = await option(page, `stop:${fixtures.bora}`).count();
        await page.keyboard.press("Escape");
        return found;
      },
      { timeout: 100_000, intervals: [2_000] },
    )
    .toBe(0);
});

test("on a phone the home's bar opens a full-screen sheet without keyboard hints", async ({
  browser,
  owner,
  stack,
}, info) => {
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: await owner.session(),
    viewport: PHONE,
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    await openHome(page);
    await page.locator("[data-palette-open]").filter({ visible: true }).tap();
    await expect(field(page)).toBeFocused();
    const box = await dialog(page).boundingBox();
    expect(box?.width).toBeCloseTo(PHONE.width, 0);
    expect(box?.height).toBeCloseTo(PHONE.height, 0);
    await expect(dialog(page).locator("kbd"), "no key caps on touch").toHaveCount(0);
    await field(page).fill("keyb");
    await expect(option(page, "shortcuts"), "no shortcut help on touch").toHaveCount(0);
    await dialog(page).getByRole("button").tap();
    await expect(dialog(page)).toHaveCount(0);

    await page.locator("[data-palette-open]").filter({ visible: true }).tap();
    await field(page).fill("ada");
    await option(page, `chat:${fixtures.ada}`).tap();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`));
  } finally {
    await context.close();
  }
  unreached(
    info,
    "palette-offline",
    "the stack cannot take the server away mid-run; an unreachable roster shows the Bots' retry row, which the failed searches above stand for",
  );
});

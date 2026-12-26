import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";

import { rpc, type StateCookie } from "../../src/account.ts";
import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import { unreached } from "../../src/capture.ts";
import { steerLiveStream } from "../../src/live-socket.ts";
import { openNamesakes } from "../../src/roster.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The home and the gallery of every Bot, signed in as the run's owner, with the
// development Hermes's Bots: the main Bot, ada and bora. Phones show the roster
// on the home; from 900 px it moves to the sidebar and the home pane gives the
// main Bot work and shows who waits. Live states are reached through the fake
// model's scripted turns.

const PHONE = { width: 390, height: 844 };

/** The visible link to a Bot's chat: in the phone home's list, or in the sidebar from 900 px. */
const botLink = (page: Page, bot: string) =>
  page.locator(`a[data-roster-link="${bot}"]`).filter({ visible: true });
/** A row's face: the button laid over the row that opens what the Bot is doing now. */
const facePeek = (page: Page, bot: string) =>
  page.locator(`[data-face-peek="${bot}"]`).filter({ visible: true });
const rowFace = (page: Page, bot: string) => facePeek(page, bot).locator(".ng-face");
const nowPanel = (page: Page, bot: string) => page.locator(`[data-now="${bot}"]`);
/** The lime tag on a waiting Bot's row that names what it waits for. */
const waitingTag = (page: Page, bot: string) => botLink(page, bot).locator("[data-need]");
const filter = (page: Page, name: string) =>
  page.locator(`[data-filter="${name}"]`).filter({ visible: true });

async function openHome(page: Page): Promise<void> {
  await page.goto("/");
  await expect(botLink(page, fixtures.ada)).toBeVisible({ timeout: 60_000 });
}

/** The value at `path` inside parsed JSON, or undefined. */
const at = (value: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>(
    (current, key) =>
      typeof current === "object" && current !== null ? Reflect.get(current, key) : undefined,
    value,
  );

/** The Bots of the first ready roster on the live stream the web app listens to, as parsed JSON. */
async function readyBots(stack: StackUrls, cookies: readonly StateCookie[]): Promise<unknown[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    const response = await fetch(`${stack.server}/rpc/live/watch`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: stack.web,
        cookie: cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; "),
      },
      body: "{}",
      signal: controller.signal,
    });
    if (!response.body) throw new Error("The live stream answered without a body.");
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return [];
      text += value;
      for (const line of text.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const roster = at(JSON.parse(line.slice(5)), "json", "roster");
        const bots = at(roster, "bots");
        if (at(roster, "status") === "ready" && Array.isArray(bots)) return bots;
      }
    }
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

/** The ids of a Bot's open asks, so the spec can answer a question it raised. */
async function asksOf(
  stack: StackUrls,
  cookies: readonly StateCookie[],
  bot: string,
): Promise<string[]> {
  const entry = (await readyBots(stack, cookies)).find((each) => at(each, "bot", "id") === bot);
  const asks = at(entry, "live", "asks");
  return Array.isArray(asks) ? asks.map((ask) => String(at(ask, "id"))) : [];
}

test("namesakes on the phone keep their faces, activity and chat links", async ({
  page,
  stack,
  owner,
}) => {
  await page.setViewportSize(PHONE);
  await openNamesakes(page, stack, owner, fixtures);
});

test("a phone's chat has the Bot's topics, routines, panel and what to start under its composer", async ({
  page,
  owner,
  stack,
}, info) => {
  const { cookies } = await owner.session();
  await page.setViewportSize(PHONE);
  await page.goto(`/bots/${fixtures.ada}`);
  const bar = page.locator("[data-chat-bar]");
  const item = (name: string) => bar.locator(`[data-chat-bar-item="${name}"]`);
  await expect(bar.getByRole("button")).toHaveCount(5, { timeout: 60_000 });
  for (const button of await bar.getByRole("button").all())
    await expect(button).toHaveAccessibleName(/\S/);
  await expect(item("main")).toHaveAttribute("aria-current", "page");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
    await page.screenshot({ path: info.outputPath(`chat-bar-${colorScheme}.png`) });
  }

  // Routines and the panel open the drawer at their tab.
  for (const [name, tab] of [
    ["routines", "routines"],
    ["panel", "work"],
  ] as const) {
    await item(name).click();
    await expect(page.locator(`[data-chat-drawer][data-chat-panel="${tab}"]`)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-chat-drawer]")).toHaveCount(0);
  }

  // "+" gives this Bot a task or a routine, and starts a topic, which the bar then marks.
  await item("add").click();
  await page.screenshot({ path: info.outputPath("chat-bar-add.png") });
  await page.locator('[data-action="give-task"]').click();
  await expect(
    page.locator("dialog[open]").locator(`[data-give-who="${fixtures.ada}"] input`),
  ).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await item("add").click();
  await page.locator('[data-action="new-routine"]').click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await item("add").click();
  await page.locator('[data-action="new-topic"]').click();
  await expect(page).toHaveURL(/[?]topic=/, { timeout: 30_000 });
  const topic = new URL(page.url()).searchParams.get("topic") ?? "";
  try {
    await expect(item("topics")).toHaveAttribute("aria-current", "page");
    await item("main").click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`));
    await expect(item("main")).toHaveAttribute("aria-current", "page");
  } finally {
    await rpc(stack, "topics/archive", { botId: fixtures.ada, topic, archived: true }, cookies);
  }
});

test("a phone's chat and its sheets stay clear of the home indicator and the camera", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await page.goto(`/bots/${fixtures.ada}`);
  // Without it an iPhone reports every inset as 0.
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    "content",
    /viewport-fit=cover/,
  );
  const cdp = await page.context().newCDPSession(page);
  const bar = page.locator("[data-chat-bar]");
  await expect(bar).toBeVisible({ timeout: 60_000 });

  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { bottom: 34 } });
  await expect
    .poll(async () => {
      const box = await bar.boundingBox();
      return box ? PHONE.height - (box.y + box.height) : null;
    })
    .toBe(34);

  // On its side the camera takes the left edge.
  await page.setViewportSize({ width: PHONE.height, height: PHONE.width });
  await cdp.send("Emulation.setSafeAreaInsetsOverride", {
    insets: { left: 47, right: 47, bottom: 21 },
  });
  await expect.poll(async () => (await bar.boundingBox())?.x ?? 0).toBeGreaterThanOrEqual(47);
  await bar.locator('[data-chat-bar-item="routines"]').click();
  await expect
    .poll(
      async () => (await page.locator("[data-chat-drawer] [role=tablist]").boundingBox())?.x ?? 0,
      { timeout: 30_000 },
    )
    .toBeGreaterThanOrEqual(47);
});

test("the phone home lists the Bots, the main Bot first and then the newest conversation, and opens a chat by keyboard", async ({
  page,
  capture,
  owner,
  stack,
}, info) => {
  const { cookies } = await owner.session();
  await page.setViewportSize(PHONE);
  await openHome(page);
  await expect(botLink(page, fixtures.bora)).toBeVisible();
  await expect(botLink(page, fixtures.main)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  const order = await page
    .locator("a[data-roster-link]")
    .evaluateAll((links) => links.map((link) => link.getAttribute("data-roster-link") ?? ""));
  const known = new Map(
    (await readyBots(stack, cookies)).map((bot) => [
      String(at(bot, "bot", "id")),
      { at: Number(at(bot, "last", "at") ?? 0), section: at(bot, "sectionId") ?? null },
    ]),
  );
  // Each section keeps its own order, the main Bot first in its own; Bots in no section come
  // first, under no header.
  const rows = order.map((id) => ({ id, ...(known.get(id) ?? { at: 0, section: null }) }));
  for (let row = 1; row < rows.length; row += 1) {
    const [above, below] = [rows[row - 1], rows[row]];
    if (!above || !below || above.section !== below.section) continue;
    expect(below.id, "the main Bot leads its section").not.toBe(fixtures.main);
    if (above.id === fixtures.main) continue;
    expect(above.at, "the newest conversation comes first").toBeGreaterThanOrEqual(below.at);
  }

  await capture("home", openHome);
  unreached(
    info,
    "home-empty",
    "Hermes always has its main profile, so the roster is never empty on the development Hermes (or any other)",
  );
  unreached(
    info,
    "home-overflow",
    "the development Hermes holds a handful of Bots; a roster longer than the screen, and the sort suggestion from seven Bots, need more profiles than it keeps",
  );

  await botLink(page, fixtures.ada).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`));
});

test("the home shows bones while the roster is on its way", async ({ capture }) => {
  await capture("home-loading", async (page) => {
    // The live stream is held unanswered, as on a slow connection.
    await steerLiveStream(page, "live.watch", "hold");
    await page.goto("/");
    await expect(
      page.locator('[role="status"][aria-busy="true"]').filter({ visible: true }),
    ).toBeVisible();
  });
});

test("an unreachable roster says so, and its retry brings the Bots back", async ({
  page,
  capture,
}) => {
  const open = async (each: Page) => {
    await each.goto("/");
    await expect(each.locator('[role="alert"]').filter({ visible: true })).toBeVisible({
      timeout: 30_000,
    });
  };
  await page.setViewportSize(PHONE);
  const steer = await steerLiveStream(page, "live.watch", "refuse");
  await open(page);
  await capture("home-unreachable", async (each) => {
    await steerLiveStream(each, "live.watch", "refuse");
    await open(each);
  });

  steer("pass");
  await page.locator('[role="alert"]').filter({ visible: true }).getByRole("button").click();
  await expect(botLink(page, fixtures.ada)).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[role="alert"]').filter({ visible: true })).toHaveCount(0);
});

test("offline, the roster keeps the Bots it knew and says the device is offline", async ({
  capture,
}) => {
  await capture("home-offline", async (page) => {
    await openHome(page);
    // The page alone goes offline, as the device's network dropping tells it; the capture's other
    // pages share the browser context and still need the stack. The app asks the server itself
    // before it says it is offline, so that question gets no answer either.
    await page.route(/\/api\/health/, (route) => route.abort());
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
      window.dispatchEvent(new Event("offline"));
    });
    await expect(rowFace(page, fixtures.ada)).toHaveAttribute("data-state", "offline");
  });
});

/** A turn the fake model writes word by word for about 15 s. */
const LONG = "[[scenario: long]] smoke";
const QUESTION = "[[scenario: question]] smoke";

test("a Bot's state reaches its face within 2 s, and a question tags its row and keeps it under Waiting", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const send = (text: string) => rpc(stack, "bots/send", { botId: fixtures.bora, text }, cookies);
  const atRest = (each: Page) =>
    expect(rowFace(each, fixtures.bora)).not.toHaveAttribute(
      "data-state",
      /thinking|working|waiting/,
      {
        timeout: 90_000,
      },
    );
  await openHome(page);
  await atRest(page);

  // The face must say bora is at work within 2 s of the send.
  const sent = Date.now();
  await send(LONG);
  await expect(rowFace(page, fixtures.bora)).toHaveAttribute("data-state", /thinking|working/, {
    timeout: 2_000,
  });
  test.info().annotations.push({
    type: "face",
    description: `bora's face changed ${Date.now() - sent} ms after the send was made`,
  });
  await expect(botLink(page, fixtures.bora).locator(".text-shimmer")).toBeVisible({
    timeout: 30_000,
  });

  // The finished reply smiles on the face within 2 s of the time Hermes stamped on it.
  await expect(rowFace(page, fixtures.bora)).toHaveAttribute("data-state", "done", {
    timeout: 60_000,
  });
  const smiled = Date.now();
  const history = (await rpc(
    stack,
    "bots/history",
    { botId: fixtures.bora, limit: 5 },
    cookies,
  )) as {
    items: { kind: string; role?: string; at?: number | null }[];
  };
  // Hermes stamps a stored message in seconds.
  const stamped = history.items
    .filter((item) => item.kind === "message" && item.role === "assistant")
    .at(-1)?.at;
  expect(stamped, "Hermes stamps the reply with its time").toEqual(expect.any(Number));
  const late = smiled - Number(stamped) * 1000;
  test.info().annotations.push({
    type: "face",
    description: `bora's face smiled ${Math.round(late)} ms after Hermes stamped the reply`,
  });
  expect(late).toBeLessThan(2_000);

  await capture("home-working", async (each) => {
    await openHome(each);
    // The reply lasts about 15 s; one that ended before this page is written again.
    const shimmer = botLink(each, fixtures.bora).locator(".text-shimmer");
    const working = await shimmer.waitFor({ timeout: 3_000 }).then(
      () => true,
      () => false,
    );
    if (!working) {
      await atRest(each);
      await send(LONG);
    }
    await expect(shimmer).toBeVisible({ timeout: 30_000 });
  });
  await atRest(page);

  // A question only the person can answer: the row's tag says so, and Waiting keeps only bora.
  await send(QUESTION);
  try {
    await expect(waitingTag(page, fixtures.bora)).toHaveAttribute("data-need", "question", {
      timeout: 30_000,
    });
    await expect(rowFace(page, fixtures.bora)).toHaveAttribute("data-state", "waiting");
    await expect(
      page.locator(`[data-waiting-tile="${fixtures.bora}"] [data-need="question"]`),
      "the wide home's tile says what bora waits for",
    ).toBeVisible();
    await filter(page, "waiting").click();
    await expect(botLink(page, fixtures.bora)).toBeVisible();
    await expect(botLink(page, fixtures.ada)).toHaveCount(0);
    await filter(page, "all").click();
    await expect(botLink(page, fixtures.ada)).toBeVisible();
    await capture("home-waiting", async (each) => {
      await openHome(each);
      await expect(waitingTag(each, fixtures.bora)).toBeVisible({ timeout: 30_000 });
    });
    await botLink(page, fixtures.bora).click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}$`));
  } finally {
    // The question is put away, so bora rests for the next spec.
    for (const askId of await asksOf(stack, cookies, fixtures.bora)) {
      await rpc(
        stack,
        "bots/respond",
        { botId: fixtures.bora, askId, answer: { kind: "dismiss" } },
        cookies,
      );
    }
  }
  await page.goto("/");
  await expect(waitingTag(page, fixtures.bora)).toHaveCount(0, { timeout: 30_000 });
  await atRest(page);
});

test("the wide home gives the main Bot work and opens its chat with the message", async ({
  page,
}) => {
  const message = `Home ${randomBytes(4).toString("hex")}`;
  await openHome(page);
  const field = page.locator("main #composer");
  await expect(field).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: null });

  await field.fill(message);
  await field.press("Enter");
  await expect(page).toHaveURL(/\/bots\/[^/]+$/, { timeout: 30_000 });
  await expect(page.getByRole("log")).toContainText(message, { timeout: 60_000 });
});

/** Removes bora's routines this spec made in an earlier or failed run. */
async function removeRunRoutines(stack: StackUrls, cookies: readonly StateCookie[]): Promise<void> {
  const list = (await rpc(stack, "routines/list", { botId: fixtures.bora }, cookies, 60_000)) as {
    routines: { id: string; name: string }[];
  };
  for (const routine of list.routines) {
    if (routine.name.startsWith("Smoke roster run")) {
      await rpc(stack, "routines/remove", { botId: fixtures.bora, routineId: routine.id }, cookies);
    }
  }
}

test("pressing a face says what the Bot is doing now: nothing, or a routine run by its name", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  await removeRunRoutines(stack, cookies);
  await openHome(page);
  await expect(rowFace(page, fixtures.ada)).toHaveAttribute("data-state", /idle|done/, {
    timeout: 90_000,
  });

  // At rest: the panel says so and offers the chat; Escape gives the face its focus back.
  await facePeek(page, fixtures.ada).focus();
  await page.keyboard.press("Enter");
  const resting = nowPanel(page, fixtures.ada);
  await expect(resting).toBeVisible();
  await expect(resting.locator("li")).toHaveCount(0);
  await expect(resting.locator(`a[href="/bots/${fixtures.ada}"]`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(resting).toHaveCount(0);
  await expect(facePeek(page, fixtures.ada)).toBeFocused();

  const name = `Smoke roster run ${randomBytes(3).toString("hex")}`;
  const made = (await rpc(
    stack,
    "routines/create",
    {
      botId: fixtures.bora,
      name,
      when: { kind: "time", hour: 3, minute: 15, days: [1] },
      timezone: "Europe/Istanbul",
      from: { kind: "own", instruction: `${LONG} routine run` },
    },
    cookies,
    60_000,
  )) as { id: string };
  const runNow = () =>
    rpc(stack, "routines/runNow", { botId: fixtures.bora, routineId: made.id }, cookies, 60_000);
  const routinesLink = (each: Page) =>
    nowPanel(each, fixtures.bora).locator(`a[href="/bots/${fixtures.bora}/routines"]`);
  try {
    await expect(rowFace(page, fixtures.bora)).not.toHaveAttribute(
      "data-state",
      /thinking|working|waiting/,
      { timeout: 90_000 },
    );
    // Run now answers only once Hermes took the run, which can take seconds; the face moves first.
    // Hermes sends sessions.changed at most once every 2 s, and the server reads 120 ms after it, so
    // the face may take a little over 2 s.
    const asked = Date.now();
    const started = runNow();
    await expect(rowFace(page, fixtures.bora)).toHaveAttribute("data-state", "working", {
      timeout: 3_500,
    });
    test.info().annotations.push({
      type: "face",
      description: `bora's face showed the routine run ${Date.now() - asked} ms after Run now`,
    });
    await started;
    // The row, then the panel, name the routine; never the person's to answer.
    await expect(botLink(page, fixtures.bora)).toContainText(name, { timeout: 15_000 });
    await expect(waitingTag(page, fixtures.bora)).toHaveCount(0);
    await facePeek(page, fixtures.bora).click();
    await expect(routinesLink(page)).toContainText(name);
    await capture("home-now", async (each) => {
      await openHome(each);
      const running = await botLink(each, fixtures.bora)
        .getByText(name)
        .waitFor({ timeout: 3_000 })
        .then(
          () => true,
          () => false,
        );
      if (!running) await runNow();
      await expect(botLink(each, fixtures.bora)).toContainText(name, { timeout: 30_000 });
      await facePeek(each, fixtures.bora).click();
      await expect(routinesLink(each)).toContainText(name);
    });
    await routinesLink(page).click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}/routines$`));
    await expect(nowPanel(page, fixtures.bora)).toHaveCount(0);

    // Once the run ends, the face rests.
    await page.goto("/");
    await expect(rowFace(page, fixtures.bora)).not.toHaveAttribute(
      "data-state",
      /thinking|working|waiting/,
      { timeout: 90_000 },
    );
  } finally {
    await rpc(
      stack,
      "routines/remove",
      { botId: fixtures.bora, routineId: made.id },
      cookies,
    ).catch(() => undefined);
  }
});

test("the gallery shows every Bot as a card, the main Bot first, and a card for a new Bot", async ({
  page,
  capture,
}) => {
  // A link on a phone; in the wide frame a button that chooses the Bot for the summary.
  const card = (each: Page, bot: string) => each.locator(`main [data-bot-card="${bot}"]`);
  const openGallery = async (each: Page) => {
    await each.goto("/bots");
    await expect(card(each, fixtures.ada)).toBeVisible({ timeout: 60_000 });
  };
  await openGallery(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  // The main Bot leads its own list: the cards in no section, or its section's shelf.
  // A filter's inner locator is matched inside each list, so it names the card without `main`.
  const mainList = page
    .locator("main ul")
    .filter({ has: page.locator(`[data-bot-card="${fixtures.main}"]`) });
  await expect(mainList.locator("[data-bot-card]").first()).toHaveAttribute(
    "data-bot-card",
    fixtures.main,
  );
  await expect(
    page.locator("main ul").first().locator("li a").last(),
    "the new Bot card ends the cards in no section",
  ).toHaveAttribute("href", "/bots/new");
  await capture("gallery", openGallery);

  // A long activity line must not widen a card past its column. The text is set in the page
  // because no development Bot has a long one; the link is measured, since its li keeps the column.
  for (const size of [PHONE, { width: 1280, height: 900 }]) {
    await page.setViewportSize(size);
    await openGallery(page);
    const { boxes, edge } = await page.evaluate((id) => {
      const link = document.querySelector(`main [data-bot-card="${id}"]`);
      const parts = link?.querySelectorAll(":scope > span") ?? [];
      const long = "Erişimkontrolüaraştırmasıveraporlamasorumlusu müşteri verilerini inceliyor ";
      [parts[1], parts[2], parts[3]].forEach((part) => {
        if (part) part.textContent = long.repeat(2);
      });
      const rect = (element: Element) => element.getBoundingClientRect();
      return {
        boxes: [
          ...document.querySelectorAll('main li > [data-bot-card], main li > a[href="/bots/new"]'),
        ].map((link) => {
          const { left, right, top, bottom } = rect(link);
          return { left, right, top, bottom };
        }),
        edge: document.querySelector("main")?.getBoundingClientRect().right ?? 0,
      };
    }, fixtures.ada);
    expect(boxes.length).toBeGreaterThan(2);
    for (const [index, one] of boxes.entries()) {
      expect(one.right, `card ${index} ends inside main at ${size.width} px`).toBeLessThanOrEqual(
        edge + 0.5,
      );
      for (const other of boxes.slice(index + 1)) {
        const apart =
          one.right <= other.left + 0.5 ||
          other.right <= one.left + 0.5 ||
          one.bottom <= other.top + 0.5 ||
          other.bottom <= one.top + 0.5;
        expect(apart, `two cards overlap at ${size.width} px`).toBe(true);
      }
    }
  }

  await page.setViewportSize(PHONE);
  await openGallery(page);
  await card(page, fixtures.bora).click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}/about$`));
});

test.describe("a chat's row under a finger", () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test("holding a row opens its menu and stays on the list, and a tap opens the chat", async ({
    page,
  }) => {
    await openHome(page);
    const row = botLink(page, fixtures.ada);
    const menu = page.getByRole("menu");
    // A trial click waits until a row that is still sliding in stands where it stays.
    await row.click({ trial: true });
    const box = await row.boundingBox();
    if (!box) throw new Error("The row is not on screen.");
    const finger = [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }];
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchEnd") =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchStart" ? finger : [],
      });

    await touch("touchStart");
    await expect(menu).toBeVisible();
    await touch("touchEnd");
    await expect(menu.getByRole("menuitem").first()).toBeVisible();
    await expect(page, "the lift does not follow the row's link").toHaveURL(/\/$/);
    expect(describeViolations(await scanAccessibility(page))).toBe("");

    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await row.tap();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`));
  });
});

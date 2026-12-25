import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  MISSING_BOT_ID,
  newCredentials,
  rpc,
  signUp,
} from "../../src/account.ts";
import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import { unreached } from "../../src/capture.ts";
import { expectWritten, settleChat } from "../../src/chat.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A Bot's chat on /bots/$botId with ada of the development Hermes, whose turns
// the fake model answers with "Fake reply: <the message>" streamed word by word.
// ada's Bot Chat keeps every earlier run's messages, so each run sends its own.

const composer = (page: Page) => page.locator("#composer");
const sendButton = (page: Page) => page.locator('form:has(#composer) button[type="submit"]');
const log = (page: Page) => page.getByRole("log");

async function openChat(page: Page, bot = fixtures.ada): Promise<void> {
  await page.goto(`/bots/${bot}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
}

/**
 * What a pointer drag across the first line of `locator`'s words selects. The drag runs along the
 * line itself: a bubble's rounded corner is outside it, so a press there lands on what is behind.
 */
async function dragSelect(page: Page, locator: ReturnType<Page["locator"]>): Promise<string> {
  const line = await locator.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const first = range.getClientRects()[0];
    return first && { x: first.x, y: first.y + first.height / 2, width: first.width };
  });
  if (!line) throw new Error("Nothing to drag across.");
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await page.mouse.move(line.x + 2, line.y);
  await page.mouse.down();
  await page.mouse.move(line.x + line.width - 2, line.y, { steps: 8 });
  await page.mouse.up();
  return page.evaluate(() => window.getSelection()?.toString().trim() ?? "");
}

/** A message long enough that its echoed reply streams over many deltas. */
function smokeMessage(): string {
  const words = Array.from({ length: 24 }, (_, index) => `word${index + 1}`).join(" ");
  return `Smoke check ${randomBytes(4).toString("hex")} ${words}`;
}

test("two people with one Bot each keep their own chat, also when one opens it twice at once", async ({
  page,
  browser,
  owner,
  stack,
}) => {
  test.setTimeout(240_000);
  const { cookies } = await owner.session();
  const tag = randomBytes(4).toString("hex");
  const theirs = `Owner only ${tag}`;
  const mine = `Second only ${tag}`;
  const say = async (on: Page, text: string) => {
    await composer(on).fill(text);
    await composer(on).press("Enter");
    await expect(log(on).getByText(`Fake reply: ${text}`)).toBeVisible({ timeout: 90_000 });
    await expect(on.locator("#chat-stop")).toBeHidden();
  };
  // A Bot of its own: a second person turns a Bot's own memory off for good.
  const bot = await createBot(
    stack,
    { profileName: `pair-${tag}`, name: `Pair ${tag}`, hue: 40, role: "", soul: "" },
    cookies,
  );
  await openChat(page, bot);
  await say(page, theirs);
  const topic = (await rpc(
    stack,
    "topics/create",
    { botId: bot, title: `Pay ${tag}` },
    cookies,
  )) as { id: string };

  const name = `Chat ${tag}`;
  const rights = { message: true, share: false, assign: false, manage: false };
  const token = await createInvitationToken(stack, cookies, name, [{ botId: bot, rights }]);
  const own = await signUp(stack, newCredentials(name), token);
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: own, origins: [] },
  });
  try {
    const [first, other] = [await context.newPage(), await context.newPage()];
    await Promise.all([openChat(first, bot), openChat(other, bot)]);
    await say(first, mine);
    await expect(log(other).getByText(`Fake reply: ${mine}`)).toBeVisible({ timeout: 60_000 });
    await first.reload();
    await expect(log(first).getByText(`Fake reply: ${mine}`)).toBeVisible({ timeout: 60_000 });
    await expect(first.getByText(theirs)).toHaveCount(0);

    const input = { botId: bot, topic: topic.id };
    await expect(rpc(stack, "bots/history", { ...input, limit: 5 }, own)).rejects.toThrow(/404/);
    await expect(rpc(stack, "topics/archive", { ...input, archived: true }, own)).rejects.toThrow(
      /404/,
    );
    expect(await rpc(stack, "topics/list", { botId: bot }, own)).toEqual([]);
  } finally {
    await context.close();
  }
  await page.reload();
  await expect(log(page).getByText(`Fake reply: ${theirs}`)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(mine)).toHaveCount(0);
  await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000);
});

test("a message to ada streams the fake model's reply, and the history shows it after a reload", async ({
  page,
  capture,
  owner,
}, info) => {
  const message = smokeMessage();
  const reply = `Fake reply: ${message}`;
  await openChat(page);
  await expect(sendButton(page), "an empty draft cannot be sent").toBeDisabled();
  await expect(
    page.locator('[data-voice="dictate"]'),
    "the composer's microphone turns speech into text",
  ).toBeVisible();
  await expect(page.locator("#chat-call"), "the header offers a call").toBeVisible();
  const headerFace = page.locator(`a[href$="/bots/${fixtures.ada}/about"] .ng-face`);
  await expect(headerFace, "the header's face moves at rest too").toHaveAttribute(
    "data-live",
    "true",
    { timeout: 15_000 },
  );
  // The wide header's face is too small to show depth; a phone's is not.
  const wide = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(headerFace.locator("ng-avatar"), "a new Bot's face is drawn in 3D").toHaveAttribute(
    "data-view",
    "3d",
  );
  if (wide) await page.setViewportSize(wide);

  // Until the history is read, placeholders stand where the message will show.
  await expect(log(page)).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
  await composer(page).fill(message);
  await expect(sendButton(page)).toBeEnabled();
  // Polled every animation frame, so a reply streaming for about a second is seen mid-stream.
  const streaming = page.waitForFunction(
    (expected) => {
      const live = document.querySelector('[role="log"] article[aria-busy="true"]');
      const text = live?.textContent ?? "";
      return text.startsWith("Fake reply:") && text.length < expected.length;
    },
    reply,
    { timeout: 120_000 },
  );
  await composer(page).press("Enter");
  await expect(
    log(page).getByText(message, { exact: true }),
    "the message shows at once",
  ).toBeVisible();
  await expectWritten(composer(page), "", { message: "the composer clears after a send" });
  await streaming;
  await expect(log(page).locator("article").filter({ hasText: reply })).toBeVisible({
    timeout: 60_000,
  });
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0);

  await page.reload();
  await expect(log(page).getByText(message, { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(log(page).locator("article").filter({ hasText: reply })).toBeVisible();
  await expect(
    log(page).locator('[data-role="user"]').filter({ hasText: message }).locator("[data-writer]"),
    "the person's message opens with their name, as in a group",
  ).toHaveText(owner.name);
  await expect(
    log(page).getByRole("heading", { level: 2 }).last(),
    "the reply opens with the Bot's name",
  ).toHaveText(/ada/i);
  await expect(
    log(page).locator("[data-speaker-time]").last(),
    "a finished reply's name row says the clock its run began",
  ).toHaveText(/^\d{1,2}[:.]\d{2}/);
  expect(
    await dragSelect(page, log(page).getByText(reply, { exact: true })),
    "a drag across the reply selects its words",
  ).toContain("Fake reply");
  expect(
    await dragSelect(page, log(page).getByText(message, { exact: true })),
    "a drag across the person's message selects its words",
  ).toContain("Smoke check");
  expect(
    await dragSelect(page, page.locator("#chat-list h2")),
    "a drag across the app's own words selects nothing",
  ).toBe("");

  await capture("chat-history", async (each) => {
    await openChat(each);
    await expect(each.getByRole("log").locator("article").filter({ hasText: reply })).toBeVisible({
      timeout: 60_000,
    });
  });
  unreached(
    info,
    "chat-empty",
    "ada's Bot Chat on the development Hermes keeps earlier messages, and a Bot with an empty chat needs a new profile, which a spec does not create",
  );
  unreached(
    info,
    "chat-bot-error",
    "a turn that ends in a Bot-side error needs a failing model; the fake model always answers",
  );
});

test("words selected in a reply are quoted with a comment, and sent above the message", async ({
  page,
}) => {
  await openChat(page);
  const box = composer(page);
  await box.fill("What does this mean?");
  const card = page.getByRole("log").locator("[data-reply-card]").last();
  await expect(card).toBeVisible({ timeout: 60_000 });
  const words = await card.evaluate((element) => {
    element.scrollIntoView({ block: "center" });
    const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node = text.nextNode();
    while (node && (node.textContent ?? "").trim().length < 8) node = text.nextNode();
    if (!node) throw new Error("no words to select");
    const range = document.createRange();
    const from = (node.textContent ?? "").search(/\S/);
    range.setStart(node, from);
    range.setEnd(node, from + 8);
    document.getSelection()?.removeAllRanges();
    document.getSelection()?.addRange(range);
    return range.toString().trim();
  });
  const quote = page.locator('[data-action="quote-selection"]');
  await quote.click();
  await expect(quote, "the offer goes with the selection").toHaveCount(0);
  const comment = page.locator("[data-quote-layer] textarea");
  await expect(comment, "the comment is ready to write").toBeFocused();
  const remark = `Remark ${randomBytes(4).toString("hex")}`;
  await comment.fill(remark);
  const layer = await scanAccessibility(page);
  expect(layer, describeViolations(layer)).toEqual([]);
  await comment.press("Enter");
  await expect(comment).toHaveCount(0);
  await expect(box, "writing goes on in the message box").toBeFocused();
  const chip = page.locator("[data-quote-chip]");
  await expect(chip).toContainText(remark);
  await expect(card.locator("[data-quote-pin]"), "the words carry the quote's number").toHaveCount(
    1,
  );

  await box.press("Enter");
  await expect(chip, "the quote leaves with the message").toHaveCount(0);
  const sent = log(page).locator('[data-role="user"]').filter({ hasText: remark });
  await expect(sent.locator("blockquote")).toContainText(words, { timeout: 60_000 });
  await expect(sent).toContainText("What does this mean?");
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
});

test("pasted Markdown and pasted formatting show as formatted words in the message box", async ({
  page,
}) => {
  await openChat(page);
  const box = composer(page);
  const paste = (plain: string, html: string) =>
    box.evaluate(
      (element, data) => {
        const clipboardData = new DataTransfer();
        clipboardData.setData("text/plain", data.plain);
        if (data.html) clipboardData.setData("text/html", data.html);
        element.dispatchEvent(
          new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
        );
      },
      { plain, html },
    );
  await box.fill("");
  await expect(page.locator("[data-rich-field] #composer")).toBeVisible({ timeout: 30_000 });
  await box.focus();
  await paste("## Plan\n\n- **Ship** it", "");
  await expectWritten(box, "Plan\n\n•Ship it");
  await box.fill("");
  await paste("Bold words\none", "<p><b>Bold</b> words</p><ul><li>one</li></ul>");
  await expectWritten(box, "Bold words\n\n•one");
  await box.fill("");
  const link = '<p><a href="https://example.com/a" title="unseen words">Report</a></p>';
  await paste("Report", link);
  await expectWritten(box, "Report");
  await box.press("ArrowLeft");
  await expectWritten(box, "[Report](https://example.com/a)");
  await box.fill("");
});

test("a draft goes on at another device and is gone everywhere once it is cleared", async ({
  page,
}) => {
  await openChat(page);
  const saved = () => page.waitForResponse(/\/rpc\/drafts\/save/);
  // What another device has: the account, with nothing of this chat kept in its browser.
  const asAnotherDevice = async () => {
    await page.evaluate(() => {
      for (const key of Object.keys(localStorage))
        if (key.startsWith("novogent:draft:")) localStorage.removeItem(key);
    });
    await openChat(page);
  };
  const kept = saved();
  await composer(page).fill("Half a thought");
  expect((await kept).ok()).toBe(true);
  await asAnotherDevice();
  await expectWritten(composer(page), "Half a thought");
  const cleared = saved();
  await composer(page).fill("");
  expect((await cleared).ok()).toBe(true);
  await asAnotherDevice();
  await expectWritten(composer(page), "");
});

test("an edited message runs its turn again in sight: its new words show at once and the reply streams in", async ({
  page,
}) => {
  const first = smokeMessage();
  const edited = smokeMessage();
  const reply = (text: string) =>
    log(page)
      .locator("article")
      .filter({ hasText: `Fake reply: ${text}` });
  await openChat(page);
  await composer(page).fill(first);
  await composer(page).press("Enter");
  await expect(reply(first)).toBeVisible({ timeout: 120_000 });
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });

  const mine = log(page).locator('[data-role="user"]').filter({ hasText: first });
  await mine.hover();
  await mine.getByRole("button", { name: /^(Edit|Düzenle)$/ }).click();
  await expectWritten(composer(page), first, { message: "the composer takes the message's words" });
  await composer(page).fill(edited);
  // Mid-reply, with the new words already above it: Hermes stores them only as the turn ends.
  const streaming = page.waitForFunction(
    ([whole, words]) => {
      const thread = document.querySelector('[role="log"]');
      const text = thread?.querySelector('article[aria-busy="true"]')?.textContent ?? "";
      return (
        text.startsWith("Fake reply:") &&
        text.length < whole.length &&
        (thread?.textContent ?? "").includes(words)
      );
    },
    [`Fake reply: ${edited}`, edited] as const,
    { timeout: 120_000 },
  );
  await composer(page).press("Enter");
  await expect(
    log(page).getByText(edited, { exact: true }),
    "the edited message shows at once",
  ).toBeVisible({ timeout: 5_000 });
  await expect(
    log(page).getByText(first, { exact: true }),
    "the words it replaced leave",
  ).toHaveCount(0);
  await streaming;
  await expect(reply(edited)).toBeVisible({ timeout: 60_000 });
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
  await expect(reply(first), "the reply to the replaced words is gone").toHaveCount(0);

  // The chat goes on following the Bot: the next message after the edit streams as well.
  const next = smokeMessage();
  await composer(page).fill(next);
  await composer(page).press("Enter");
  await expect(reply(next)).toBeVisible({ timeout: 120_000 });
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
});

test("two tabs of one browser each hold a Bot's chat, and the second still sends and hears its reply", async ({
  page,
}) => {
  // Each tab holds the live feed and its chat's stream; a browser keeps six connections to the
  // server for all its tabs, so a tab that held more would leave the next one's requests waiting.
  await openChat(page, fixtures.ada);
  const second = await page.context().newPage();
  await openChat(second, fixtures.bora);
  const message = smokeMessage();
  await composer(second).fill(message);
  await composer(second).press("Enter");
  await expect(log(second).getByText(message, { exact: true })).toBeVisible();
  await expect(
    log(second)
      .locator("article")
      .filter({ hasText: `Fake reply: ${message}` }),
  ).toBeVisible({
    timeout: 120_000,
  });
  await page.bringToFront();
  await expect(composer(page)).toBeEnabled();
  await second.close();
});

test("the history cannot be read: the chat says so and tries again", async ({ capture }) => {
  await capture("chat-cannot-open", async (page) => {
    await page.route(/\/rpc\/bots\/history/, (route) => route.abort("connectionrefused"));
    await page.goto(`/bots/${fixtures.ada}`);
    await expect(page.getByRole("log").getByRole("alert")).toBeVisible({ timeout: 60_000 });
  });
});

test("offline, the chat says the live stream is gone and keeps the history on screen", async ({
  capture,
}) => {
  await capture("chat-offline", async (page) => {
    // Each width opens a new page in the same browser context, which the last one left offline.
    await page.context().setOffline(false);
    await openChat(page);
    await expect(page.getByRole("log").locator("article").first()).toBeVisible({ timeout: 60_000 });
    // Going offline drops the open live stream; the chat says so above the composer.
    await page.context().setOffline(true);
    await expect(page.locator("#chat-dock > [role=status]")).toBeVisible({ timeout: 30_000 });
  });
});

test("without a network, a server that still answers keeps the chat going", async ({ page }) => {
  // What a browser says on a computer with no network that runs the server itself.
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, "onLine", { get: () => false }),
  );
  await settleChat(page, fixtures.ada);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  const words = `No network ${randomBytes(4).toString("hex")}`;
  await composer(page).fill(words);
  await composer(page).press("Enter");
  await expect(log(page).getByText(`Fake reply: ${words}`).last()).toBeVisible({ timeout: 60_000 });
  await expect(offlineNote(page)).toHaveCount(0);
});

test("a message the server does not accept shows that it was not sent", async ({ capture }) => {
  await capture("chat-send-failed", async (page) => {
    await openChat(page);
    await page.route(/\/rpc\/bots\/send/, (route) => route.abort("connectionrefused"));
    const message = smokeMessage();
    await composer(page).fill(message);
    await composer(page).press("Enter");
    await expect(page.getByRole("log").getByRole("alert")).toBeVisible();
    await expect(
      page.getByRole("log").getByText(message, { exact: true }),
      "the unsent message stays, so it can be sent again",
    ).toHaveCount(1);
  });
});

test("a message the reply finished before it reached shows that it was not sent", async ({
  capture,
}) => {
  await capture("chat-not-taken", async (page) => {
    await openChat(page);
    // Hermes declines a redirect whose reply ended as it arrived; the server answers NOT_TAKEN.
    await page.route(/\/rpc\/bots\/send/, (route) =>
      route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          json: { defined: false, code: "NOT_TAKEN", status: 409, message: "NOT_TAKEN" },
        }),
      }),
    );
    const message = smokeMessage();
    await composer(page).fill(message);
    await composer(page).press("Enter");
    // Only this note names the Bot; a send that failed on the way does not.
    await expect(page.getByRole("log").getByRole("alert")).toContainText("ada");
    await expect(
      page.getByRole("log").getByText(message, { exact: true }),
      "the unsent message stays, so it can be sent again",
    ).toHaveCount(1);
  });
});

test("a Bot that does not exist shows that it is gone and links back", async ({
  page,
  capture,
}) => {
  await capture("chat-not-found", async (each) => {
    await each.goto(`/bots/${MISSING_BOT_ID}`);
    await expect(each.locator('#chat-gone a[href="/"]')).toBeVisible({ timeout: 60_000 });
    await expect(each.locator("#composer")).toHaveCount(0);
  });

  await page.goto(`/bots/${MISSING_BOT_ID}`);
  await page.locator('#chat-gone a[href="/"]').click();
  await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`)).toBeVisible({ timeout: 60_000 });
});

const offlineNote = (page: Page) => page.locator("#chat-dock > [role=status]");
const longEnd = "That is the end of the long reply.";

/** How often `needle` appears in the chat after the person's message `after`. */
const countAfter = (page: Page, after: string, needle: string) =>
  log(page).evaluate(
    (element, [mark, text]) => {
      const all = element.textContent ?? "";
      const from = all.indexOf(mark);
      return from < 0 ? -1 : all.slice(from).split(text).length - 1;
    },
    [after, needle] as const,
  );

test("a connection lost while a reply is written comes back to the same reply, shown once", async ({
  page,
}) => {
  await settleChat(page, fixtures.ada);
  const message = `Reconnect while writing ${randomBytes(4).toString("hex")} [[scenario: long]]`;
  await composer(page).fill(message);
  await composer(page).press("Enter");
  const live = log(page).locator('article[aria-busy="true"]');
  await expect(live).toContainText("A long reply", { timeout: 60_000 });

  await page.context().setOffline(true);
  await expect(offlineNote(page)).toBeVisible({ timeout: 30_000 });
  await page.context().setOffline(false);
  await expect(offlineNote(page), "coming online reconnects at once").toBeHidden({
    timeout: 10_000,
  });
  await expect(live, "the reply still being written comes back live").toHaveCount(1);

  await expect(live).toHaveCount(0, { timeout: 120_000 });
  await expect(log(page).getByText(message, { exact: true })).toHaveCount(1);
  await expect.poll(() => countAfter(page, message, longEnd), { timeout: 30_000 }).toBe(1);
  await expect.poll(() => countAfter(page, message, "A long reply")).toBe(1);
});

test("a reply that ends while the page is offline shows once, settled, when it is back", async ({
  page,
  stack,
  owner,
}) => {
  await settleChat(page, fixtures.ada);
  const message = `Stopped while away ${randomBytes(4).toString("hex")} [[scenario: long]]`;
  await composer(page).fill(message);
  await composer(page).press("Enter");
  const live = log(page).locator('article[aria-busy="true"]');
  await expect(live).toContainText("A long reply", { timeout: 60_000 });

  await page.context().setOffline(true);
  await expect(offlineNote(page)).toBeVisible({ timeout: 30_000 });
  // Stopped from another device while this page cannot hear it. Ten seconds offline put the page
  // in a wait of about eight seconds before its next attempt, which coming online cuts short.
  const { cookies } = await owner.session();
  await rpc(stack, "bots/stop", { botId: fixtures.ada }, cookies);
  await page.waitForTimeout(10_000);
  await page.context().setOffline(false);
  await expect(offlineNote(page), "coming online reconnects at once").toBeHidden({
    timeout: 3_000,
  });

  await expect(live, "the reply that ended out of sight no longer reads as written").toHaveCount(
    0,
    { timeout: 30_000 },
  );
  await expect(page.locator("#chat-stop")).toBeHidden();
  await expect(log(page).getByText(message, { exact: true })).toHaveCount(1);
  await expect.poll(() => countAfter(page, message, "A long reply")).toBe(1);
});

test("a reply's link to an app page opens it inside the app, and alone on its line it is a card", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.ada);
  const message = `Where is it ${randomBytes(4).toString("hex")} [[scenario: page /company/usage]]`;
  await composer(page).fill(message);
  await composer(page).press("Enter");
  const reply = log(page)
    .locator("article")
    .filter({ has: page.locator('[data-page-card="company-usage"]') })
    .last();
  await expect(reply).toBeVisible({ timeout: 60_000 });
  await expect(reply.locator('a[data-page-link="company-usage"]')).toHaveAttribute(
    "href",
    "/company/usage",
  );
  const card = reply.locator('a[data-page-card="company-usage"]');
  await expect(card, "the card opens in this tab, not a new one").not.toHaveAttribute("target");
  await capture("chat-page-card", async (each) => {
    await each.goto(`/bots/${fixtures.ada}`);
    await expect(
      each.getByRole("log").locator('[data-page-card="company-usage"]').last(),
    ).toBeVisible({ timeout: 60_000 });
  });

  await card.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/company\/usage$/);
  await expect(page.locator("[data-usage]")).toBeVisible({ timeout: 60_000 });
  await page.goBack();
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the chat never scrolls sideways, and a tap on a message shows its actions under it", async ({
    page,
  }) => {
    const id = randomBytes(4).toString("hex");
    // An unbroken address in the bubble, a long word in a heading and a task: each overflowed
    // the screen or broke its line before.
    const message = `Wide ${id} https://example.com/${id}/${"a".repeat(60)}\n\n## ${"h".repeat(40)}\n\n- [x] a task beside its box`;
    await settleChat(page, fixtures.ada);
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    await composer(page).fill(message);
    // On a phone Enter starts a new line; the round button sends.
    await sendButton(page).tap();
    const reply = log(page)
      .locator("article")
      .filter({ hasText: `Fake reply: Wide ${id}` });
    await expect(reply).toBeVisible({ timeout: 60_000 });
    await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, {
      timeout: 60_000,
    });

    const overflow = await log(page).evaluate(
      (element) => element.scrollWidth - element.clientWidth,
    );
    expect(overflow, "nothing in the chat is wider than the screen").toBeLessThanOrEqual(0);
    const task = reply.locator("li").filter({ has: page.getByRole("checkbox") });
    const box = await task.getByRole("checkbox").boundingBox();
    const words = await task.getByText("a task beside its box").boundingBox();
    expect(
      box && words && words.y < box.y + box.height,
      "the task's box and words share a row",
    ).toBe(true);

    const mine = log(page)
      .locator('[data-role="user"]')
      .filter({ hasText: `Wide ${id}` })
      .last();
    const actions = mine.locator("[data-message-actions]");
    const height = async () => (await actions.boundingBox())?.height ?? 0;
    expect(await height(), "the actions stay hidden until the message is tapped").toBeLessThan(2);
    await mine.locator("p", { hasText: `Wide ${id}` }).tap();
    await expect.poll(height).toBeGreaterThanOrEqual(44);
    // Both in one frame: the chat keeps its end in view as the actions open, which moves both.
    const under = await mine.evaluate((element) => {
      const bubble = element.querySelector("p")?.getBoundingClientRect();
      const row = element.querySelector("[data-message-actions]")?.getBoundingClientRect();
      return bubble && row ? row.top >= bubble.bottom : false;
    });
    expect(under, "the actions sit under the bubble").toBe(true);
    await log(page).tap({ position: { x: 4, y: 4 } });
    await expect.poll(height, { message: "a tap elsewhere hides them again" }).toBeLessThan(2);
  });
});

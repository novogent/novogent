import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import {
  createBot,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
} from "../../src/account.ts";
import { callRequests } from "../../src/calls.ts";
import { fakeMicLaunch, fakeMicRecording, pageMicrophone, wav } from "../../src/fake-mic.ts";
import { expect, test } from "../../src/test.ts";

// A Bot calls a person inside the app, as a new member each run: ten minutes lie between two rings
// to one person, which a run repeated as the owner would meet. The Bot calls through its
// run_novogent_action on the development Hermes; the voice behind an answer is played in the page.

test.use({ launchOptions: fakeMicLaunch(fakeMicRecording()) });
test.beforeEach(async ({ page }) => {
  await pageMicrophone(page);
});
test.describe.configure({ timeout: 600_000 });

const tag = randomBytes(3).toString("hex");
const name = `Caller ${tag}`;
const card = (page: Page) => page.locator("#incoming-call");
const toggle = (page: Page, id: string) => page.locator(`#${id} [role="switch"]`);
const READY = {
  inUse: "hermes",
  hears: true,
  speaks: true,
  hearing: "Local Whisper",
  speaking: "Microsoft Edge TTS",
  options: [{ id: "hermes", ready: true, needs: null }],
  settingUp: false,
};

async function turnOn(page: Page, id: string): Promise<void> {
  await toggle(page, id).click();
  await expect(toggle(page, id)).toHaveAttribute("aria-checked", "true");
}

test("a Bot rings for what the person allows: declined, taken off its own calls, answered, and held back by a setting", async ({
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const botId = await createBot(
    stack,
    { profileName: `caller-${tag}`, name, hue: 220, role: "", soul: "" },
    cookies,
  );
  const give = { message: true, share: false, assign: true, manage: false };
  const token = await createInvitationToken(stack, cookies, `Called ${tag}`, [
    { botId, rights: give },
  ]);
  const member = await signUp(stack, newCredentials(`Called ${tag}`), token);
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
    viewport: { width: 390, height: 844 },
  });
  /** The member's message has the Bot call them, while they are on another page. */
  const askForCall = callRequests(stack, botId, member);
  try {
    const page = await context.newPage();
    await pageMicrophone(page);
    const said: string[] = [];
    await page.route(/\/rpc\/voice\/status/, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ json: READY }),
      }),
    );
    await page.routeWebSocket(/\/voice\//, (socket) =>
      socket.onMessage((message) => {
        if (typeof message !== "string") return;
        const frame = JSON.parse(message) as { type: string; id?: number; text?: string };
        if (frame.type !== "say") return;
        said.push(frame.text ?? "");
        socket.send(JSON.stringify({ type: "clip", id: frame.id, mime: "audio/wav" }));
        socket.send(wav(1, () => 0));
        socket.send(JSON.stringify({ type: "said", id: frame.id }));
      }),
    );

    await page.goto("/settings/notifications");
    await expect(toggle(page, "calls-on")).toHaveAttribute("aria-checked", "false", {
      timeout: 60_000,
    });
    await turnOn(page, "calls-on");
    await expect(toggle(page, "calls-asked")).toHaveAttribute("aria-checked", "true");
    await expect(toggle(page, "calls-stopped")).toHaveAttribute("aria-checked", "false");
    await expect(toggle(page, "calls-own")).toHaveAttribute("aria-checked", "false");
    await turnOn(page, "calls-own");
    await expect(toggle(page, "calls-own-quiet")).toHaveAttribute("aria-checked", "false");
    const chosen = page.locator(`[id="calls-own-bot-${botId}"] [role="switch"]`);
    await expect(chosen).toHaveAttribute("aria-checked", "false");
    await chosen.click();
    await expect(chosen).toHaveAttribute("aria-checked", "true");

    // On the Bot's own judgment: both sentences, and the way to stop such calls.
    await askForCall({
      because: "own_judgment",
      matter: "invoice",
      reason: "The invoice is due at five.",
      if_waits: "The order is cancelled tonight.",
    });
    await expect(card(page)).toBeVisible({ timeout: 120_000 });
    await expect(card(page)).toContainText(name);
    await expect(card(page)).toContainText("The invoice is due at five.");
    await expect(card(page)).toContainText("The order is cancelled tonight.");
    expect(
      await card(page).evaluate((ringing) => ringing.contains(document.activeElement)),
      "the card takes no focus",
    ).toBe(false);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      expect(describeViolations(await scanAccessibility(page))).toBe("");
    }
    await card(page).locator('button[name="stop-own"]').click();
    await expect(card(page)).toHaveCount(0);
    await expect(chosen, "the Bot is off the list").toHaveAttribute("aria-checked", "false");

    // Asked for, and declined.
    await askForCall({ because: "asked", matter: "report", reason: "The report is done." });
    await expect(card(page)).toContainText("The report is done.", { timeout: 120_000 });
    await expect(card(page).locator('button[name="stop-own"]')).toHaveCount(0);
    await expect(card(page).locator('button[name="stop-asked"]')).toBeVisible();
    await card(page).locator('button[name="decline"]').click();
    await expect(card(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/settings\/notifications$/);

    // "I didn't ask": the Bot rings no more as asked, until Settings allows it again.
    await askForCall({ because: "asked", matter: "count", reason: "The count is ready." });
    await expect(card(page)).toContainText("The count is ready.", { timeout: 120_000 });
    await card(page).locator('button[name="stop-asked"]').click();
    await expect(card(page)).toHaveCount(0);
    const allowed = page.locator(`[id="calls-asked-bot-${botId}"] [role="switch"]`);
    await expect(allowed).toHaveAttribute("aria-checked", "false");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      expect(describeViolations(await scanAccessibility(page))).toBe("");
    }
    await askForCall({ because: "asked", matter: "price", reason: "The price is in." });
    // Read without opening the conversation: a call about one on screen does not ring.
    await expect
      .poll(
        async () => JSON.stringify(await rpc(stack, "bots/history", { botId, limit: 40 }, member)),
        {
          timeout: 120_000,
        },
      )
      .toContain("had not asked for an earlier call");
    await expect(card(page)).toHaveCount(0);
    await allowed.click();
    await expect(allowed).toHaveAttribute("aria-checked", "true");

    // Asked for, and answered: the conversation opens and the Bot says first why it called.
    await askForCall({ because: "asked", matter: "backup", reason: "The backup is finished." });
    await expect(card(page)).toContainText("The backup is finished.", { timeout: 120_000 });
    expect(said, "nothing is spoken before the answer").toEqual([]);
    await card(page).locator('button[name="answer"]').click();
    await expect(page).toHaveURL(new RegExp(`/bots/${encodeURIComponent(botId)}|/bots/${botId}`));
    await expect(page.locator("dialog[data-phase]")).toBeVisible({ timeout: 60_000 });
    await expect
      .poll(() => said.join(" "), { timeout: 60_000 })
      .toContain("The backup is finished.");

    // Switched off, nothing rings and the Bot reads why.
    await rpc(stack, "notifications/update", { calls: { on: false } }, member);
    await page.goto("/settings/notifications");
    await expect(toggle(page, "calls-on")).toHaveAttribute("aria-checked", "false", {
      timeout: 60_000,
    });
    await askForCall({ because: "asked", matter: "stock", reason: "The stock is counted." });
    const reader = await context.newPage();
    await pageMicrophone(reader);
    await reader.goto(`/bots/${botId}`);
    await expect(reader.getByRole("log")).toContainText("does not let Bots call them", {
      timeout: 120_000,
    });
    await expect(card(page)).toHaveCount(0);
  } finally {
    await context.close();
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});

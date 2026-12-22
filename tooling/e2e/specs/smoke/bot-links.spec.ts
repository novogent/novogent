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

// Bots write to each other with Hermes's message_agent on the development Hermes, and only where an
// owner linked them and the person asking may talk with both: an allowed message lands in the other
// Bot's chat once, the way back is refused, and so is the same request from a person who may use
// the first Bot alone, which leaves nothing in the other's chat.

test.describe.configure({ timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const log = (page: Page) => page.getByRole("log");
const composer = (page: Page) => page.locator("#composer");

async function say(page: Page, botId: string, text: string): Promise<void> {
  await page.goto(`/bots/${botId}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
  await composer(page).fill(text);
  await composer(page).press("Enter");
}

test("a Bot writes to another only over its link and for a person who may talk with both", async ({
  page,
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const make = (name: string) =>
    createBot(
      stack,
      { profileName: `${name}-${tag}`, name: `${name} ${tag}`, hue: 120, role: "", soul: "" },
      cookies,
    );
  const from = await make("asks");
  const to = await make("answers");
  const words = async () =>
    JSON.stringify(await rpc(stack, "bots/history", { botId: to, limit: 50 }, cookies));
  const link = (allowed: boolean) =>
    rpc(stack, "botAccess/setLink", { from, to, allowed, expected: !allowed }, cookies);
  try {
    const { links } = (await rpc(stack, "botAccess/state", undefined, cookies)) as {
      links: { from: string; to: string }[];
    };
    const linked = (a: string, b: string) => links.some((each) => each.from === a && each.to === b);
    if (linked(to, from))
      await rpc(
        stack,
        "botAccess/setLink",
        { from: to, to: from, allowed: false, expected: true },
        cookies,
      );
    if (!linked(from, to)) await link(true);

    await say(page, from, `Ask them [[scenario: message answers-${tag}|allowed ${tag}]]`);
    await expect(log(page).getByText(/Hermes says: .*queued/)).toBeVisible({ timeout: 120_000 });
    await expect.poll(words, { timeout: 120_000 }).toContain(`allowed ${tag}`);
    await say(page, to, `Ask back [[scenario: message asks-${tag}|reverse ${tag}]]`);
    await expect(log(page).getByText(/Hermes says: .*may not write/)).toBeVisible({
      timeout: 120_000,
    });

    // This person may talk with the first Bot alone, so its turn for them reaches no other.
    const rights = { message: true, share: false, assign: false, manage: false };
    const name = `Alone ${tag}`;
    const token = await createInvitationToken(stack, cookies, name, [{ botId: from, rights }]);
    const session = await signUp(stack, newCredentials(name), token);
    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      storageState: { cookies: session, origins: [] },
    });
    try {
      const view = await context.newPage();
      await say(view, from, `Ask them [[scenario: message answers-${tag}|unasked ${tag}]]`);
      await expect(log(view).getByText(/Hermes says: .*may not write/)).toBeVisible({
        timeout: 120_000,
      });
    } finally {
      await context.close();
    }

    await link(false);
    await say(page, from, `Once more [[scenario: message answers-${tag}|unlinked ${tag}]]`);
    await expect(
      log(page)
        .getByText(/Hermes says: .*may not write/)
        .last(),
    ).toBeVisible({
      timeout: 120_000,
    });
    const seen = await words();
    expect(seen).not.toContain(`unasked ${tag}`);
    expect(seen).not.toContain(`unlinked ${tag}`);
  } finally {
    for (const botId of [from, to])
      await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});

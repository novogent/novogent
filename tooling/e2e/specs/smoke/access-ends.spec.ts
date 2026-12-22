import { randomBytes } from "node:crypto";

import type { Browser } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// Two people work with one Bot, each in a chat of their own, and both wait for a reply. The owner
// takes the Bot from one of them: their open pages lose the chat, what they had waiting never runs
// and no old page or call brings it back, while the other person's reply goes on.

test.describe.configure({ timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const TALK = { message: true, share: false, assign: false, manage: false };
const NONE = { ...TALK, message: false };

async function join(
  stack: StackUrls,
  browser: Browser,
  owner: readonly StateCookie[],
  name: string,
  botId: string,
) {
  const token = await createInvitationToken(stack, owner, name, [{ botId, rights: TALK }]);
  const cookies = await signUp(stack, newCredentials(name), token);
  const open = async () => {
    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      viewport: { width: 390, height: 844 },
      storageState: { cookies, origins: [] },
    });
    const page = await context.newPage();
    await page.goto(`/bots/${botId}`);
    await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
    return { context, page };
  };
  return { name, cookies, open };
}

test("taking a Bot from a person ends their open chat and what waits in it, and nobody else's", async ({
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const botId = await createBot(
    stack,
    { profileName: `ends-${tag}`, name: `Ends ${tag}`, hue: 30, role: "", soul: "" },
    cookies,
  );
  const leaver = await join(stack, browser, cookies, `Leaver ${tag}`, botId);
  const stayer = await join(stack, browser, cookies, `Stayer ${tag}`, botId);
  const [online, away, other] = [await leaver.open(), await leaver.open(), await stayer.open()];
  try {
    const running = (page: typeof other.page) => page.locator("#chat-stop");
    const wait = (who: typeof leaver, words: string) =>
      rpc(stack, "bots/send", { botId, text: `${words} [[scenario: steps hold]]` }, who.cookies);
    await wait(leaver, `First ${tag}`);
    await wait(stayer, `Other ${tag}`);
    for (const { page } of [online, away, other])
      await expect(running(page)).toBeVisible({ timeout: 60_000 });
    const queued = { botId, text: `Later ${tag}`, how: "queue" };
    expect(await rpc(stack, "bots/send", queued, leaver.cookies)).toMatchObject({ mode: "queued" });
    await away.context.setOffline(true);

    const { members } = (await rpc(stack, "organization/chart", undefined, cookies)) as {
      members: { ref: string; name: string }[];
    };
    const userId = members.find(({ name }) => name === leaver.name)?.ref ?? "";
    const grant = (rights: typeof TALK, expected: typeof TALK) =>
      rpc(stack, "botAccess/set", { userId, botId, rights, expected }, cookies);
    await grant(NONE, TALK);

    await expect(online.page.locator("#chat-gone")).toBeVisible({ timeout: 15_000 });
    await expect(online.page.getByText(`First ${tag}`)).toHaveCount(0);
    await expect(online.page.getByText(`Later ${tag}`)).toHaveCount(0);
    await expect(rpc(stack, "bots/send", queued, leaver.cookies)).rejects.toThrow();
    await expect(rpc(stack, "bots/history", { botId }, leaver.cookies)).rejects.toThrow();
    await away.context.setOffline(false);
    await expect(away.page.locator("#chat-gone")).toBeVisible({ timeout: 60_000 });
    await expect(away.page.getByText(`First ${tag}`)).toHaveCount(0);

    await expect(running(other.page)).toBeVisible();
    await expect(other.page.getByText(`Other ${tag}`).first()).toBeVisible();
    await rpc(stack, "bots/stop", { botId }, stayer.cookies);
    await expect(running(other.page)).toHaveCount(0, { timeout: 60_000 });

    // Given back, the chat is there again, and what waited when it was taken never ran.
    await grant(TALK, NONE);
    await online.page.goto(`/bots/${botId}`);
    await expect(online.page.getByText(`First ${tag}`).first()).toBeVisible({ timeout: 60_000 });
    await expect(running(online.page)).toHaveCount(0);
    await expect(online.page.getByText(`Later ${tag}`)).toHaveCount(0);
  } finally {
    for (const { context } of [online, away, other]) await context.close();
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});

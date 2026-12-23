import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
} from "../../src/account.ts";
import { devHermesHome } from "../../src/paths.ts";
import { expect, test } from "../../src/test.ts";

// A Bot one person uses keeps notes in Hermes's own memory and is given them in every session. Once
// a second person may talk with it, the first person's note is in no context Hermes builds for them,
// their turn can neither search other sessions nor write a note or a skill for everyone, and the
// Bot's memory page says why. The first person's own chats go on being given the note, and what the
// Bot notes for the second reaches the second alone.

test.describe.configure({ timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const NOTE = `Marker ${tag} is looking for another job`;
const RECALL = `What do you know? [[scenario: recall marker ${tag}]]`;
const THEIRS = `Sailor ${tag} is learning to sail`;
const RECALL_THEIRS = `What do you know? [[scenario: recall sailor ${tag}]]`;
const log = (page: Page) => page.getByRole("log");

/** How many people's folders of the Bot hold `note`. */
function foldersWith(profileName: string, note: string): number {
  const people = join(devHermesHome, "profiles", profileName, "memories", "people");
  return readdirSync(people, { recursive: true, withFileTypes: true }).filter(
    (each) =>
      each.isFile() && readFileSync(join(each.parentPath, each.name), "utf8").includes(note),
  ).length;
}

async function say(page: Page, url: string, text: string, answer: RegExp): Promise<void> {
  await page.goto(url);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  await composer.fill(text);
  await composer.press("Enter");
  await expect(log(page).getByText(answer).last()).toBeVisible({ timeout: 120_000 });
  // A message sent while the turn closes is not taken into it, which the chat says as not sent.
  await expect(page.locator("#chat-stop")).toBeHidden({ timeout: 30_000 });
}

const call = (tool: string, args: Record<string, unknown>) =>
  `Do it [[scenario: call ${tool}|${JSON.stringify(args)}]]`;

test("what one person told a Bot stays out of a second person's turns", async ({
  page,
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const profileName = `apart-${tag}`;
  const botId = await createBot(
    stack,
    { profileName, name: `Apart ${tag}`, hue: 120, role: "", soul: "" },
    cookies,
  );
  const topic = async () =>
    `/bots/${botId}?topic=${((await rpc(stack, "topics/create", { botId }, cookies)) as { id: string }).id}`;
  try {
    await say(
      page,
      `/bots/${botId}`,
      `Keep it [[scenario: remember ${NOTE}]]`,
      /Memory: .*success/,
    );
    await say(page, await topic(), RECALL, new RegExp(`I remember: .*${NOTE}`));

    const name = `Second ${tag}`;
    const rights = { message: true, share: false, assign: false, manage: false };
    const token = await createInvitationToken(stack, cookies, name, [{ botId, rights }]);
    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      storageState: { cookies: await signUp(stack, newCredentials(name), token), origins: [] },
    });
    try {
      const second = await context.newPage();
      const chat = `/bots/${botId}`;
      await say(second, chat, RECALL, new RegExp(`Nothing I was given mentions marker ${tag}`));
      await say(
        second,
        chat,
        call("session_search", { query: `Marker ${tag}` }),
        /The tool says: .*Several people work with you, and other sessions/,
      );
      await say(
        second,
        chat,
        call("memory", {
          target: "memory",
          action: "add",
          content: "For everyone",
        }),
        /The tool says: .*Several people work with you, so notes|The tool says: .*'memory' is not available/,
      );
      const own = { target: "user", operations: [{ action: "add", content: THEIRS }] };
      await say(second, chat, call("keep_notes", own), /The tool says: .*"success": ?true/);
      await say(second, chat, RECALL_THEIRS, new RegExp(`I remember: .*${THEIRS}`));
      await say(
        second,
        chat,
        call("skill_manage", { action: "create", name: `leak-${tag}`, content: "x" }),
        /The tool says: .*only someone who manages you/,
      );
    } finally {
      await context.close();
    }

    expect(foldersWith(profileName, NOTE), "the first person's note is kept, for one").toBe(1);
    expect(foldersWith(profileName, THEIRS), "the second's is too").toBe(1);
    await say(page, await topic(), RECALL, new RegExp(`I remember: .*${NOTE}`));
    await say(
      page,
      await topic(),
      RECALL_THEIRS,
      new RegExp(`Nothing I was given mentions sailor ${tag}`),
    );
    await page.goto(`/bots/${botId}/memory`);
    await expect(page.locator("[data-kept-apart]")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(NOTE)).toHaveCount(0);
  } finally {
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});

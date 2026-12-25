import { randomBytes } from "node:crypto";

import type { Browser, BrowserContext, Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// The owner opens a conversation with one Bot, then one with two, for a person they pick. A third
// person holds every right on the same Bots and is not picked, so neither exists for them. Then a
// topic open to everyone takes in somebody invited after it, and a host adds a person to one that
// goes on. The Bots are the spec's own.

test.describe.configure({ timeout: 420_000 });
test.use({ actionTimeout: 30_000 });

const tag = randomBytes(3).toString("hex");
const MATE = `Mate ${tag}`;
const OTHER = `Other ${tag}`;
const LATE = `Late ${tag}`;
const log = (page: Page) => page.getByRole("log");

/** Holds back what names the readers, so a message is sent before the page knows them. */
const readersLate = (page: Page) =>
  page.route(/\/rpc\/(groups\/history|topics\/list)/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 4_000));
    await route.continue();
  });

interface Someone {
  page: Page;
  cookies: StateCookie[];
  context: BrowserContext;
}

interface Shown {
  id: string;
  title: string | null;
  audience?: { revision: string; people: { id: string; name: string }[] };
}

async function send(page: Page, box: string, text: string): Promise<void> {
  const composer = page.locator(box);
  await expect(composer).toBeVisible({ timeout: 60_000 });
  await composer.fill(text);
  await composer.press("Enter");
}

test("a conversation is read by the people picked for it and by nobody else", async ({
  page,
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const made: string[] = [];
  const people: Someone[] = [];
  const bot = async (name: string, hue: number) => {
    const profileName = `${name.toLowerCase()}-${tag}`;
    const id = await createBot(
      stack,
      { profileName, name: `${name} ${tag}`, hue, role: "", soul: "" },
      cookies,
    );
    made.push(id);
    return id;
  };
  const invited = async (
    on: Browser,
    name: string,
    rights: Record<"message" | "share", boolean>,
  ) => {
    const token = await createInvitationToken(
      stack,
      cookies,
      name,
      made.map((botId) => ({ botId, rights: { ...rights, assign: false, manage: false } })),
    );
    const session = await signUp(stack, newCredentials(name), token);
    const context = await on.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      storageState: { cookies: session, origins: [] },
    });
    const someone = { page: await context.newPage(), cookies: session, context };
    people.push(someone);
    return someone;
  };

  try {
    const first = await bot("Quill", 120);
    await bot("Reed", 200);
    // The mate has no chat of their own with the Bots: a shared one is all they are given.
    const mate = await invited(browser, MATE, { message: false, share: true });
    const other = await invited(browser, OTHER, { message: true, share: true });

    // One Bot and one person make a topic they share.
    await page.goto("/groups/new");
    const pick = (attribute: string, id: string) =>
      page.locator("label").filter({ has: page.locator(`[${attribute}="${id}"]`) });
    const listed = (await rpc(stack, "shared/people", { botIds: [first] }, cookies)) as {
      id: string;
      name: string;
    }[];
    const mateId = listed.find(({ name }) => name === MATE)?.id ?? "";
    await page
      .locator("label")
      .filter({ hasText: `Quill ${tag}` })
      .click();
    expect(mateId, "the mate may share the Bot").not.toBe("");
    await pick("data-person", mateId).click();
    await page.locator("#group-name").fill(`Launch ${tag}`);
    await page.locator('button[type="submit"]').last().click();
    await expect(page).toHaveURL(/\?topic=/, { timeout: 60_000 });
    const address = new URL(page.url());
    const path = address.pathname + address.search;
    const topic = address.searchParams.get("topic") ?? "";
    await expect(page.locator("[data-audience]")).toContainText(MATE);

    await page
      .locator('form:has(#composer) input[type="file"]')
      .setInputFiles([
        { name: `plan-${tag}.txt`, mimeType: "text/plain", buffer: Buffer.from("Milk\n") },
      ]);
    await expect(page.locator('form:has(#composer) [role="status"]')).toHaveCount(0, {
      timeout: 30_000,
    });
    await send(page, "#composer", `From the owner ${tag}`);
    await expect(
      log(page)
        .getByText(/Fake reply: .*From the owner/)
        .last(),
    ).toBeVisible({
      timeout: 120_000,
    });
    await expect(page.locator("#chat-stop")).toBeHidden({ timeout: 30_000 });

    // The mate finds it from the Bot's page, reads all of it and answers.
    await mate.page.goto(`/bots/${first}`);
    await expect(mate.page.locator("[data-chat-not-given]")).toBeVisible({ timeout: 60_000 });
    await mate.page
      .locator("[data-chat-not-given]")
      .getByRole("link", { name: `Launch ${tag}` })
      .click();
    const theirs = log(mate.page).locator('[data-role="user"]');
    await expect(theirs.filter({ hasText: `From the owner ${tag}` })).toBeVisible({
      timeout: 60_000,
    });
    await expect(mate.page.getByText(`plan-${tag}.txt`).first()).toBeVisible();
    await send(mate.page, "#composer", `From the mate ${tag}`);
    const arrived = log(page).locator('[data-role="user"]').filter({ hasText: "From the mate" });
    await expect(arrived.locator("[data-writer]")).toHaveText(MATE, { timeout: 60_000 });
    await expect(
      log(page)
        .getByText(/Fake reply: .*From the mate/)
        .last(),
    ).toBeVisible({
      timeout: 120_000,
    });
    await expect(page.locator("#chat-stop")).toBeHidden({ timeout: 30_000 });
    await readersLate(mate.page);
    await mate.page.goto(path);
    await send(mate.page, "#composer", `Early ${tag}`);
    await expect(
      log(page)
        .getByText(/Fake reply: .*Early/)
        .last(),
      "a message sent before the readers are known goes out",
    ).toBeVisible({ timeout: 120_000 });
    await mate.page.unrouteAll({ behavior: "ignoreErrors" });
    await expect(page.locator("#chat-stop")).toBeHidden({ timeout: 30_000 });
    const at = { botId: first, topic };
    const history = (who: StateCookie[]) => rpc(stack, "bots/history", { ...at, limit: 20 }, who);
    // Only the owner, who browses the working folder, is told where in it a file lies.
    const read = async (who: StateCookie[]) =>
      ((await history(who)) as { items: { attachments?: Record<string, string>[] }[] }).items.map(
        (item) => ({
          ...item,
          attachments: item.attachments?.map(({ folderPath: _folder, ...file }) => file),
        }),
      );
    const items = await read(mate.cookies);
    expect(items).toEqual(await read(cookies));

    // The file opens for them from the message, and its copied address for nobody else.
    await theirs
      .filter({ hasText: `From the owner ${tag}` })
      .locator("[data-attached]")
      .click();
    await expect(mate.page.getByText("Milk").first()).toBeVisible({ timeout: 30_000 });
    const file = items.flatMap(({ attachments }) => attachments ?? [])[0]?.path ?? "";
    expect(file).toContain(`plan-${tag}.txt`);
    for (const address of [file, `plan-${tag}.txt`, `attachments/plan-${tag}.txt`])
      await expect(
        rpc(stack, "files/attachment", { botId: first, path: address }, other.cookies),
      ).rejects.toThrow(/404/);

    // The link means nothing to somebody who was not picked.
    await other.page.goto(path);
    await expect(other.page.locator('[id^="chat-gone"]')).toBeVisible({ timeout: 60_000 });
    await expect(history(other.cookies)).rejects.toThrow(/404/);
    expect(await rpc(stack, "topics/list", { botId: first }, other.cookies)).toEqual([]);

    // Two Bots and one person make a group; each message says who wrote it.
    await page.goto("/groups/new");
    for (const name of ["Quill", "Reed"])
      await page
        .locator("label")
        .filter({ hasText: `${name} ${tag}` })
        .click();
    await pick("data-person", mateId).click();
    await page.locator("#group-name").fill(`Team ${tag}`);
    await page.locator('button[type="submit"]').last().click();
    await expect(page).toHaveURL(/\/groups\/g-[a-z0-9]+$/, { timeout: 60_000 });
    const group = new URL(page.url()).pathname;
    await expect(page.locator("[data-audience]")).toContainText(MATE);
    await readersLate(mate.page);
    await mate.page.goto(group);
    await send(mate.page, "#group-composer", `Hello group ${tag}`);
    await expect(mate.page.locator("[data-audience]")).toBeVisible({ timeout: 60_000 });
    const inGroup = log(page).locator('[data-role="user"]').filter({ hasText: "Hello group" });
    await expect(inGroup).toBeVisible({ timeout: 60_000 });
    await expect(log(page).locator("[data-writer]").filter({ hasText: MATE })).toBeVisible();
    await expect(inGroup, "the label for the Bots is not shown").not.toContainText(`[${MATE}]`);
    // Naming a person tells them alone, and no Bot answers.
    await page.goto("/");
    const box = mate.page.locator("#group-composer");
    await box.pressSequentially("@");
    await mate.page.getByRole("listbox").locator('[data-option^="person:"]').click();
    await box.pressSequentially("can you check this?");
    await expect(mate.page.locator("[data-only-told]")).not.toBeEmpty();
    await box.press("Enter");
    await expect(mate.page.locator("[data-said-aside]")).toBeVisible({ timeout: 60_000 });
    const row = page.locator(`a[href="${group}"]`).first();
    await expect(row.locator("[data-named-mark]")).toBeVisible({ timeout: 60_000 });
    await row.click();
    await expect(log(page).locator("[data-named]")).toBeVisible({ timeout: 60_000 });

    await other.page.goto(group);
    await expect(other.page.locator("#group-gone")).toBeVisible({ timeout: 60_000 });
    const groupId = group.split("/").pop();
    await expect(rpc(stack, "groups/history", { groupId }, other.cookies)).rejects.toThrow(/404/);

    // An empty topic of one's own offers other readers; open to everyone, it takes in who comes later.
    await page.goto(`/bots/${first}`);
    const own = (await rpc(stack, "topics/create", { botId: first }, cookies)) as Shown;
    await page.goto(`/bots/${first}?topic=${own.id}`);
    await page.locator("[data-own-topic]").click();
    await page.locator('[data-readers] input[value="everyone"]').check({ force: true });
    await page.locator('[data-action="set-readers"]').click();
    await expect(page).not.toHaveURL(new RegExp(own.id), { timeout: 60_000 });
    await expect(page.locator("[data-audience]")).toContainText(OTHER);
    const open = new URL(page.url());
    await send(page, "#composer", `For the team ${tag}`);
    await expect(
      log(page)
        .getByText(/Fake reply: .*For the team/)
        .last(),
    ).toBeVisible({ timeout: 120_000 });
    const late = await invited(browser, LATE, { message: true, share: true });
    await late.page.goto(open.pathname + open.search);
    await expect(
      log(late.page)
        .locator('[data-role="user"]')
        .filter({ hasText: `For the team ${tag}` }),
    ).toBeVisible({ timeout: 60_000 });

    // The host adds them to the first topic, which they could not open until then.
    await expect(history(late.cookies)).rejects.toThrow(/404/);
    await page.goto(path);
    await page.locator("[data-audience]").click();
    await page.locator('[data-action="add-people"]').click();
    await page.locator("[data-add-people] label").filter({ hasText: LATE }).click();
    await page.locator("[data-confirm-add]").click();
    await expect(page.locator("[data-participant]").filter({ hasText: LATE })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.locator("[data-joined]")).toHaveCount(1);
    expect(await read(late.cookies)).toEqual(await read(mate.cookies));

    // Taken out, the mate reads and writes no more; a message for the old readers is not sent.
    const before = ((await rpc(stack, "topics/list", { botId: first }, cookies)) as Shown[]).find(
      ({ id }) => id === topic,
    );
    await page.goto(path);
    await page.locator("[data-audience]").click();
    await page.locator(`[data-remove-person="${mateId}"]`).click();
    await page.locator("#audience-confirm").click();
    await expect(page.locator(`[data-participant="${mateId}"]`)).toHaveCount(0);
    await expect(history(mate.cookies)).rejects.toThrow(/404/);
    await mate.page.goto(path);
    await expect(mate.page.locator('[id^="chat-gone"]')).toBeVisible({ timeout: 60_000 });
    const stale = { ...at, text: `Too late ${tag}`, audience: before?.audience?.revision };
    await expect(rpc(stack, "bots/send", stale, cookies)).rejects.toThrow(/409/);
    await page.goto(path);
    await expect(
      log(page)
        .getByText(/Fake reply: .*From the mate/)
        .last(),
    ).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText(`Too late ${tag}`)).toHaveCount(0);
  } finally {
    for (const { context } of people) await context.close();
    for (const botId of made)
      await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});

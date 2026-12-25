import { randomBytes } from "node:crypto";

import type { Page, Route } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A Bot's mail address (/bots/<id>/mail) and the addresses a person writes from (/settings/mail).
// The stack has no mail server: a mailbox nobody can reach is refused for real, and what a working
// one shows is answered at the network level. Whose mail starts work is held by
// packages/api/src/mail/desk.test.ts. Elements are found by id and data attribute.

test.describe.configure({ timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const answer = (route: Route, json: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ json }) });

test("a mailbox nobody can reach is refused, and the Bot has no address", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const botId = await createBot(
    stack,
    { profileName: `mail-${tag}`, name: `Mail ${tag}`, hue: 150, role: "", soul: "" },
    cookies,
  );
  try {
    await page.goto(`/bots/${botId}/about`);
    await page.locator("#bot-mail").click({ timeout: 60_000 });
    await expect(page).toHaveURL(new RegExp(`/bots/${botId}/mail$`));
    const form = page.locator("#mail-set-up");
    await expect(form).toBeVisible({ timeout: 60_000 });
    await capture("mail-set-up", async (each) => {
      await each.goto(`/bots/${botId}/mail`);
      await expect(each.locator("#mail-set-up")).toBeVisible({ timeout: 60_000 });
    });

    await form.locator("#mail-mailbox").fill("office@gmail.com");
    await expect(form.locator("#mail-imap"), "a known service names its servers").toHaveCount(0);
    await form.locator("#mail-mailbox").fill("office@office.test");
    await form.locator("#mail-password").fill(randomBytes(12).toString("hex"));
    await expect(form.locator('button[type="submit"]')).toBeDisabled();
    await form.locator("#mail-imap").fill("127.0.0.1");
    await form.locator("#mail-smtp").fill("127.0.0.1");
    await form.locator('button[type="submit"]').click();
    await expect(form.getByRole("alert")).toBeVisible({ timeout: 150_000 });
    expect(await rpc(stack, "mail/address", { botId }, cookies)).toMatchObject({ address: null });
  } finally {
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});

test("an owner sees what started nothing and deletes it, and a forged mail waits in For you", async ({
  page,
  capture,
}) => {
  const day = Date.now() - 60_000;
  let mails = [
    { id: "m1", from: "stranger@out.test", name: "Stranger", subject: "Hello", reason: "unknown" },
    { id: "m2", from: "deniz@out.test", name: "Deniz", subject: "Away", reason: "automated" },
  ].map((mail) => ({ ...mail, at: day }));
  let notices = [
    {
      id: "m3",
      botId: fixtures.ada,
      address: "ada@office.test",
      subject: "Pay this today",
      at: day,
      what: "unproven",
      topic: null,
    },
  ];
  const mailbox = async (each: Page) => {
    await each.route(/\/rpc\/mail\/address/, (route) =>
      answer(route, {
        address: "ada@office.test",
        mailbox: "office@office.test",
        lookedAt: day,
        trouble: null,
        mine: ["deniz@out.test"],
      }),
    );
    await each.route(/\/rpc\/mail\/others/, (route) => answer(route, mails));
    await each.route(/\/rpc\/mail\/deleteOther/, (route) => {
      mails = mails.filter(({ id }) => id !== "m2");
      return answer(route, { moved: true });
    });
    await each.route(/\/rpc\/mail\/notices/, (route) => answer(route, notices));
    await each.route(/\/rpc\/mail\/seeNotice/, (route) => {
      notices = [];
      return answer(route, { ok: true });
    });
  };
  const open = async (each: Page) => {
    await mailbox(each);
    await each.goto(`/bots/${fixtures.ada}/mail`);
    await expect(each.locator("[data-mail]").first()).toBeVisible({ timeout: 60_000 });
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await expect(page.locator("#mail-address-shown")).toHaveText("ada@office.test");
  await capture("mail-address", open);
  await expect(
    page.locator('[data-reason="automated"] [data-action="add-sender"]'),
    "a machine is nobody to add",
  ).toHaveCount(0);
  await page.locator('[data-reason="unknown"] [data-action="add-sender"]').click();
  const sheet = page.locator("dialog[open]");
  await expect(sheet.locator('button[type="submit"]')).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await page.locator('[data-reason="automated"] [data-action="delete-mail"]').click();
  await expect(page.locator("[data-mail]")).toHaveCount(1);

  await page.goto("/waiting");
  const notice = page.locator('[data-mail-notice="unproven"]');
  await expect(notice).toBeVisible({ timeout: 60_000 });
  await capture("mail-notice", async (each) => {
    await mailbox(each);
    await each.goto("/waiting");
    await expect(each.locator("[data-mail-notice]")).toBeVisible({ timeout: 60_000 });
  });
  await notice.locator('[data-action="see-mail"]').click();
  await expect(notice).toHaveCount(0);
});

test("a person's address needs a Bot that can send its link, and an old link confirms nothing", async ({
  page,
  capture,
}) => {
  const link = randomBytes(32).toString("base64url");
  const open = async (each: Page) => {
    await each.goto(`/settings/mail?confirm=${link}`);
    await expect(each.locator("#mail-confirm")).toBeVisible({ timeout: 60_000 });
    await expect(each.locator("#mail-add")).toBeVisible();
  };
  await open(page);
  await capture("mail-own-addresses", open);
  await page.locator("#mail-confirm button").click();
  await expect(page.locator("#mail-confirm").getByRole("alert")).toBeVisible({ timeout: 60_000 });

  await page.locator("#mail-own-address").fill("deniz@out.test");
  await page.locator('#mail-add button[type="submit"]').click();
  await expect(page.locator("#mail-add").getByRole("alert")).toBeVisible({ timeout: 60_000 });
});

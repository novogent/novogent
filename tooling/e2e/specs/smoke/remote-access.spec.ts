import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { expect, test } from "../../src/test.ts";

// Remote access as the run's owner, on the stack's scratch installation (`NOVOGENT_HOME`, without
// a service): the page shows how people reach Novogent, refuses a malformed address before anything
// is set up, and switches to an own domain behind a reverse proxy, which the installation saves
// for its next start. Nothing reaches Cloudflare or Tailscale. Elements are found by id, role and
// value, never by translated text.

test.describe.configure({ mode: "serial" });

const ACT = { timeout: 30_000 };
const form = (page: Page) => page.locator("#remote-access-change");
const choose = (page: Page, value: string) =>
  form(page).locator(`label:has(> input[type="radio"][value="${value}"])`).click(ACT);
const field = (page: Page) => form(page).locator("input:not([type=radio])").first();

async function open(page: Page): Promise<void> {
  await page.goto("/settings/remote-access");
  await expect(form(page)).toBeVisible({ timeout: 60_000 });
}

async function switchToProxy(page: Page): Promise<void> {
  await open(page);
  await choose(page, "proxy");
  await field(page).fill("https://novogent.example.test", ACT);
  await form(page).locator('button[type="submit"]').click(ACT);
  await expect(page.locator("#remote-access-done")).toBeVisible({ timeout: 60_000 });
}

test("Settings leads the owner to remote access, which names the way people reach Novogent now", async ({
  page,
  capture,
  stack,
  owner,
}) => {
  await page.goto("/settings");
  await page.locator('a[href="/settings/remote-access"]').click(ACT);
  await expect(page.locator("#remote-access-now")).toBeVisible({ timeout: 60_000 });
  await expect(form(page).locator('input[type="radio"][value="local"]')).toBeChecked();
  // A tunnel goes to the socket only the server's account can open, or the port where there is none.
  const { cookies } = await owner.session();
  const { socket, port } = (await rpc(stack, "remoteAccess/status", undefined, cookies)) as {
    socket: string | null;
    port: number;
  };
  await choose(page, "cloudflare-token");
  await expect(form(page)).toContainText(socket ? `unix:${socket}` : `http://127.0.0.1:${port}`);
  await capture("remote-access-form", open);
});

test("a malformed address is refused and nothing changes", async ({
  page,
  capture,
  stack,
  owner,
}, info) => {
  const refuse = async (each: Page) => {
    await open(each);
    await choose(each, "cloudflare");
    await field(each).fill("not a host", ACT);
    await form(each).locator('button[type="submit"]').click(ACT);
    await expect(form(each).locator('input[aria-invalid="true"]')).toHaveCount(1, ACT);
  };
  await refuse(page);
  await capture("remote-access-refused", refuse);
  const { cookies } = await owner.session();
  const status = (await rpc(stack, "remoteAccess/status", undefined, cookies)) as { kind?: string };
  expect(status.kind).toBe("local");
  unreached(
    info,
    "remote-access-leaving",
    "the smoke stack's page is on this computer's own address, which every way of access keeps",
  );
  unreached(info, "remote-access-sign-in", "a Cloudflare sign-in needs a real Cloudflare account");
});

test("switching to an own domain saves it and shows the proxy's settings", async ({
  page,
  capture,
  stack,
  owner,
}) => {
  await switchToProxy(page);
  await expect(page.locator("#remote-access-done pre")).toContainText("novogent.example.test");
  await capture("remote-access-saved", switchToProxy);
  const { cookies } = await owner.session();
  const status = (await rpc(stack, "remoteAccess/status", undefined, cookies)) as { kind?: string };
  expect(status.kind).toBe("proxy");
});

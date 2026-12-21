import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { choose } from "../../src/controls.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A Bot's Connections and Passwords pages (/bots/$botId/connections, /bots/$botId/passwords) and
// the sign-in return page, with ada of the development Hermes. Nothing here signs in to a real
// service: a connection's sign-in registers Novogent with the service's maker, so the spec adds a
// connection by an address on this machine that answers nothing, and saves made-up passwords that
// it removes again.

const OVERVIEW = /\/rpc\/connections\/overview/;
const PASSWORDS = /\/rpc\/passwords\/overview/;
const busy = (page: Page) => page.locator('main [role="status"][aria-busy="true"]');
const connectNotion = (page: Page) =>
  page.getByRole("button", { name: /^(Connect Notion|Notion bağla)$/ });
const search = (page: Page) => page.locator('main input[type="search"]');
const catalogLink = (page: Page, connection: string) =>
  page.locator(`main a[href="/bots/${fixtures.ada}/connections?connection=${connection}"]`);

// In an evidence run each capture takes twelve screenshots of a long page; a test holds a few of them.
test.describe.configure({ timeout: 900_000 });

async function openConnections(page: Page, query = ""): Promise<void> {
  await page.goto(`/bots/${fixtures.ada}/connections${query}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(busy(page)).toHaveCount(0, { timeout: 60_000 });
}

async function openPasswords(page: Page, query = ""): Promise<void> {
  await page.goto(`/bots/${fixtures.ada}/passwords${query}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(busy(page)).toHaveCount(0, { timeout: 60_000 });
}

test("ada's Connections page lists the catalog and filters it as the person types", async ({
  page,
  capture,
}, info) => {
  await openConnections(page);
  await expect(catalogLink(page, "notion")).toBeVisible();
  await capture("connections-catalog", async (each) => {
    await openConnections(each);
    await expect(catalogLink(each, "notion")).toBeVisible();
  });

  // Keyboard only: the search field filters as the person types.
  await search(page).focus();
  await page.keyboard.type("no connection is called this");
  await expect(page.locator('main p[role="status"]')).toBeVisible();
  await capture("connections-search-empty", async (each) => {
    await openConnections(each);
    await search(each).fill("no connection is called this");
    await expect(each.locator('main p[role="status"]')).toBeVisible();
  });
  await search(page).fill("notion");
  await expect(catalogLink(page, "notion")).toHaveCount(1);
  await expect(catalogLink(page, "linear")).toHaveCount(0);

  unreached(
    info,
    "connections-insecure-note",
    "the stack serves the app on 127.0.0.1, which counts as secure; the note shows on a plain-http LAN address",
  );
  unreached(info, "connections-unavailable", "the development Hermes serves the connections API");
});

test("a connection's page offers its sign-in and says so when the sign-in cannot start", async ({
  page,
  capture,
}, info) => {
  await openConnections(page);
  await catalogLink(page, "notion").click();
  await expect(page).toHaveURL(
    new RegExp(`/bots/${fixtures.ada}/connections\\?connection=notion$`),
  );
  await expect(connectNotion(page)).toBeEnabled();
  await capture("connections-detail", async (each) => {
    await openConnections(each, "?connection=notion");
    await expect(connectNotion(each)).toBeEnabled();
  });

  await capture("connections-connect-failed", async (each) => {
    await each.route(/\/rpc\/connections\/connect/, (route) =>
      route.fulfill({ status: 500, body: "" }),
    );
    await openConnections(each, "?connection=notion");
    await connectNotion(each).click();
    await expect(each.locator('main [role="alert"]')).toBeVisible();
    // The tab opened for the sign-in closes when the sign-in does not start.
    for (const other of each.context().pages()) if (other !== each) await other.close();
  });

  unreached(
    info,
    "connections-signing-in",
    "starting a real sign-in registers Novogent with the service's maker, an outside effect; the waiting and blocked phases have no stand-in on the development Hermes",
  );
  unreached(
    info,
    "connections-connect-card",
    "the card opens when a Bot calls manage_connections on a turn; the fake model never calls a tool",
  );
});

test("a connection added by its address shows on ada, switches off and on, and goes away again", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const connectionId = `smoke-${randomBytes(12).toString("hex")}`;
  const row = (each: Page) =>
    each.locator("main li").filter({ has: each.locator(`a[href$="connection=${connectionId}"]`) });

  await openConnections(page);
  await page.locator(`main a[href="/bots/${fixtures.ada}/connections?add=address"]`).click();
  await page.locator("#connection-address").fill("http://localhost:9/mcp");
  await page.locator("#connection-name").fill(connectionId);
  let removed = false;
  try {
    await page.locator("#connection-name").press("Enter");
    await expect(page).toHaveURL(new RegExp(`connection=${connectionId}$`), { timeout: 60_000 });
    await expect(page.getByRole("switch")).toHaveAttribute("aria-checked", "true");

    await openConnections(page);
    await expect(row(page).getByRole("switch")).toHaveAttribute("aria-checked", "true");
    await capture("connections-connected", async (each) => {
      await openConnections(each);
      // An address nothing answers on reads as "can't reach it" once Hermes has tried it.
      await expect(row(each).locator(".text-warning")).toBeVisible({ timeout: 60_000 });
    });

    await row(page).getByRole("switch").press("Space");
    await expect(row(page).getByRole("switch")).toHaveAttribute("aria-checked", "false", {
      timeout: 30_000,
    });
    await page.reload();
    await expect(row(page).getByRole("switch"), "the switch is kept by Hermes").toHaveAttribute(
      "aria-checked",
      "false",
      { timeout: 60_000 },
    );

    await openConnections(page, `?connection=${connectionId}`);
    await page.locator("main button.text-danger").click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}/connections$`));
    await expect(page.locator(`a[href$="connection=${connectionId}"]`)).toHaveCount(0, {
      timeout: 30_000,
    });
    removed = true;
  } finally {
    if (!removed) {
      await rpc(
        stack,
        "connections/remove",
        { botId: fixtures.ada, connection: connectionId },
        (await owner.session()).cookies,
      );
    }
  }
});

test("the Connections page shows a skeleton while loading and an error with a retry", async ({
  capture,
}) => {
  await capture(
    "connections-loading",
    async (each) => {
      await each.route(OVERVIEW, () => undefined);
      await each.goto(`/bots/${fixtures.ada}/connections`);
      await expect(busy(each)).toBeVisible();
    },
    { ignore: OVERVIEW },
  );
  await capture("connections-error", async (each) => {
    await each.route(OVERVIEW, (route) => route.abort());
    await each.goto(`/bots/${fixtures.ada}/connections`);
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
  });
});

test("a query without its own error state says so in a toast, and Try again reads it again", async ({
  page,
}) => {
  const BOTS = /\/rpc\/bots\/list/;
  await page.route(BOTS, (route) => route.abort());
  await page.goto(`/bots/${fixtures.ada}/connections`);
  const toast = page.locator("[data-sonner-toast]").filter({ has: page.locator("button") });
  // The query is tried three more times, over about seven seconds, before it counts as failed.
  await expect(toast).toHaveCount(1, { timeout: 30_000 });
  await expect(toast, "the server's own error text stays out").not.toContainText("Error:");
  await page.unroute(BOTS);
  const read = page.waitForResponse(BOTS);
  await toast.locator("button").click();
  expect((await read).ok(), "Try again reads the query again").toBe(true);
  await expect(toast).toHaveCount(0);
});

test("the sign-in return page says an unknown sign-in has ended and removes the code from the address", async ({
  page,
  capture,
}) => {
  await page.goto("/connection-return/notion?code=made-up&state=made-up");
  await expect(page.locator("main a")).toBeVisible({ timeout: 60_000 });
  expect(new URL(page.url()).search, "the one-time code leaves the address").toBe("");
  await capture("connection-return-expired", async (each) => {
    await each.goto("/connection-return/notion?code=made-up&state=made-up");
    await expect(each.locator("main a")).toBeVisible({ timeout: 60_000 });
  });
});

test("ada's Passwords page saves a login and a card, lists them without their secrets and removes them", async ({
  page,
  capture,
}, info) => {
  const tag = randomBytes(3).toString("hex");
  const password = randomBytes(12).toString("base64url");
  await openPasswords(page);
  await expect(page.locator("main [aria-labelledby='password-sources']")).toBeVisible();
  await capture("passwords", async (each) => {
    await openPasswords(each);
    await expect(each.locator("main [data-action='add-password']")).toBeVisible();
  });

  await page.locator("main [data-action='add-password']").click();
  await expect(page).toHaveURL(/add=true/);
  await capture("passwords-form", async (each) => {
    await openPasswords(each, "?add=true");
    await expect(each.locator("#password-site")).toBeVisible();
  });

  // Keyboard only: the fields in order, then Enter saves.
  await page.locator("#password-site").fill(`login-${tag}.example`);
  await page.locator("#password-identifier").fill(`smoke-${tag}@example.com`);
  await page.locator("#password-password").fill(password);
  await page.locator("#password-label").fill(`Smoke login ${tag}`);
  await page.locator("#password-label").press("Enter");
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}/passwords$`), { timeout: 60_000 });
  const login = page.locator("main li").filter({ hasText: `Smoke login ${tag}` });
  await expect(login).toBeVisible();
  await expect(page.locator("main"), "a saved password is never shown back").not.toContainText(
    password,
  );

  await page.locator("main [data-action='add-password']").click();
  await page
    .locator("main fieldset label")
    .filter({ has: page.locator('input[value="card"]') })
    .click();
  await page.locator("#password-site").fill(`shop-${tag}.example`);
  await page.locator("#password-number").fill("4242 4242 4242 4242");
  await choose(page, page.locator("#password-month"), "12");
  await choose(page, page.locator("#password-year"), String(new Date().getFullYear() + 2));
  await page.locator("#password-cvc").fill("123");
  await page.locator("main form button[type='submit']").click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}/passwords$`), { timeout: 60_000 });
  const card = page.locator("main li").filter({ hasText: `shop-${tag}.example` });
  await expect(card).toContainText("4242");

  await capture("passwords-list", async (each) => {
    await openPasswords(each);
    await expect(each.locator("main li").filter({ hasText: `Smoke login ${tag}` })).toBeVisible();
  });

  for (const item of [login, card]) {
    await item.getByRole("button").first().click();
    await item.getByRole("group").getByRole("button").first().click();
    await expect(item).toHaveCount(0, { timeout: 30_000 });
  }

  await capture("passwords-error", async (each) => {
    await each.route(PASSWORDS, (route) => route.abort());
    await each.goto(`/bots/${fixtures.ada}/passwords`);
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
  });
  unreached(info, "passwords-unavailable", "the development Hermes answers the vault methods");
  unreached(
    info,
    "passwords-manager-unlocked",
    "no password manager (1Password, Bitwarden) is installed next to the development Hermes",
  );
});

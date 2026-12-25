import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { rpc, type StateCookie } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { settleChat } from "../../src/chat.ts";
import { busy } from "../../src/controls.ts";
import {
  newNotesKey as newKey,
  NOTES_CONNECTION as CONNECTION,
  NOTES_KEY as KEY,
  notesConnectionSeen as seenByConnection,
  sha256Text as sha256,
  storedKeyHash as storedHashOf,
  storedNotesKeyHash,
} from "../../src/notes-connection.ts";
import { devHermesHome } from "../../src/paths.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A connection a Bot adds from its chat (/bots/$botId), then its key on the Passwords page, with bora
// of the development Hermes. The fake model's connect scenario has bora install "novogent-notes", an
// MCP server the fake model serves on loopback behind a key, with Hermes's manage_connections. The
// key typed into the card must reach the server and bora's credential store and nothing else: not
// the chat, not Hermes's session files or logs.

const profile = join(devHermesHome, "profiles", "bora");
const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");
const keyField = (page: Page) => log(page).locator(`#connect-${CONNECTION}-${KEY}`);
const keyRow = (page: Page) => page.locator(`#bot-keys-list li[data-key="${KEY}"]`);
const storedKeyHash = () => storedNotesKeyHash("bora");
/** The card's receipt for one connection connected, in either language. */
const CONNECTED = /^(1 of 1 connected|1 bağlantıdan 1 tanesi bağlandı)$/;

test.describe.configure({ timeout: 900_000 });

async function cookiesOf(owner: { session(): Promise<{ cookies: StateCookie[] }> }) {
  return (await owner.session()).cookies;
}

/**
 * Files Hermes wrote since `since` that hold `text`, bora's credential store aside: everything in
 * bora's profile, and the home's own databases, sessions and logs, where a gateway serving several
 * profiles keeps its records.
 */
function filesHolding(text: string, since: number): string[] {
  const found: string[] = [];
  const needle = Buffer.from(text);
  const credentials = join(profile, ".env");
  const visit = (path: string) => {
    const stat = statSync(path);
    if (path !== credentials && stat.mtimeMs >= since && readFileSync(path).includes(needle))
      found.push(path);
  };
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) visit(path);
    }
  };
  walk(profile);
  walk(join(devHermesHome, "sessions"));
  walk(join(devHermesHome, "logs"));
  for (const entry of readdirSync(devHermesHome, { withFileTypes: true }))
    if (entry.isFile()) visit(join(devHermesHome, entry.name));
  return found;
}

async function openPasswords(page: Page): Promise<void> {
  await page.goto(`/bots/${fixtures.bora}/passwords`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(busy(page)).toHaveCount(0, { timeout: 60_000 });
}

test("the websites a Bot is signed in to are listed, and signing out of one asks once", async ({
  page,
  capture,
}) => {
  // The development Bots keep no browser profile, so the server's answers are written here.
  let sites = [
    {
      site: "mail.shop.example",
      how: "login",
      at: Date.now(),
      waiting: false,
      also: ["shop.example"],
    },
    { site: "bank.example", how: "person", at: Date.now(), waiting: false, also: [] },
  ];
  const answer = (value: unknown) => ({
    contentType: "application/json",
    body: JSON.stringify({ json: value }),
  });
  const mocked = async (each: Page) => {
    await each.route(/\/rpc\/computer\/signIns/, (route) =>
      route.fulfill(answer({ kept: true, sites })),
    );
    await each.route(/\/rpc\/computer\/signOut/, (route) => {
      sites = sites.map((one) => ({
        ...one,
        waiting: one.waiting || one.site.startsWith("mail."),
      }));
      return route.fulfill(answer({ state: "waiting", also: [] }));
    });
  };
  const row = (each: Page, site: string) => each.locator(`[data-site="${site}"]`);
  await mocked(page);
  await openPasswords(page);
  await expect(row(page, "bank.example")).toBeVisible();
  await row(page, "mail.shop.example").getByRole("button").click();
  await expect(row(page, "mail.shop.example")).toContainText(": shop.example");
  await capture("passwords-sign-ins", async (each) => {
    await mocked(each);
    await openPasswords(each);
    await expect(row(each, "bank.example")).toBeVisible();
  });
  await row(page, "mail.shop.example").getByRole("group").getByRole("button").first().click();
  await expect(row(page, "mail.shop.example").getByRole("button")).toHaveCount(0);
  await expect(row(page, "bank.example").getByRole("button")).toHaveCount(1);

  // A browser that forgets its sign-ins has no list.
  await page.unroute(/\/rpc\/computer\/signIns/);
  await page.route(/\/rpc\/computer\/signIns/, (route) =>
    route.fulfill(answer({ kept: false, sites: [] })),
  );
  await openPasswords(page);
  await expect(page.locator("#bot-keys")).toBeVisible();
  await expect(page.locator("#bot-sign-ins")).toHaveCount(0);
});

test("a key typed into the card a Bot shows in its chat reaches the connection and the Bot's credential store, never the chat", async ({
  page,
  capture,
  owner,
  stack,
}, info) => {
  const cookies = await cookiesOf(owner);
  // A run that ended early may have left the connection or its key on bora.
  await rpc(
    stack,
    "connections/remove",
    { botId: fixtures.bora, connection: CONNECTION },
    cookies,
  ).catch(() => undefined);
  await rpc(stack, "passwords/removeKey", { botId: fixtures.bora, name: KEY }, cookies).catch(
    () => undefined,
  );

  await settleChat(page, fixtures.bora);
  const key = newKey();
  const since = Date.now() - 1_000;
  await composer(page).fill(`Connect my notes [[scenario: connect ${CONNECTION}]]`);
  await composer(page).press("Enter");
  await expect(keyField(page)).toBeVisible({ timeout: 90_000 });
  await expect(keyField(page)).toHaveAttribute("type", "password");
  await expect(
    log(page).locator("[data-connection-address]").last(),
    "the card shows the whole address the key would go to",
  ).toHaveText(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/);

  await capture("chat-connect-card", async (each) => {
    await each.goto(`/bots/${fixtures.bora}`);
    await expect(keyField(each)).toBeVisible({ timeout: 60_000 });
  });

  // Keyboard only: the key, then Enter answers the connection's row. Hermes connects it and closes
  // the card itself once every row is answered; Done would end it before the connection connects.
  await keyField(page).focus();
  await page.keyboard.type(key);
  await page.keyboard.press("Enter");
  await expect(
    log(page).locator("p[role='status']").filter({ hasText: CONNECTED }).last(),
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(
    log(page).locator("article").filter({ hasText: "The connection says:" }).last(),
  ).toBeVisible({ timeout: 90_000 });

  await expect
    .poll(seenByConnection, {
      message: "the connection was called with the key typed",
      timeout: 60_000,
    })
    .toContain(sha256(key));
  expect(storedKeyHash(), "bora's credential store holds the key").toBe(sha256(key));

  const history = JSON.stringify(
    await rpc(stack, "bots/history", { botId: fixtures.bora }, cookies),
  );
  expect(history.includes(key), "the chat history holds the key").toBe(false);
  await page.reload();
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
  await expect(log(page)).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
  expect((await page.content()).includes(key), "the chat page shows the key").toBe(false);
  expect(filesHolding(key, since), "Hermes's files for bora, its credential store aside").toEqual(
    [],
  );

  // The Connections page lists the connection the chat added.
  await page.goto(`/bots/${fixtures.bora}/connections`);
  await expect(page.locator(`main a[href$="connection=${CONNECTION}"]`).first()).toBeVisible({
    timeout: 60_000,
  });

  // The Passwords page shows the key by the connection it opens, never its value.
  await openPasswords(page);
  await expect(keyRow(page)).toBeVisible();
  await expect(keyRow(page)).toContainText(CONNECTION);
  await expect(keyRow(page)).toContainText(KEY);
  expect((await page.content()).includes(key), "the Passwords page shows the key").toBe(false);
  await capture("passwords-keys", async (each) => {
    await openPasswords(each);
    await expect(keyRow(each)).toBeVisible();
  });

  // Replace: the new key reaches the store and the server once the Bot's connections reconnect.
  const replaced = newKey();
  await keyRow(page).locator('[data-action="replace"]').click();
  const field = keyRow(page).locator(`#key-${KEY}`);
  await expect(field).toBeFocused();
  await capture("passwords-keys-replace", async (each) => {
    await openPasswords(each);
    await keyRow(each).locator('[data-action="replace"]').click();
    await expect(keyRow(each).locator(`#key-${KEY}`)).toBeVisible();
  });
  await page.keyboard.type(replaced);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-sonner-toast]").last()).toBeVisible({ timeout: 30_000 });
  await expect(field).toHaveCount(0);
  expect(storedKeyHash(), "bora's credential store holds the new key").toBe(sha256(replaced));
  await expect
    .poll(seenByConnection, {
      message: "the connection was called with the new key",
      timeout: 60_000,
    })
    .toContain(sha256(replaced));
  expect(filesHolding(replaced, since), "Hermes's files after the replace").toEqual([]);

  // Remove asks once, because a removed key cannot come back.
  await keyRow(page).locator('[data-action="remove"]').click();
  await capture("passwords-keys-remove", async (each) => {
    await openPasswords(each);
    await keyRow(each).locator('[data-action="remove"]').click();
    await expect(keyRow(each).locator('[data-action="confirm-remove"]')).toBeVisible();
  });
  await keyRow(page).locator('[data-action="confirm-remove"]').click();
  await expect(keyRow(page)).toHaveCount(0, { timeout: 30_000 });
  expect(storedKeyHash(), "bora's credential store no longer holds the key").toBeNull();
  const keys = await rpc(stack, "passwords/keys", { botId: fixtures.bora }, cookies);
  if (Array.isArray(keys) && keys.length > 0)
    unreached(info, "passwords-keys-empty", "bora holds a key this run did not add");
  else {
    await expect(page.locator("#bot-keys-empty")).toBeVisible();
    await capture("passwords-keys-empty", async (each) => {
      await openPasswords(each);
      await expect(each.locator("#bot-keys-empty")).toBeVisible();
    });
  }

  await capture("passwords-keys-error", async (each) => {
    await each.route(/\/rpc\/passwords\/keys/, (route) => route.fulfill({ status: 500, body: "" }));
    await openPasswords(each);
    await expect(each.locator("#bot-keys-error")).toBeVisible();
  });

  // A name the Bot does not hold reaches no setting.
  await expect(
    rpc(
      stack,
      "passwords/replaceKey",
      { botId: fixtures.bora, name: "TERMINAL_ENV", value: "x" },
      cookies,
    ),
  ).rejects.toMatchObject({ status: 404 });

  // A key a person adds by name reaches the store and the list bora's commands read, and a name
  // that is a setting holds no key.
  const OWN = "SHOP_ADMIN_TOKEN";
  const own = newKey();
  const passesThrough = () => readFileSync(join(profile, "config.yaml"), "utf8").includes(OWN);
  await page.locator("#bot-key-add").click();
  await expect(page.locator("#bot-key-name")).toBeFocused();
  await page.keyboard.type("path");
  await page.locator("#bot-key-value").fill(own);
  await page.locator("#bot-key-value").press("Enter");
  await expect(page.locator("#bot-key-name-error")).toBeVisible({ timeout: 30_000 });
  await page.locator("#bot-key-name").fill(OWN.toLowerCase());
  await page.locator("#bot-key-value").press("Enter");
  const ownRow = page.locator(`#bot-keys-list li[data-key="${OWN}"]`);
  await expect(ownRow).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#bot-key-add")).toBeFocused();
  expect(storedHashOf("bora", OWN), "bora's credential store holds the added key").toBe(
    sha256(own),
  );
  expect(passesThrough(), "bora's commands may read the added key").toBe(true);
  expect((await page.content()).includes(own), "the Passwords page shows the added key").toBe(
    false,
  );
  await capture("passwords-keys-add", async (each) => {
    await openPasswords(each);
    await each.locator("#bot-key-add").click();
    await expect(each.locator("#bot-key-name")).toBeVisible();
  });
  await rpc(stack, "passwords/removeKey", { botId: fixtures.bora, name: OWN }, cookies);
  expect(storedHashOf("bora", OWN), "the removed key left the store").toBeNull();
  expect(passesThrough(), "the removed key left the commands' list").toBe(false);

  await rpc(stack, "connections/remove", { botId: fixtures.bora, connection: CONNECTION }, cookies);
  unreached(
    info,
    "chat-connect-card-sign-in",
    "a connection that signs in through its maker registers Novogent there, an outside effect; the fake model's notes server asks for a key",
  );
});

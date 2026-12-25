import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { newNotesKey } from "../../src/notes-connection.ts";
import { devHermesHome } from "../../src/paths.ts";
import { requireDevHermes } from "../../src/stack/stack.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

// An owner chooses which tools of a connection ada gets, on the connection's page; Hermes keeps the
// choice. The connection is the notes server the fake model serves on this machine.

const fixtures = useDevelopmentBots();
const connection = `smoke-${randomBytes(6).toString("hex")}`;

test.describe.configure({ timeout: 600_000 });

test("a tool turned off on a connection's page stays off, and all come back with one press", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const tools = (each: Page) =>
    each.locator("[data-connection-tools] [role=switch]:not(#connection-tools-later)");
  const open = async (each: Page) => {
    await each.goto(`/bots/${fixtures.ada}/connections?connection=${connection}`);
    await each.locator("#connection-tools").click({ timeout: 60_000 });
    await expect(tools(each).first()).toBeVisible({ timeout: 90_000 });
  };
  const excluded = () => {
    const config = readFileSync(join(devHermesHome, "profiles", "ada", "config.yaml"), "utf8");
    return config.slice(config.indexOf(connection)).includes("exclude:");
  };
  await rpc(
    stack,
    "connections/addByAddress",
    {
      botId: fixtures.ada,
      name: connection,
      url: `http://127.0.0.1:${requireDevHermes()}/mcp`,
      signIn: "key",
      key: newNotesKey(),
      returnOrigin: new URL(stack.web).origin,
    },
    cookies,
  );
  try {
    await open(page);
    await capture("connection-tools", open);
    await expect(tools(page).first()).toHaveAttribute("aria-checked", "true");
    await tools(page).first().press("Space");
    await expect.poll(excluded, { timeout: 30_000 }).toBe(true);
    await open(page);
    await expect(tools(page).first()).toHaveAttribute("aria-checked", "false");
    await page.locator("[data-action=all-tools-on]").click();
    await expect.poll(excluded, { timeout: 30_000 }).toBe(false);

    // What one use costs: a wrong price is refused, a right one is kept and shown.
    await page.locator("#connection-prices").click();
    const price = page.locator('[data-price-form] input[name^="price-"]').first();
    await expect(price).toBeVisible({ timeout: 90_000 });
    await price.fill("-1");
    await expect(price).toHaveAttribute("aria-invalid", "true");
    await price.fill("0.25");
    await page.locator('[data-price-form] button[type="submit"]').click();
    await expect(page.locator("[data-connection-prices]")).toContainText("25", { timeout: 30_000 });
    const kept = (await rpc(
      stack,
      "connections/prices",
      { botId: fixtures.ada, connection },
      cookies,
    )) as { values: { prices: Record<string, number> } | null };
    expect(Object.values(kept.values?.prices ?? {})).toEqual([0.25]);
  } finally {
    await rpc(stack, "connections/remove", { botId: fixtures.ada, connection }, cookies);
  }
});

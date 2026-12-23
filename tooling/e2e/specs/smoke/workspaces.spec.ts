import type { Page } from "@playwright/test";

import { expect, test } from "../../src/test.ts";

async function open(page: Page) {
  await page.goto("/settings/server");
  await page.locator("#create-workspace").click();
  await page.waitForURL("**/welcome/workspace");
  await expect(page.locator("#workspace-name")).toBeVisible({ timeout: 60_000 });
}

test("the installation owner can correct a workspace name and recover from a missing plugin", async ({
  page,
  capture,
}) => {
  await open(page);
  await capture("workspace-name", open);
  async function invalid(each: Page) {
    const field = each.locator("#workspace-name");
    await field.fill("   ");
    await field.press("Enter");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toBeFocused();
  }
  await invalid(page);
  await capture("workspace-invalid", async (each) => {
    await open(each);
    await invalid(each);
  });
  // The smoke installation has no packaged plugin. Never start a gateway outside the dev home.
  async function failed(each: Page) {
    await each.locator("#workspace-name").fill("Studio");
    const provision = each.waitForResponse(/\/rpc\/workspaces\/create$/);
    await each.locator("#create-workspace").click();
    // The failure ends the stream of steps, after its answer has begun.
    expect((await provision).status()).toBe(200);
    await expect(each.locator('main [role="alert"]')).toBeVisible();
    await expect(each.locator("#workspace-name")).toHaveValue("Studio");
    await each.locator('button[name="back"]').click();
    await expect(each.locator("#workspaces")).toBeVisible();
    await expect(each.locator("#workspaces li").filter({ hasText: "Studio" })).toHaveCount(0);
  }
  await failed(page);
  await capture("workspace-provision-failed", async (each) => {
    await open(each);
    await failed(each);
  });
});

// The server's own steps are checked in workspace-server.test.ts; here they are replayed, because
// this installation cannot finish a workspace.
test("a workspace that is ready opens by itself, and one that does not open can be opened again", async ({
  page,
  capture,
}) => {
  const id = "ws-" + "0".repeat(32);
  const events = [
    { type: "steps", steps: ["hermes", "plugin", "start"] },
    ...["hermes", "plugin", "start"].map((step) => ({ type: "step", step })),
    { type: "made", saved: { id, name: "Studio", available: true } },
  ];
  async function ready(each: Page) {
    await each.route("**/rpc/workspaces/create", (route) =>
      route.fulfill({
        contentType: "text/event-stream",
        body: events
          .map((json) => `event: message\ndata: ${JSON.stringify({ json })}\n\n`)
          .join(""),
      }),
    );
    await each.route("**/rpc/workspaces/open", (route) => route.fulfill({ status: 500 }));
    await open(each);
    await each.locator("#workspace-name").fill("Studio");
    await each.locator("#create-workspace").click();
    await expect(each.locator('[data-step][data-state="done"]')).toHaveCount(3);
    await expect(each.locator('main [role="alert"]')).toBeVisible();
  }
  await ready(page);
  await capture("workspace-ready", ready);
  const opened = new URL("/login?opened", page.url()).href;
  await page.unroute("**/rpc/workspaces/open");
  await page.route("**/rpc/workspaces/open", (route) =>
    route.fulfill({ json: { json: { url: opened } } }),
  );
  const asked = page.waitForRequest(opened);
  await page.locator('button[name="open"]').click();
  await asked;
});

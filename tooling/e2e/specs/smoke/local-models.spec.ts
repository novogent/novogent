import type { Page } from "@playwright/test";

import { expect, test, useDevelopmentBots } from "../../src/test.ts";

// A downloaded model is gigabytes large, so the overview is the real one with its first model
// marked as downloaded and in memory, under the name of the model ada really uses; the three changes
// are answered at the network level.

const fixtures = useDevelopmentBots();
const MODEL = "novogent-fake-1";

test.describe.configure({ timeout: 600_000 });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

test("a downloaded model is unloaded and deleted, naming the Bots that use it, and the engine turns off", async ({
  page,
  capture,
}) => {
  const asked: { path: string; input: unknown }[] = [];
  const open = async (each: Page) => {
    await each.route(/\/rpc\/localModels\/(remove|unload|setEngine)$/, async (route) => {
      const body: unknown = route.request().postDataJSON();
      asked.push({
        path: new URL(route.request().url()).pathname.split("/").at(-1) ?? "",
        input: isRecord(body) ? body.json : null,
      });
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ json: { ok: true } }),
      });
    });
    await each.route(/\/rpc\/localModels\/overview/, async (route) => {
      const response = await route.fetch().catch(() => null);
      const body: unknown = response ? await response.json().catch(() => null) : null;
      if (!response || !isRecord(body) || !isRecord(body.json)) return;
      const { json } = body;
      const first = Array.isArray(json.models) ? json.models.find(isRecord) : undefined;
      if (first) Object.assign(first, { variant: MODEL, downloaded: true, loaded: true });
      json.engine = { installed: true, updateAvailable: false, running: true, on: true };
      json.jobs = [];
      await route.fulfill({ response, body: JSON.stringify({ json }) }).catch(() => undefined);
    });
    await each.goto("/settings/local-models");
    await expect(each.locator("[data-action=model-options]")).toBeVisible({ timeout: 60_000 });
  };
  const ask = async (each: Page) => {
    await open(each);
    await each.locator("[data-action=model-options]").click();
    await each.locator("[data-action=remove-model]").click();
    await expect(each.locator("[data-action=confirm-remove-model]")).toBeVisible();
  };

  await open(page);
  await capture("local-models-downloaded", open);
  await page.locator("[data-action=model-options]").click();
  await page.locator("[data-action=unload-model]").click();
  await expect.poll(() => asked.at(-1)?.path).toBe("unload");
  await page.locator("#local-engine-on").press("Space");
  await expect.poll(() => asked.at(-1)?.path).toBe("setEngine");
  expect(asked.at(-1)?.input).toEqual({ home: "primary", on: false });

  await ask(page);
  await expect(page.locator("[data-model-users]")).toContainText(fixtures.nameOf(fixtures.ada));
  await capture("local-models-remove", ask);
  await page.locator("[data-action=confirm-remove-model]").click();
  await expect
    .poll(() => asked.at(-1))
    .toEqual({
      path: "remove",
      input: { home: "primary", variant: MODEL },
    });
});

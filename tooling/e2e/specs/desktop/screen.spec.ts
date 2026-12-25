import type { ElectronApplication, Page } from "@playwright/test";

import { expect } from "../../src/test.ts";
import { clickMenu, shoot, test } from "./window.ts";

// "Show the screen". The run has no consent to see this computer's screen, and must not see it: the
// system's answer is a picture drawn here, and everything after it is the app's own.

const standIn = (app: ElectronApplication) =>
  app.evaluate(({ desktopCapturer, nativeImage, screen, systemPreferences }) => {
    systemPreferences.getMediaAccessStatus = () => "granted";
    desktopCapturer.getSources = async ({ types, thumbnailSize }) => {
      const { width = 320, height = 200 } = thumbnailSize ?? {};
      const thumbnail = nativeImage.createFromBitmap(Buffer.alloc(width * height * 4, 0x99), {
        width,
        height,
      });
      const source = (id: string, name: string, display_id: string) => ({
        id,
        name,
        display_id,
        thumbnail,
        appIcon: nativeImage.createEmpty(),
      });
      return types.includes("screen")
        ? screen
            .getAllDisplays()
            .map(({ id }, at) => source(`screen:${at}:0`, `Screen ${at}`, String(id)))
        : [source("window:999999:0", "A report", "")];
    };
  });

/** The app's page over a screen; with several screens, any of them. */
async function sheet(app: ElectronApplication): Promise<Page> {
  const find = () =>
    app.windows().find((page) => page.url().startsWith("novogent-shell://screen/"));
  await expect.poll(() => find() !== undefined, { timeout: 30_000 }).toBe(true);
  const page = find();
  if (!page) throw new Error("No page over the screen");
  await expect(page.locator("#page")).toBeVisible();
  return page;
}

/** Drags across the middle of what `selector` shows. */
async function drag(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} is not drawn`);
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 4 });
  await page.mouse.up();
}

test("a part of the screen goes into the message box, marked, and Escape brings all windows back", async ({
  launch,
  shellData,
}, info) => {
  const app = await launch(shellData, "en");
  await standIn(app);
  const page = await app.firstWindow();
  const company = await app.browserWindow(page);
  const visible = () => company.evaluate((window) => window.isVisible());
  await page.locator("a[data-roster-link]").first().click();
  await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });

  await page.locator('button[data-composer="screen"]').click();
  const first = await sheet(app);
  expect(await visible(), "the app's window steps aside").toBe(false);
  await shoot(app, first, info, "screen-pick", "en");
  await drag(first, "#surface");
  await expect(first.locator("#edit")).toBeVisible();
  await first.locator("label").filter({ hasText: "Blur" }).click();
  await drag(first, "#drawing");
  await expect(first.locator("#undo")).toBeEnabled();
  await shoot(app, first, info, "screen-edit", "en");
  await first.locator("#undo").click();
  await expect(first.locator("#undo")).toBeDisabled();
  await first.locator("#use").click();
  await expect.poll(visible, "the window comes back").toBe(true);
  await expect(page.locator('form img[alt^="screen-"]')).toBeVisible();
  await page.getByRole("button", { name: /^Remove screen-/ }).click();
  await expect(page.locator('form img[alt^="screen-"]')).toHaveCount(0);

  // The same step by the shortcut's menu item. Escape leaves everything as it was.
  await clickMenu(app, { id: "show-screen" });
  await (await sheet(app)).keyboard.press("Escape");
  await expect.poll(visible).toBe(true);
  expect(app.windows().some((each) => each.url().includes("/bots/") && each !== page)).toBe(false);

  // A window from the list, into the quick chat.
  await clickMenu(app, { id: "show-screen" });
  const second = await sheet(app);
  await second.locator("#choose").click();
  await second.getByRole("button", { name: "A report" }).click();
  await expect(second.locator("#edit")).toBeVisible();
  const quickOpens = app.waitForEvent("window");
  await second.locator("#use").click();
  const quick = await quickOpens;
  await expect(quick.locator('form img[alt^="screen-"]')).toBeVisible({ timeout: 30_000 });
});

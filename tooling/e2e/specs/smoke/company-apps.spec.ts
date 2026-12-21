import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { rpc } from "../../src/account.ts";
import { workingFolder } from "../../src/files.ts";
import { expect, test } from "../../src/test.ts";

// Company apps (ADR-028) on the development Hermes: an app built in the working folder is published
// through the API, opens at its own page in a frame with an opaque origin, moves between its pages
// from the rail and from inside without a reload, writes a record through the bridge as the person
// using it, and is listed and removed on the Company apps page. Elements are found by id and data
// attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const NAME = `smoke-notes-${randomBytes(3).toString("hex")}`;
const FOLDER = `apps/${NAME}`;

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><script src="./app.js" defer></script></head>
<body><main><p id="page"></p><button id="deeper" type="button">Deeper</button>
<button id="add" type="button">Add</button><ul id="notes"></ul><p id="cookie"></p></main></body></html>`;

const SCRIPT = `const notes = novogent.records("notes");
const list = document.getElementById("notes");
async function draw() {
  const page = await notes.list({ limit: 50 });
  list.replaceChildren(...page.records.map((record) => {
    const item = document.createElement("li");
    item.textContent = record.data.text;
    return item;
  }));
  list.dataset.count = String(page.records.length);
}
let cookie;
try { cookie = "read:" + document.cookie; } catch (error) { cookie = "refused"; }
document.getElementById("cookie").textContent = cookie;
document.getElementById("add").addEventListener("click", async () => {
  await notes.put({ text: "from the app" });
  await draw();
});
const shown = document.getElementById("page");
const show = (page) => { shown.textContent = page || "home"; };
show(novogent.page);
novogent.onPage(show);
document.body.dataset.load = String(Math.random());
document.getElementById("deeper").addEventListener("click", () => novogent.openPage("archive/7"));
novogent.ready.then(draw);`;

test.afterAll(() => rmSync(join(workingFolder(), FOLDER), { recursive: true, force: true }));

test("an app published from the working folder opens in its frame, keeps records and is removed on its page", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const root = join(workingFolder(), FOLDER);
  mkdirSync(join(root, "dist"), { recursive: true });
  writeFileSync(
    join(root, "novogent-app.json"),
    JSON.stringify({
      name: NAME,
      title: "Smoke notes",
      icon: "notebook",
      pages: [{ path: "archive", title: "Archive" }],
      collections: {
        notes: {
          schema: { type: "object", required: ["text"], properties: { text: { type: "string" } } },
        },
      },
    }),
  );
  writeFileSync(join(root, "dist", "index.html"), PAGE);
  writeFileSync(join(root, "dist", "app.js"), SCRIPT);

  const { cookies } = await owner.session();
  const published = (await rpc(stack, "apps/publish", { folder: FOLDER }, cookies)) as {
    changed: boolean;
    app: { problems: unknown[] };
  };
  expect(published.changed).toBe(true);
  expect(published.app.problems).toEqual([]);

  // Pin the app to the rail, lit while it is open, with its pages
  // under it; a page opened from the rail or from inside reaches the other side without a reload.
  const start = page.viewportSize();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/settings/profile");
  const appRow = page.locator(`nav[data-rail] a[data-rail-link="/apps/${NAME}"]`);
  await page.locator("#edit-menu").click();
  await page.locator(`[data-menu-item="app:${NAME}"] [data-action="menu-show"]`).click();
  await page.locator('[data-action="menu-save"]').click();
  await appRow.click();
  await expect(appRow).toHaveAttribute("aria-current", "page", { timeout: 60_000 });
  const frame = page.locator(`[data-app-frame="${NAME}"] iframe`).contentFrame();
  await expect(frame.locator("#page")).toHaveText("home", { timeout: 60_000 });
  const load = await frame.locator("body").getAttribute("data-load");
  const archive = page.locator(
    `nav[data-rail] [data-rail-app-pages="${NAME}"] a[data-rail-link="/apps/${NAME}/archive"]`,
  );
  await archive.click();
  await expect(page).toHaveURL(new RegExp(`/apps/${NAME}/archive$`));
  await expect(archive).toHaveAttribute("aria-current", "page");
  await expect(appRow).toHaveAttribute("aria-current", "true");
  await expect(frame.locator("#page")).toHaveText("archive");
  await frame.locator("#deeper").click();
  await expect(page).toHaveURL(new RegExp(`/apps/${NAME}/archive/7$`));
  await expect(archive, "a deeper page lights the page it is under").toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.goBack();
  await expect(frame.locator("#page")).toHaveText("archive");
  await expect(frame.locator("body"), "the frame was never reloaded").toHaveAttribute(
    "data-load",
    load ?? "",
  );
  await page.goto(`/apps/${NAME}/archive/7`);
  await expect(frame.locator("#page"), "an address opens its page").toHaveText("archive/7", {
    timeout: 60_000,
  });
  // A phone has no rail beside the app, so its pages are pills over the frame.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('button[data-filter="archive"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator('button[data-filter=""]').click();
  await expect(page).toHaveURL(new RegExp(`/apps/${NAME}$`));
  await expect(frame.locator("#page")).toHaveText("home");
  if (start) await page.setViewportSize(start);
  await expect(frame.locator("#notes")).toHaveAttribute("data-count", "0", { timeout: 60_000 });
  await expect(frame.locator("#cookie"), "the page never reads the session").toHaveText("refused");
  await frame.locator("#add").click();
  await expect(frame.locator("#notes")).toHaveAttribute("data-count", "1", { timeout: 30_000 });
  const kept = (await rpc(
    stack,
    "apps/records/list",
    { app: NAME, collection: "notes" },
    cookies,
  )) as { records: { data: { text: string } }[] };
  expect(kept.records.map((record) => record.data.text)).toEqual(["from the app"]);
  await capture("apps-open", async (each) => {
    await each.goto(`/apps/${NAME}`);
    await expect(
      each.locator(`[data-app-frame="${NAME}"] iframe`).contentFrame().locator("#notes"),
    ).toHaveAttribute("data-count", "1", { timeout: 60_000 });
  });

  await page.goto("/company");
  await page.locator("a#company-apps").click();
  await expect(page).toHaveURL(/\/company\/apps$/);
  const row = page.locator(`[data-app-row="${NAME}"]`);
  await expect(row).toBeVisible({ timeout: 60_000 });
  await row.click();
  await expect(page).toHaveURL(new RegExp(`app=${NAME}`));
  await expect(page.locator("[data-app-problems]")).toBeVisible();
  await capture("apps-list", async (each) => {
    await each.goto("/company/apps");
    await expect(each.locator(`[data-app-row="${NAME}"]`)).toBeVisible({ timeout: 60_000 });
  });

  await page.locator('[data-action="remove-app"]').first().click();
  await expect(row).toHaveCount(0, { timeout: 30_000 });
  const listed = (await rpc(stack, "apps/list", undefined, cookies)) as { name: string }[];
  expect(listed.map((each) => each.name)).not.toContain(NAME);
});

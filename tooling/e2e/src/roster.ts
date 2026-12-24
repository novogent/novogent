import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";

import { rpc, type Owner } from "./account.ts";
import { scriptLiveStream } from "./live-socket.ts";
import type { StackUrls } from "./stack/stack.ts";

/** Keep the real Bot IDs and chat routes. Only the live roster and the picture bytes are fixtures. */
export async function openNamesakes(
  page: Page,
  stack: StackUrls,
  owner: Owner,
  ids: { ada: string; bora: string },
) {
  const members = await rpc(stack, "bots/list", undefined, (await owner.session()).cookies);
  if (!Array.isArray(members)) throw new Error("Missing development Bots");
  const pictures = [
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  ];
  const companyId = randomUUID();
  const other = randomUUID();
  let disconnected = false;
  const bots = [ids.ada, ids.bora].map((id, index) => {
    const member: unknown = members.find(
      (item: unknown) =>
        item !== null && typeof item === "object" && "id" in item && item.id === id,
    );
    if (!member || typeof member !== "object") throw new Error("Missing Bot");
    const primary = index === 0;
    const label = primary ? "Main server" : "Studio";
    const image = `/bot-images/${id}?v=1`;
    const machine = {
      id: primary ? companyId : other,
      primary,
      label: primary ? null : label,
      lastSeenAt: Date.now(),
    };
    const bot = { ...member, id, name: "Ada", profileName: "ada", image, section: null };
    return { bot, label, machine };
  });
  for (const [index, { bot }] of bots.entries()) {
    const png = pictures[index];
    if (!png) throw new Error("Missing portrait");
    await page.route(`**${bot.image}`, (route) =>
      route.fulfill({ contentType: "image/png", body: Buffer.from(png, "base64") }),
    );
  }
  await scriptLiveStream(page, "live.watch", () => [
    {
      type: "roster",
      roster: {
        companyId,
        status: "ready",
        sections: [],
        canSort: true,
        canMake: true,
        owner: true,
        primaryId: null,
        bots: bots.map(({ bot, machine }) => {
          const reachable = machine.primary || !disconnected;
          const running = reachable && !machine.primary;
          return {
            bot: { ...bot, machine: { ...machine, state: reachable ? "online" : "offline" } },
            reachable,
            can: { message: true, share: true, assign: true, manage: true },
            sectionId: null,
            last: null,
            elsewhere: [],
            live: {
              running,
              asks: [],
              activity: running ? { kind: "thinking" } : null,
              ended: null,
            },
          };
        }),
      },
    },
  ]);
  for (const { bot, label, machine } of bots) {
    await page.goto(stack.web);
    const link = page.locator(`a[data-roster-link="${bot.id}"]`).filter({ visible: true });
    await expect(link).toContainText("Ada", { timeout: 60_000 });
    await expect(link).toContainText(label);
    const face = page.locator(`[data-face-peek="${bot.id}"] .ng-face`).filter({ visible: true });
    await expect(face).toHaveAttribute("data-state", machine.primary ? "idle" : "thinking");
    const portrait = face.locator("img");
    await expect(portrait).toHaveAttribute("src", new RegExp(`/bot-images/${bot.id}[?]v=1$`));
    await expect
      .poll(() => portrait.evaluate((el) => el instanceof HTMLImageElement && el.naturalWidth))
      .toBe(1);
    await link.click();
    const chat = `${stack.web}/bots/${bot.id}`;
    await expect(page).toHaveURL(chat);
    await page.goto(chat);
    await expect(page.locator("header").getByText(`Ada · ${label}`, { exact: true })).toBeVisible({
      timeout: 30_000,
    });
  }
  disconnected = true;
  await page.reload();
  await expect(page.locator("header").getByText(/Computer offline/)).toBeVisible({
    timeout: 30_000,
  });
  await page.goto(stack.web);
  const offline = page.locator(`a[data-roster-link="${ids.bora}"]`).filter({ visible: true });
  await expect(offline).toContainText("Computer offline", { timeout: 30_000 });
  await expect(
    page.locator(`a[data-roster-link="${ids.ada}"]`).filter({ visible: true }),
  ).not.toContainText("Computer offline");
}

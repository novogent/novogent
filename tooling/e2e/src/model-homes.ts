import { randomUUID } from "node:crypto";
import { plainLook } from "@novogent/avatar";
import { expect, type Page } from "@playwright/test";

import { choose, selectNamed } from "./controls.ts";
import { scriptLiveStream } from "./live-socket.ts";
import type { StackUrls } from "./stack/stack.ts";

function accounts(id: string, name: string) {
  const model = `${id}-model`;
  return {
    defaultModel: { service: id, model },
    services: [
      {
        id,
        name,
        kind: "account",
        current: true,
        models: [model],
        plan: [],
        planAccounts: [],
        planLast: null,
        restingUntil: null,
        restingModels: [],
        keyEnding: null,
        host: null,
        private: false,
        removable: true,
        expiredSignIn: null,
      },
    ],
    backups: { models: [], waitOutShortLimits: false },
    pictures: { available: false, on: false, via: null },
    canChange: true,
  };
}

async function twoComputers(page: Page, ids: { main: string; bora: string }) {
  const companyId = randomUUID();
  const studio = randomUUID();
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
        primaryId: ids.main,
        bots: [ids.main, ids.bora].map((id, index) => {
          const primary = index === 0;
          return {
            bot: {
              id,
              name: primary ? "Morgan" : "Quinn",
              profileName: "default",
              isDefault: primary,
              description: "",
              hue: null,
              template: null,
              section: null,
              model: null,
              avatar: plainLook(),
              image: null,
              machine: {
                id: primary ? companyId : studio,
                primary,
                label: primary ? null : "Studio",
                state: "online",
                lastSeenAt: Date.now(),
              },
            },
            reachable: true,
            can: { message: true, share: true, assign: true, manage: true },
            sectionId: null,
            last: null,
            elsewhere: [],
            live: { running: false, asks: [], activity: null, ended: null },
          };
        }),
      },
    },
  ]);

  return studio;
}

/** A failed request and a retry must stay on the selected computer. Neither reaches Hermes. */
export async function checkBotPlacement(
  page: Page,
  stack: StackUrls,
  ids: { main: string; bora: string },
) {
  const studio = await twoComputers(page, ids);
  const submissions: unknown[] = [];
  await page.route(/\/rpc\/botAdmin\/create$/, async (route) => {
    const body: unknown = route.request().postDataJSON();
    submissions.push(body && typeof body === "object" && "json" in body ? body.json : null);
    await route.abort("connectionrefused");
  });
  await page.goto(`${stack.web}/bots/new?start=scratch`);
  const computer = selectNamed(page, "bot-home");
  await expect(computer).toHaveAttribute("data-value", "primary", { timeout: 60_000 });
  await choose(page, computer, studio);
  await expect(computer).toHaveAttribute("data-value", studio);
  const field = page.locator("main form input").first();
  await field.fill("Curator");
  for (let i = 1; i <= 2; i++) {
    await page.locator('main button[type="submit"]').click();
    await expect.poll(() => submissions.length).toBe(i);
    await expect(page.locator("main").getByRole("alert")).toBeVisible({ timeout: 30_000 });
    await expect(field).toHaveValue("Curator");
    await expect(computer).toHaveAttribute("data-value", studio);
    expect(submissions[i - 1]).toMatchObject({ home: studio, profileName: "curator" });
  }
  expect(submissions[1]).toEqual(submissions[0]);
}

/** Both computers have a default profile. Only the studio's local engine is unavailable. */
export async function checkModelHomes(
  page: Page,
  stack: StackUrls,
  ids: { main: string; bora: string },
) {
  const studio = await twoComputers(page, ids);
  const requests: { path: string; home: string }[] = [];
  await page.route(/\/rpc\/(accounts\/(overview|helpers)|localModels\/overview)$/, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split("/rpc/")[1] ?? "";
    const body: unknown = request.postDataJSON();
    const input = body && typeof body === "object" && "json" in body ? body.json : null;
    const home = input && typeof input === "object" && "home" in input ? input.home : null;
    if (typeof home !== "string" || (home !== "primary" && home !== studio))
      throw new Error(`Missing or unknown home on ${path}`);
    requests.push({ path, home });
    if (path === "accounts/helpers") return route.fulfill({ json: { json: [] } });
    if (path === "accounts/overview") {
      const json =
        home === studio ? accounts("studio", "Studio service") : accounts("main", "Main service");
      return route.fulfill({ json: { json } });
    }
    if (home === studio) {
      const json = {
        defined: false,
        code: "SERVICE_UNAVAILABLE",
        status: 503,
        message: "Engine unavailable",
      };
      return route.fulfill({ status: 503, json: { json } });
    }
    return route.fulfill({
      json: {
        json: {
          supported: true,
          hardware: {
            gpu: "Main GPU",
            graphicsMemory: 8e9,
            memoryTotal: 16e9,
            memoryFree: 10e9,
            unified: true,
          },
          engine: { installed: true, updateAvailable: false, running: true },
          active: null,
          models: [],
          jobs: [],
          canChange: true,
        },
      },
    });
  });

  await page.goto(`${stack.web}/settings/models`);
  const computer = selectNamed(page, "model-home");
  const mainService = page.locator("#service-main");
  await expect(computer).toHaveAttribute("data-value", "primary", { timeout: 60_000 });
  await expect(mainService).toBeVisible();
  await expect(mainService).toContainText("Main service");
  expect(requests).toContainEqual({ path: "accounts/overview", home: "primary" });
  await expect.poll(() => requests).toContainEqual({ path: "accounts/helpers", home: "primary" });
  requests.length = 0;

  await choose(page, computer, studio);
  await expect(page).toHaveURL(`${stack.web}/settings/models?home=${studio}`);
  await expect(computer).toContainText("Studio");
  await expect(page.locator("#service-studio")).toBeVisible();
  await expect(page.locator("#service-studio")).toContainText("Studio service");
  await expect(mainService).toHaveCount(0);
  expect(requests).toContainEqual({ path: "accounts/overview", home: studio });
  await expect.poll(() => requests).toContainEqual({ path: "accounts/helpers", home: studio });
  const local = page.locator('main a[href^="/settings/local-models"]');
  await expect(local).toHaveAttribute("href", `/settings/local-models?home=${studio}`);
  await local.click();
  await expect(page).toHaveURL(`${stack.web}/settings/local-models?home=${studio}`);
  const retry = page.locator('main [role="alert"] button');
  await expect(retry).toBeVisible({ timeout: 30_000 });
  await expect(computer).toHaveAttribute("data-value", studio);
  expect(requests).toContainEqual({ path: "localModels/overview", home: studio });
  expect(
    requests.every(({ home }) => home === studio),
    "no fallback to the primary",
  ).toBe(true);

  await choose(page, computer, "primary");
  await expect(page).toHaveURL(`${stack.web}/settings/local-models`);
  await expect(computer).toHaveAttribute("data-value", "primary");
  await expect(page.getByText("Main GPU", { exact: true })).toBeVisible();
  await expect(retry).toHaveCount(0);
  expect(requests).toContainEqual({ path: "localModels/overview", home: "primary" });
}

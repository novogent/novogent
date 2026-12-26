import type { Page, Route } from "@playwright/test";

import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Notes of a Google Meet call (/bots/$botId/meetings), with ada of the development Hermes. No test
// joins a real call, so the answers are given at the network level; the hold on the notice is tested
// in hermes-plugin and who reads what in packages/api.

const answer = (route: Route, json: unknown) =>
  route.fulfill({ contentType: "application/json", body: JSON.stringify({ json }) });

const ID = "meeting-0001";
const startedAt = Date.now() - 20 * 60_000;
interface Call {
  id: string;
  botId: string;
  title: string;
  state: "starting" | "waiting" | "noting" | "ended";
  reason: "over" | "left" | null;
  startedAt: number;
  noticeAt: number | null;
  endedAt: number | null;
  captions: null;
  notes: "none" | "done";
  trouble: null;
}
const call: Call = {
  id: ID,
  get botId() {
    return fixtures.ada;
  },
  title: "",
  state: "starting",
  reason: null,
  startedAt,
  noticeAt: null,
  endedAt: null,
  captions: null,
  notes: "none",
  trouble: null,
};
const task = (text: string, who: string, here: boolean) => ({
  text,
  who,
  when: "",
  here,
  cardId: null as string | null,
});

/** The server's side of one call, from nobody in it to written notes. */
async function mock(page: Page, begun: Partial<Call> | null = null) {
  let meeting: Call | null = begun ? { ...call, ...begun } : null;
  const tasks = [task("Send the price list", "Mert", true), task("Book the room", "Olga", false)];
  const on = (name: string, reply: (route: Route) => unknown) =>
    page.route(new RegExp(`/rpc/meetings/${name}(\\?|$)`), (route) => answer(route, reply(route)));
  const ok = { ok: true };
  await on("page", () => ({
    ready: "ready",
    setsUp: true,
    starts: true,
    meetings: meeting ? [meeting] : [],
  }));
  await on("card", () => meeting);
  await on("upcoming", () => ({
    connected: true,
    meetings: [
      {
        title: "Launch plan",
        link: "https://meet.google.com/abc-defg-hij",
        startsAt: Date.now() + 30 * 60_000,
      },
    ],
  }));
  await on("start", () => {
    meeting = { ...call, title: "Launch plan", state: "waiting" };
    return { id: ID, refused: null };
  });
  await on("leave", () => {
    meeting = { ...call, state: "ended", reason: "left", endedAt: Date.now() };
    return ok;
  });
  await on("seen", () => ok);
  await on("addTasks", (route) => {
    const { json } = route.request().postDataJSON() as { json: { tasks: number[] } };
    for (const place of json.tasks) {
      const chosen = tasks[place];
      if (chosen) chosen.cardId = `card-${place}`;
    }
    return ok;
  });
  await on("get", () => ({
    ...meeting,
    summary: "The launch moves to Monday.",
    decisions: ["Launch on Monday"],
    tasks,
    words: {
      lines: [{ who: "Mert", said: "I send the price list.", at: 12_000 }],
      forgetAt: Date.now() + 29 * 86_400_000,
    },
  }));
  return { becomes: (next: Partial<Call>) => (meeting = { ...call, ...meeting, ...next }) };
}

const list = () => `/bots/${fixtures.ada}/meetings`;

test("a person sends a Bot to one call and takes it out again", async ({ page, capture }) => {
  const server = await mock(page);
  await page.goto(`/bots/${fixtures.ada}/about`);
  await page.locator("#bot-meetings").click({ timeout: 60_000 });
  await expect(page).toHaveURL(new RegExp(`${list()}$`));
  await expect(page.locator("#meeting-facts li")).toHaveCount(5);
  await capture("start", async (each) => {
    await mock(each);
    await each.goto(list());
    await expect(each.locator("#meeting-facts")).toBeVisible({ timeout: 60_000 });
  });

  const link = page.locator("#meeting-link");
  await link.fill("https://example.test/call");
  await page.keyboard.press("Enter");
  await expect(link, "only the link of a Google Meet call is taken").toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await page.locator("#meetings-upcoming button").click();
  await page.locator('[data-action="take-notes"]').click();
  await expect(page.locator('[data-meeting="waiting"]')).toBeVisible();

  server.becomes({ state: "noting", noticeAt: Date.now() - 3 * 60_000 });
  await expect(page.locator('[data-meeting="noting"]')).toBeVisible({ timeout: 20_000 });
  await page.goto(`/bots/${fixtures.ada}`);
  const card = page.locator('[data-meeting="noting"]');
  await expect(card, "the call stands over the message box").toBeVisible({ timeout: 60_000 });
  await card.locator('[data-action="leave-call"]').click();
  await expect(page.locator('[data-meeting="ended"]')).toBeVisible();
});

test("an ended call has its notes, and a press puts a task on the board", async ({
  page,
  capture,
}) => {
  const ended: Partial<Call> = {
    title: "Launch plan",
    state: "ended",
    reason: "over",
    notes: "done",
    noticeAt: startedAt,
    endedAt: startedAt + 10 * 60_000,
  };
  await mock(page, ended);
  await page.goto(list());
  await page.locator("#meetings-list a").click({ timeout: 60_000 });
  await expect(page).toHaveURL(new RegExp(`${list()}/${ID}$`));
  await expect(page.locator("#meeting-notes")).toBeVisible();
  await expect(page.locator("#meeting-words details li")).toBeHidden();
  await capture("notes", async (each) => {
    await mock(each, ended);
    await each.goto(`${list()}/${ID}`);
    await expect(each.locator("#meeting-notes")).toBeVisible({ timeout: 60_000 });
  });

  const add = page.locator('#meeting-tasks [data-action="add-task"]');
  await expect(add).toHaveCount(2);
  await expect(
    page.locator('[data-action="add-all-tasks"]'),
    "a task somebody outside took on is added by itself",
  ).toHaveCount(0);
  await add.first().focus();
  await page.keyboard.press("Enter");
  await expect(add).toHaveCount(1);
});

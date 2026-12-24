import { randomBytes } from "node:crypto";

import type { Page, Route } from "@playwright/test";

import { unreached } from "../../src/capture.ts";
import { testComputer } from "../../src/computer.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A temporary Bot's computer is turned on, watched live through the server's relay, taken
// over, given back and turned off. Setting computers up installs programs for the whole machine,
// so every setup state is answered here by a mocked API and a real setup is never started: each
// page that can show the setup button has `setUp` and `answerSetup` answered before it loads.

test.describe.configure({ timeout: 900_000 });

const STATUS = /\/rpc\/computer\/status/;
const STILL = /\/rpc\/computer\/still/;
const SETTINGS = /\/rpc\/computer\/settings/;
const SET_UP = /\/rpc\/computer\/setUp/;
const ANSWER = /\/rpc\/computer\/answerSetup/;
const action = (page: Page, name: string) => page.locator(`main [data-computer-action="${name}"]`);
const viewer = (page: Page) => page.locator("dialog[data-live-viewer]");
const inViewer = (page: Page, name: string) =>
  viewer(page).locator(`[data-computer-action="${name}"]`);

const answer = (json: unknown) => (route: Route) =>
  route.fulfill({ contentType: "application/json", body: JSON.stringify({ json }) });

const available = (extra: Record<string, unknown> = {}) => ({
  availability: "available",
  supported: true,
  installed: true,
  running: false,
  control: "bot",
  since: null,
  reason: "",
  blocker: null,
  size: { width: 1440, height: 900 },
  missing: [],
  placement: "gateway",
  memoryAvailableMb: 6144,
  canSetUp: true,
  setup: null,
  ...extra,
});
const notSetUp = (extra: Record<string, unknown> = {}) =>
  available({
    installed: false,
    missing: ["Xvnc", "xfwm4", "xfce4-panel"],
    ...extra,
  });
const setupOf = (phase: string, extra: Record<string, unknown> = {}) => ({
  phase,
  line: null,
  command: null,
  needsRoot: false,
  ...extra,
});

/** Answers setUp and answerSetup on this page, so nothing here can start a real install. */
async function guardSetup(page: Page, onAnswer?: (body: string) => void): Promise<void> {
  await page.route(SET_UP, answer(notSetUp({ setup: setupOf("running") })));
  await page.route(ANSWER, async (route) => {
    onAnswer?.(route.request().postData() ?? "");
    await answer({ answered: true })(route);
  });
}

/** The computer page with a mocked status (and the setup guarded). */
async function openWith(page: Page, status: unknown, bot = fixtures.ada): Promise<void> {
  await guardSetup(page);
  await page.route(STATUS, answer(status));
  await page.route(SETTINGS, answer({ browserOnScreen: false }));
  await page.goto(`/bots/${bot}/computer`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
}

async function openReal(page: Page, query = "", botId = fixtures.ada): Promise<void> {
  await guardSetup(page);
  await page.goto(`/bots/${botId}/computer${query}`);
  // `?watch=true` opens the live view over the page, which hides the page's own heading from roles.
  await expect(page.locator("h1").first()).toBeAttached();
}

let screen: Awaited<ReturnType<typeof testComputer>> | undefined;
test.afterEach(async () => {
  const completed = screen;
  screen = undefined;
  await completed?.remove();
});

test("a Bot's computer turns on, is watched live, taken over, given back and turned off", async ({
  page,
  capture,
  stack,
  owner,
}, info) => {
  const profileName = `screen-${randomBytes(5).toString("hex")}`;
  screen = await testComputer(stack, (await owner.session()).cookies, profileName, "Screen");
  const { botId } = screen;
  const show = (each: Page, query = "") => openReal(each, query, botId);
  await show(page);
  await expect(action(page, "start")).toBeVisible({ timeout: 60_000 });
  await capture("computer-off", async (each) => {
    await show(each);
    await expect(action(each, "start")).toBeVisible({ timeout: 60_000 });
  });

  // Turning it on from the keyboard.
  await action(page, "start").focus();
  await page.keyboard.press("Enter");
  await expect(action(page, "take-over")).toBeVisible({ timeout: 120_000 });
  await expect(page.locator("main img[src^='data:image/jpeg']").first()).toBeVisible({
    timeout: 30_000,
  });
  await capture("computer-on", async (each) => {
    await show(each);
    await expect(action(each, "take-over")).toBeVisible({ timeout: 60_000 });
    await expect(each.locator("main img[src^='data:image/jpeg']").first()).toBeVisible({
      timeout: 30_000,
    });
  });

  // Watching: the relay carries the screen; the canvas draws it.
  await action(page, "watch").click();
  await expect(viewer(page)).toHaveAttribute("data-live-state", "live", { timeout: 60_000 });
  await expect(viewer(page)).toHaveAttribute("data-control", "bot");
  await capture("computer-live", async (each) => {
    await show(each, "?watch=true");
    await expect(viewer(each)).toHaveAttribute("data-live-state", "live", { timeout: 60_000 });
  });

  // Taking over: the frame is this page's; Shift+Escape leaves the screen for the action button.
  await show(page, "?watch=true");
  await expect(viewer(page)).toHaveAttribute("data-live-state", "live", { timeout: 60_000 });
  await inViewer(page, "take-over").click({ timeout: 30_000 });
  await expect(viewer(page)).toHaveAttribute("data-control", "you", { timeout: 30_000 });
  await expect(viewer(page).locator("canvas")).toBeFocused();
  await page.keyboard.type("a");
  await page.keyboard.press("Shift+Escape");
  await expect(inViewer(page, "give-back")).toBeFocused();
  await capture("computer-yours", async (each) => {
    await show(each, "?watch=true");
    await expect(viewer(each)).toHaveAttribute("data-live-state", "live", { timeout: 60_000 });
    await inViewer(each, "take-over").click();
    await expect(viewer(each)).toHaveAttribute("data-control", "you", { timeout: 30_000 });
  });

  // Each capture took it over in its own page and handed it back on closing; take it again here.
  await show(page, "?watch=true");
  await expect(viewer(page)).toHaveAttribute("data-live-state", "live", { timeout: 60_000 });
  if ((await viewer(page).getAttribute("data-control")) !== "you") {
    await inViewer(page, "take-over").click();
    await expect(viewer(page)).toHaveAttribute("data-control", "you", { timeout: 30_000 });
  }

  // Giving it back: the toast offers to tell the Bot to carry on in its chat.
  await page.route(/\/rpc\/bots\/send/, answer({ mode: "sent" }));
  const told = page.waitForRequest(/\/rpc\/bots\/send/);
  await inViewer(page, "give-back").click();
  await expect(viewer(page)).toHaveCount(0, { timeout: 30_000 });
  await expect(action(page, "take-over")).toBeVisible();
  await page.locator("[data-sonner-toast] button[data-action]").click();
  expect((await told).postData()).toContain("Carry on");

  await action(page, "stop").click();
  await expect(action(page, "start")).toBeVisible({ timeout: 60_000 });

  unreached(
    info,
    "computer-yours-elsewhere",
    "the captures take the computer over from their own pages; this page shows it only between polls",
  );
});

test("a dropped live view says it is reconnecting", async ({ page, capture }) => {
  const dropped = async (each: Page) => {
    await each.routeWebSocket(/\/screen\//, (socket) => socket.close({ code: 4002 }));
    await openWith(each, available({ running: true }));
    await each.route(STILL, answer({ picture: null, hidden: false }));
    await action(each, "watch").click();
    await expect(viewer(each)).toHaveAttribute("data-live-state", "reconnecting", {
      timeout: 30_000,
    });
  };
  await dropped(page);
  await capture("computer-reconnecting", dropped);
});

test("setting computers up: the offer, the run, the password, a failure, a member", async ({
  page,
  capture,
}) => {
  // The offer, reached and pressed from the keyboard; the mocked setUp answers a running setup.
  let current: unknown = notSetUp();
  await guardSetup(page);
  await page.route(STATUS, (route) => answer(current)(route));
  await page.goto(`/bots/${fixtures.ada}/computer`);
  await expect(action(page, "set-up")).toBeVisible({ timeout: 60_000 });
  const started = page.waitForRequest(SET_UP);
  current = notSetUp({
    setup: setupOf("running", { line: "Get:1 http://deb.debian.org tigervnc" }),
  });
  await action(page, "set-up").focus();
  await page.keyboard.press("Enter");
  await started;
  await expect(page.locator("#computer-setup")).toBeVisible();
  await expect(page.locator("main [aria-live='polite']")).toContainText("tigervnc");

  await capture("computer-setup-offer", (each) => openWith(each, notSetUp()));
  await capture("computer-setting-up", async (each) => {
    await openWith(each, notSetUp({ setup: setupOf("running", { line: "Unpacking xfwm4" }) }));
    await expect(each.locator("main section[aria-busy='true']")).toBeVisible();
  });

  // Hermes asks for the server's password: the sheet asks, and declining sends no password.
  let declined = "";
  await page.unroute(ANSWER);
  await page.route(ANSWER, async (route) => {
    declined = route.request().postData() ?? "";
    await answer({ answered: true })(route);
  });
  current = notSetUp({ setup: setupOf("password") });
  await expect(page.locator("dialog[open] #computer-password")).toBeVisible({ timeout: 15_000 });
  await capture("computer-setup-password", async (each) => {
    await openWith(each, notSetUp({ setup: setupOf("password") }));
    await expect(each.locator("dialog[open] #computer-password")).toBeVisible();
  });
  current = notSetUp({ setup: setupOf("running") });
  await page.locator('dialog[open] [data-computer-action="decline-password"]').click();
  await expect.poll(() => declined).toContain('"password":null');

  const failed = notSetUp({
    setup: setupOf("failed", {
      command: "apt-get install -y tigervnc-standalone-server xfce4-panel xfwm4",
      needsRoot: true,
      line: "E: Could not open lock file",
    }),
  });
  await capture("computer-setup-failed", async (each) => {
    await openWith(each, failed);
    await expect(action(each, "check-again")).toBeVisible();
  });
  await capture("computer-setup-member", async (each) => {
    await openWith(each, notSetUp({ canSetUp: false }));
    await expect(each.locator("#computer-setup")).toBeVisible();
    await expect(action(each, "set-up")).toHaveCount(0);
  });
});

test("the computer's other states: someone else has it, low memory, none here, errors", async ({
  page,
  capture,
}) => {
  const someone = available({ running: true, control: "someone", since: Date.now() - 120_000 });
  await openWith(page, someone);
  await page.route(STILL, answer({ picture: null, hidden: true }));
  await expect(action(page, "force-back")).toBeVisible({ timeout: 60_000 });
  await capture("computer-someone", async (each) => {
    await each.route(STILL, answer({ picture: null, hidden: true }));
    await openWith(each, someone);
    await expect(action(each, "force-back")).toBeVisible();
  });
  await capture("computer-blocked", async (each) => {
    await openWith(each, available({ blocker: "only 900 MB free; needs 1536 MB" }));
    await expect(action(each, "start")).toBeDisabled();
  });
  await capture("computer-unavailable", async (each) => {
    await openWith(each, { availability: "unavailable" });
    await expect(each.locator("main").getByText(/Hermes/)).toBeVisible();
  });
  await capture("computer-unsupported", async (each) => {
    await openWith(each, available({ supported: false }));
    await expect(each.locator("main").getByText(/Linux/)).toBeVisible();
  });
  await capture("computer-error", async (each) => {
    await guardSetup(each);
    await each.route(STATUS, (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          json: { defined: false, code: "SERVICE_UNAVAILABLE", status: 503, message: "x" },
        }),
      }),
    );
    await each.goto(`/bots/${fixtures.ada}/computer`);
    await expect(each.locator("main [role='alert']")).toBeVisible({ timeout: 30_000 });
  });
  await capture(
    "computer-loading",
    async (each) => {
      await guardSetup(each);
      await each.route(STATUS, () => new Promise(() => undefined));
      await each.goto(`/bots/${fixtures.ada}/computer`);
      await expect(
        each.locator("main [role='status'][aria-busy='true']").filter({ visible: true }),
      ).toBeVisible();
    },
    { ignore: STATUS },
  );
});

const PLACES = /\/rpc\/computer\/commandPlaces/;
const SET_PLACE = /\/rpc\/computer\/setCommandPlace/;
/** Hermes's places as a server with Docker, SSH not set up and a plugin's place it cannot run. */
const offered = (active: string) => ({
  places: [
    ["local", "ready", null],
    ["docker", "ready", null],
    ["ssh", "needs-setup", "Set terminal.ssh_host and terminal.ssh_user in config.yaml."],
    ["modal", "needs-setup", "Modal credentials not found."],
    ["acme-vm", "unavailable", "Acme VM needs its agent on this machine."],
  ].map(([name, status, detail]) => ({
    name,
    label: name === "acme-vm" ? "Acme VM" : String(name),
    description: `Run commands in ${String(name)}.`,
    active: name === active,
    status,
    detail,
  })),
});
const placeRow = (page: Page, name: string) =>
  page.locator(`#command-places label:has(input[value="${name}"])`);

test("where ada runs commands: the place in use, a move to a ready one, one that needs setup and a refusal", async ({
  page,
  capture,
}) => {
  // The development Hermes keeps ada's commands on the server itself.
  await openReal(page);
  await expect(page.locator('#command-places input[value="local"]')).toBeChecked({
    timeout: 60_000,
  });

  const moves: string[] = [];
  await page.route(PLACES, answer(offered("local")));
  await page.route(SET_PLACE, async (route) => {
    moves.push(route.request().postData() ?? "");
    await answer(offered("docker"))(route);
  });
  await openWith(page, available());
  await expect(page.locator('#command-places input[value="ssh"]')).toBeDisabled({
    timeout: 60_000,
  });
  await expect(page.locator('#command-places input[value="acme-vm"]')).toBeDisabled();
  await expect(placeRow(page, "acme-vm"), "a plugin's place in Hermes's own words").toContainText(
    "Acme VM needs its agent on this machine.",
  );
  await capture("computer-command-places", async (each) => {
    await each.route(PLACES, answer(offered("local")));
    await openWith(each, available());
    await expect(each.locator('#command-places input[value="local"]')).toBeChecked({
      timeout: 60_000,
    });
  });

  await placeRow(page, "docker").click();
  await expect(page.locator('#command-places input[value="docker"]')).toBeChecked();
  await expect(page.locator("[data-sonner-toast]").first()).toBeVisible();
  expect(moves.join("")).toContain('"place":"docker"');

  await page.unroute(SET_PLACE);
  await page.route(SET_PLACE, (route) =>
    route.fulfill({
      status: 422,
      contentType: "application/json",
      body: JSON.stringify({
        json: {
          defined: true,
          code: "PLACE_REFUSED",
          status: 422,
          message: "PLACE_REFUSED",
          data: { reason: "Unknown terminal backend: 'local'." },
        },
      }),
    }),
  );
  await placeRow(page, "local").click();
  await expect(
    page.getByText("Unknown terminal backend: 'local'.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.locator('#command-places input[value="docker"]'),
    "a refused move keeps the earlier place",
  ).toBeChecked();

  // A place in use that stopped being ready says the Bot's commands fail there.
  await page.unroute(PLACES);
  const stuck = offered("docker");
  const docker = stuck.places.find((row) => row.name === "docker");
  if (docker) Object.assign(docker, { status: "needs-setup", detail: "Docker not reachable." });
  await page.route(PLACES, answer(stuck));
  await openWith(page, available());
  await expect(placeRow(page, "docker").locator(".text-danger")).toBeVisible({ timeout: 60_000 });
});

test("the Bot page's Computer tile says how ada's computer is", async ({ page }, info) => {
  await page.goto(`/bots/${fixtures.ada}/about`);
  const tile = page.locator(`a[href="/bots/${fixtures.ada}/computer"]`);
  await expect(tile).toBeVisible({ timeout: 60_000 });
  await expect(tile.locator("span.animate-fade")).not.toBeEmpty({ timeout: 30_000 });
  unreached(
    info,
    "computer-chat-chip-and-card",
    "the chat header chip and the in-chat card are built for the chat, which does not mount them yet",
  );
  unreached(info, "computer-real-setup", "a real setup installs programs for the whole machine");
});

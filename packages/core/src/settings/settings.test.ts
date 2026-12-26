import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEFAULT_APPEARANCE,
  type Appearance,
  type AppearancePatch,
} from "@novogent/api/schemas/appearance";
import type { LocalJob, LocalModel, LocalModelsOverview } from "@novogent/api/schemas/local-models";
import { NOVOGENT_VERSION } from "@novogent/api/version";

import { fitOf, intentFor, nextStep, offerOf, progressOf, timeLeftOf } from "./local-models.ts";
import { planMeters, planSummary, resetWhen } from "./plan-usage.ts";
import {
  interfaceLanguageChoices,
  parseLanguage,
  parseTextSize,
  parseTheme,
  rootFontPercent,
  settleChoice,
  type Theme,
} from "./preferences.ts";
import { clock, initialSignIn, secondsLeft, signInReducer, type SignInFlow } from "./sign-in.ts";
import { appearanceSaver } from "./use-appearance.ts";
import { RELEASES, whatsNewFor, type Release } from "./whats-new.ts";

test("a stored preference that is missing or unknown falls back to the default", () => {
  assert.equal(parseTheme("dark"), "dark");
  assert.equal(parseTheme(null), "system");
  assert.equal(parseTheme("sepia"), "system");
  assert.equal(parseTextSize("largest"), "largest");
  assert.equal(parseTextSize(undefined), "default");
  assert.equal(parseLanguage("tr", ["tr", "en"] as const), "tr");
  assert.equal(parseLanguage("de", ["tr", "en"] as const), null);
  assert.deepEqual(
    (["small", "default", "large", "larger", "largest"] as const).map(rootFontPercent),
    ["90%", "100%", "110%", "120%", "130%"],
  );
});

test("the interface languages stand in the order of their own names", () => {
  const names = interfaceLanguageChoices("tr").map((choice) => choice.name);
  assert.deepEqual(
    ["Türkçe", "Deutsch", "Čeština", "English"].sort((a, b) => names.indexOf(a) - names.indexOf(b)),
    ["Čeština", "Deutsch", "English", "Türkçe"],
  );
});

test("a choice the device made while the account's first answer was on its way stays", () => {
  // Another tab moved this browser from dark to system before the account's answer (dark) came.
  assert.equal(settleChoice<Theme>("dark", "system", null, "dark"), "save");
  // Nothing moved here: the account's choice applies on the first answer of a visit.
  assert.equal(settleChoice<Theme>("dark", "light", null, "light"), "apply");
  assert.equal(
    settleChoice<Theme>("dark", "light", { account: "dark", device: "dark" }, "dark"),
    "save",
  );
  assert.equal(
    settleChoice<Theme>("system", "light", { account: "dark", device: "dark" }, "dark"),
    "apply",
  );
});

test("an account with no choice yet takes one made here, and not the device's own setting", () => {
  assert.equal(settleChoice<Theme>(null, "system", null, "system"), null);
  const agreed = { account: null, device: "system" } as const;
  assert.equal(settleChoice<Theme>(null, "system", agreed, "system"), null);
  assert.equal(settleChoice<Theme>(null, "dark", agreed, "system"), "save");
});

test("appearance saves go one at a time, so the account ends at the last choice", async () => {
  const sent: AppearancePatch[] = [];
  const answers: (() => void)[] = [];
  const answered: AppearancePatch[] = [];
  const save = appearanceSaver(
    (patch) =>
      new Promise<Appearance>((resolve) => {
        sent.push(patch);
        answers.push(() => resolve({ ...DEFAULT_APPEARANCE, ...patch }));
      }),
    (patch) => answered.push(patch),
  );
  save({ theme: "dark" });
  save({ theme: "light" });
  save({ theme: "system", textSize: "largest" });
  assert.deepEqual(sent, [{ theme: "dark" }]);
  answers.shift()?.();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(sent, [{ theme: "dark" }, { theme: "system", textSize: "largest" }]);
  answers.shift()?.();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(answered, sent);
});

test("every signed-in account has a meter, and a key only once its limits are known", () => {
  const week = { period: "week" as const, family: null, label: "", left: 60, resetsAt: null };
  const service = {
    kind: "account" as const,
    plan: [],
    planAccounts: [],
    planLast: null,
    restingUntil: null,
    expiredSignIn: null,
  };
  const readAt = new Date(2026, 9, 15, 8, 0);
  assert.equal(planMeters(service)[0]?.state, "unknown");
  assert.deepEqual(planMeters({ ...service, kind: "key" }), []);
  assert.equal(planMeters({ ...service, kind: "key", plan: [week] })[0]?.state, "ready");
  const old = planMeters({ ...service, planLast: { windows: [week], readAt } })[0];
  assert.deepEqual([old?.windows.length, old?.readAt], [1, readAt]);
  const pool = { state: "limited" as const, windows: [week], resetsAt: readAt };
  assert.deepEqual(
    planMeters({ ...service, plan: [week], planAccounts: [pool, { ...pool, state: "ready" }] }).map(
      (meter) => [meter.account, meter.state],
    ),
    [
      [1, "limited"],
      [2, "ready"],
    ],
  );
});

test("the plan line leads with the tightest window and drops the period once it is low", () => {
  const now = new Date(2026, 9, 15, 9, 0);
  const plenty = planSummary(
    [{ period: "week", family: null, label: "", left: 96, resetsAt: new Date(2026, 9, 20, 5, 1) }],
    now,
  );
  assert.deepEqual(
    { level: plenty?.level, period: plenty?.period, reset: plenty?.reset?.kind },
    { level: "plenty", period: "week", reset: "weekday" },
  );

  const low = planSummary(
    [
      { period: "week", family: null, label: "", left: 96, resetsAt: null },
      { period: null, family: null, label: "", left: 12, resetsAt: new Date(2026, 9, 15, 17, 0) },
    ],
    now,
  );
  assert.equal(low?.level, "low");
  assert.equal(low?.left, 12);
  assert.equal(low?.period, null, "a low plan says the percentage, not the period");
  assert.equal(low?.reset?.kind, "today");

  assert.equal(
    planSummary([{ period: "month", family: null, label: "", left: 35, resetsAt: null }], now)
      ?.level,
    "some",
  );
  assert.equal(
    planSummary([{ period: "week", family: null, label: "", left: 0, resetsAt: null }], now)?.level,
    "empty",
  );
  assert.equal(
    planSummary([{ period: "week", family: null, label: "", left: 50, resetsAt: null }], now)
      ?.level,
    "plenty",
  );
  assert.equal(
    planSummary([{ period: "week", family: null, label: "", left: 19, resetsAt: null }], now)
      ?.level,
    "low",
  );
  assert.equal(planSummary([], now), null);
  assert.equal(
    planSummary(
      [{ period: "week", family: "Opus", label: "Opus week", left: 0, resetsAt: null }],
      now,
    ),
    null,
    "a window over one model family never says the plan is used up",
  );
});

test("a reset reads in minutes inside the hour, then as today, tomorrow, a weekday or a date", () => {
  const now = new Date(2026, 9, 15, 9, 0);
  assert.deepEqual(resetWhen(new Date(2026, 9, 15, 9, 25), now), { kind: "minutes", minutes: 25 });
  assert.deepEqual(resetWhen(new Date(2026, 9, 15, 9, 0, 10), now), {
    kind: "minutes",
    minutes: 1,
  });
  assert.equal(resetWhen(new Date(2026, 9, 15, 17, 0), now).kind, "today");
  assert.equal(resetWhen(new Date(2026, 9, 16, 9, 0), now).kind, "tomorrow");
  assert.equal(resetWhen(new Date(2026, 9, 20, 9, 0), now).kind, "weekday");
  assert.equal(resetWhen(new Date(2026, 10, 1, 9, 0), now).kind, "date");
});

const model = (over: Partial<LocalModel> = {}): LocalModel => ({
  id: "qwen-small",
  name: "Qwen Small",
  description: "",
  sizeBytes: 4_000_000_000,
  fits: true,
  spills: false,
  recommended: false,
  variant: "Qwen-Small-Q4_K_M",
  downloaded: false,
  loaded: false,
  needsNewerEngine: false,
  vision: false,
  context: "128K",
  ...over,
});

const job = (over: Partial<LocalJob> = {}): LocalJob => ({
  id: "j1",
  kind: "download",
  modelId: "qwen-small",
  status: "running",
  doneBytes: 1_000,
  totalBytes: 4_000,
  etaSeconds: 600,
  canPause: true,
  canResume: false,
  error: null,
  startedAt: null,
  ...over,
});

const overview = (over: Partial<LocalModelsOverview> = {}): LocalModelsOverview => ({
  supported: true,
  hardware: null,
  engine: { installed: true, updateAvailable: false, running: false, on: true },
  active: null,
  models: [model()],
  jobs: [],
  canChange: true,
  ...over,
});

test("Hermes's estimate reads as fits, tight fit or too big", () => {
  assert.equal(fitOf({ fits: true, spills: false }), "fits");
  assert.equal(fitOf({ fits: true, spills: true }), "tight");
  assert.equal(fitOf({ fits: false, spills: false }), "tooBig");
});

test("a catalog row offers what fits its state: download, progress, pause, use or in use", () => {
  assert.equal(offerOf(model(), overview()).kind, "download");
  assert.equal(offerOf(model({ fits: false }), overview()).kind, "tooBig");
  assert.equal(offerOf(model({ needsNewerEngine: true }), overview()).kind, "needsNewerEngine");
  assert.equal(offerOf(model(), overview({ jobs: [job()] })).kind, "downloading");
  assert.equal(offerOf(model(), overview({ jobs: [job({ status: "paused" })] })).kind, "paused");
  assert.equal(offerOf(model(), overview({ jobs: [job({ status: "error" })] })).kind, "failed");
  const downloaded = model({ downloaded: true });
  assert.equal(offerOf(downloaded, overview()).kind, "use");
  assert.equal(offerOf(downloaded, overview({ active: "Qwen-Small-Q4_K_M" })).kind, "inUse");
  assert.equal(
    offerOf(downloaded, overview({ jobs: [job({ kind: "switch", modelId: "Qwen-Small-Q4_K_M" })] }))
      .kind,
    "switching",
  );
});

test("progress and time left come from Hermes's bytes and estimate", () => {
  assert.equal(progressOf({ doneBytes: 1_000, totalBytes: 4_000 }), 0.25);
  assert.equal(progressOf({ doneBytes: 1_000, totalBytes: null }), null);
  assert.deepEqual(timeLeftOf(30), { kind: "underMinute" });
  assert.deepEqual(timeLeftOf(600), { kind: "minutes", count: 10 });
  assert.deepEqual(timeLeftOf(3 * 3600), { kind: "hours", count: 3 });
  assert.equal(timeLeftOf(null), null);
});

test("a setup installs the engine first, then downloads, then switches when asked", () => {
  const bare = overview({
    engine: { installed: false, updateAvailable: false, running: false, on: false },
  });
  const intent = intentFor("qwen-small", true, bare);
  assert.deepEqual(nextStep(intent, bare), { kind: "installEngine" });

  const installing = overview({
    ...bare,
    jobs: [job({ id: "e1", kind: "engine", modelId: null })],
  });
  assert.deepEqual(nextStep(intent, installing), { kind: "wait" });

  assert.deepEqual(nextStep(intent, overview()), { kind: "download", modelId: "qwen-small" });
  assert.deepEqual(nextStep(intent, overview({ jobs: [job()] })), { kind: "wait" });

  const downloaded = overview({ models: [model({ downloaded: true })] });
  assert.deepEqual(nextStep(intent, downloaded), { kind: "use", variant: "Qwen-Small-Q4_K_M" });
  assert.deepEqual(nextStep({ ...intent, use: false }, downloaded), { kind: "done" });
  assert.deepEqual(nextStep(intent, overview({ ...downloaded, active: "Qwen-Small-Q4_K_M" })), {
    kind: "done",
  });
});

test("a paused or failed download stops the setup, but an earlier failure does not", () => {
  const failedBefore = overview({ jobs: [job({ id: "old", status: "error" })] });
  const intent = intentFor("qwen-small", false, failedBefore);
  assert.deepEqual(nextStep(intent, failedBefore), { kind: "download", modelId: "qwen-small" });
  assert.deepEqual(nextStep(intent, overview({ jobs: [job({ id: "new", status: "paused" })] })), {
    kind: "stopped",
  });
  assert.deepEqual(nextStep(intent, overview({ jobs: [job({ id: "new", status: "error" })] })), {
    kind: "stopped",
  });
});

test("a sign-in waits on the code, then connects, expires or fails as Hermes reports", () => {
  const now = new Date(2026, 9, 15, 9, 0);
  const expiresAt = new Date(now.getTime() + 15 * 60_000);
  const started = [
    { type: "start", provider: "openai-codex" },
    { type: "started", session: "abc12345", code: "ABCD-1234", url: "https://x.test", expiresAt },
  ] as const;
  const waiting = started.reduce<SignInFlow>(signInReducer, initialSignIn);
  assert.equal(waiting.status, "waiting");
  assert.equal(signInReducer(waiting, { type: "polled", state: "pending", now }).status, "waiting");
  assert.equal(
    signInReducer(waiting, { type: "polled", state: "approved", now }).status,
    "connected",
  );
  assert.equal(signInReducer(waiting, { type: "polled", state: "expired", now }).status, "expired");
  const declined = signInReducer(waiting, { type: "polled", state: "denied", now });
  assert.deepEqual(declined, { status: "failed", provider: "openai-codex", reason: "declined" });
  assert.equal(
    signInReducer(waiting, { type: "tick", now: new Date(expiresAt.getTime() + 1) }).status,
    "expired",
    "the clock expires a code Hermes has not answered for",
  );
  const refused = signInReducer(signInReducer(initialSignIn, started[0]), {
    type: "refused",
    reason: "disabled",
  });
  assert.deepEqual(refused, { status: "failed", provider: "openai-codex", reason: "disabled" });
  assert.equal(signInReducer(refused, { type: "reset" }).status, "idle");
  assert.equal(secondsLeft(expiresAt, now), 900);
  assert.equal(clock(245), "4:05");
});

test("the running version is the newest release with notes, and the list is newest first", () => {
  assert.equal(RELEASES[0]?.version, NOVOGENT_VERSION, "a version bump adds its release notes");
  assert.ok(RELEASES.every((release) => release.notes.length > 0));
  const ids = RELEASES.flatMap((release) => release.notes.map((note) => note.id));
  assert.equal(new Set(ids).size, ids.length);
});

test("after an update a person reads the releases since the last one they read, once", () => {
  const note = (id: string) => ({ id, title: id, body: id, page: null });
  const releases: Release[] = [
    { version: "0.3.0", notes: [note("c")] },
    { version: "0.2.10", notes: [] },
    { version: "0.2.9", notes: [note("b")] },
    { version: "0.1.0", notes: [note("a")] },
  ];
  const shown = whatsNewFor("0.3.0", "0.1.0", releases);
  assert.deepEqual(
    shown.releases.map((release) => release.version),
    ["0.3.0", "0.2.9"],
  );
  assert.equal(shown.mark, false);
  assert.deepEqual(whatsNewFor("0.3.0", "0.3.0", releases), { releases: [], mark: false });
  assert.deepEqual(whatsNewFor("0.3.0", null, releases), { releases: [], mark: true });
  assert.deepEqual(
    whatsNewFor("0.2.10", "0.2.9", releases),
    { releases: [], mark: true },
    "a release without notes is recorded as read without a panel",
  );
});

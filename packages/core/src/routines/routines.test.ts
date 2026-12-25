import assert from "node:assert/strict";
import { test } from "node:test";

import type { Preset, Routine, RoutineRun } from "@novogent/api/schemas/routines";

import { readerZone, setReaderZone, wallClock } from "../reader-clock.ts";
import {
  checkInput,
  checkLine,
  createInput,
  draftClock,
  draftProblem,
  draftWhen,
  editDraft,
  nameFromInstruction,
  onceInstant,
  draftClocks,
  ownDraft,
  parseCheck,
  presetDraft,
  updateInput,
  withKind,
} from "./draft.ts";
import { foldRuns, gallery, presetNameSource, routinesNote, startValues } from "./gallery.ts";
import {
  describeMoment,
  describeNext,
  describeSchedule,
  describeWhen,
  firstWeekday,
  weekOrder,
  zoneLabel,
  type Say,
} from "./words.ts";

// The sentence a key picks, with its values, so a test reads which words a schedule chose.
const say: Say = (key, values) =>
  `${key.split(".").pop()}${values ? `(${Object.values(values).join("|")})` : ""}`;
const now = Date.UTC(2026, 10, 28, 9, 0); // Saturday 28 Nov 2026, 09:00 UTC
const en = { say, locale: "en-US", now };
const tr = { say, locale: "tr", now };

// The person reads in UTC, whatever the machine's zone; a test on another clock moves back after.
setReaderZone("UTC");
const readIn = (zone: string, run: () => void) => {
  const before = readerZone();
  setReaderZone(zone);
  try {
    run();
  } finally {
    setReaderZone(before);
  }
};

test("a time on chosen days reads as every day, weekdays, one day or the days listed", () => {
  const at = (days: number[]) => ({ kind: "time" as const, hour: 8, minute: 30, days });
  assert.equal(describeWhen(at([0, 1, 2, 3, 4, 5, 6]), en), "everyDayAt(8:30 AM)");
  assert.equal(describeWhen(at([5, 4, 3, 2, 1]), tr), "weekdaysAt(08:30)");
  assert.equal(describeWhen(at([6, 0]), en), "weekendsAt(8:30 AM)");
  assert.equal(describeWhen(at([1]), en), "dayAt(Monday|8:30 AM)");
  assert.equal(describeWhen(at([1]), tr), "dayAt(Pazartesi|08:30)");
  assert.equal(describeWhen(at([5, 1, 3]), en), "daysAt(Mon, Wed, and Fri|8:30 AM)");
  // Turkish weeks start on Monday, so Sunday comes last.
  assert.equal(describeWhen(at([0, 1]), tr), "daysAt(Pzt ve Paz|08:30)");
});

test("hourly, once and a schedule set elsewhere", () => {
  assert.equal(describeWhen({ kind: "every", minutes: 180 }, en), "everyHours(3)");
  assert.equal(describeWhen({ kind: "every", minutes: 30 }, en), "everyMinutes(30)");
  assert.equal(
    describeWhen({ kind: "once", at: Date.UTC(2026, 10, 29, 7, 0) }, en),
    "onceAt(dayAt(tomorrow|7:00 AM))",
  );
  assert.equal(describeWhen({ kind: "other", text: "0 9 1 * *" }, en), "other");
});

test("a moment reads like a messaging app: today, tomorrow, a weekday, then a date", () => {
  const at = (days: number, hour = 10) => Date.UTC(2026, 10, 28 + days, hour, 0);
  assert.equal(describeMoment(at(0), en), "dayAt(today|10:00 AM)");
  assert.equal(describeMoment(at(-1), tr, false), "yesterday");
  assert.equal(describeMoment(at(2), en, false), "Monday");
  assert.equal(describeMoment(at(10), en, false), "Dec 8");
  assert.equal(describeMoment(Date.UTC(2027, 1, 3, 10), en, false), "Feb 3, 2027");
});

test("a routine kept on another clock names that clock, and its next run gives the reader's time", () => {
  const schedule = { kind: "time" as const, hour: 9, minute: 0, days: [1] };
  // Monday 09:00 in Istanbul.
  const nextRunAt = Date.UTC(2026, 10, 30, 6, 0);
  const pinned = { schedule, timezone: "Europe/Istanbul", nextRunAt };
  assert.equal(describeSchedule(pinned, en), "inZone(dayAt(Monday|9:00 AM)|Istanbul)");
  assert.equal(describeNext(nextRunAt, schedule, en), "dayAt(Monday|6:00 AM)");
  // Without a zone of its own only its next run shows the Bot's clock.
  const unpinned = { ...pinned, timezone: null };
  assert.equal(describeSchedule(unpinned, en), "onBotClock(dayAt(Monday|9:00 AM))");
  readIn("Europe/Istanbul", () => {
    assert.equal(describeSchedule(pinned, en), "dayAt(Monday|9:00 AM)");
    assert.equal(describeSchedule(unpinned, en), "dayAt(Monday|9:00 AM)");
    assert.equal(describeNext(nextRunAt, schedule, en), "Monday");
  });
  assert.equal(zoneLabel("America/New_York", now), "New York");
  assert.equal(zoneLabel("Etc/UTC", now), "");
});

test("the week starts where the language says", () => {
  assert.equal(firstWeekday("en-US"), 0);
  assert.equal(firstWeekday("tr"), 1);
  assert.deepEqual(weekOrder("tr"), [1, 2, 3, 4, 5, 6, 0]);
});

const preset = (fields: Preset["fields"], days: Preset["days"] = "any"): Preset => ({
  key: "news-digest",
  title: "Topic news digest",
  description: "",
  fields,
  time: { hour: 18, minute: 0 },
  days,
  defaultDays: days === "one" ? [0] : [1, 2, 3, 4, 5],
});
const topic = {
  name: "topic",
  kind: "text" as const,
  label: "What topic?",
  help: "",
  default: "AI and technology",
  options: [],
  optional: false,
};

test("a ready-made routine starts from Hermes's time and days, and needs its own fields filled", () => {
  const news = preset([topic]);
  const draft = presetDraft(news, now, "UTC", startValues("news-digest", news.fields));
  assert.deepEqual([draft.hour, draft.minute, draft.days], [18, 0, [1, 2, 3, 4, 5]]);
  assert.equal(draft.values.topic, "", "the English example is a placeholder, not a value");
  assert.equal(draftProblem(draft, { now, preset: news, needsInstruction: false }), "field");
  const filled = { ...draft, values: { topic: " solar power " } };
  assert.equal(draftProblem(filled, { now, preset: news, needsInstruction: false }), null);
  assert.deepEqual(
    createInput(filled, { botId: "ada", name: "Solar power news", preset: "news-digest" })?.from,
    {
      kind: "preset",
      key: "news-digest",
      values: { topic: "solar power" },
    },
  );
  assert.deepEqual(presetNameSource("news-digest", filled.values), {
    kind: "topic",
    topic: "Solar power",
  });
  assert.deepEqual(presetNameSource("custom-reminder", { what: "drink water." }), {
    kind: "words",
    text: "Drink water",
  });
  assert.deepEqual(presetNameSource("morning-brief", {}), { kind: "title" });
  assert.equal(presetDraft(preset([], "one"), now, "UTC").days.length, 1);
});

test("the gallery shows the presets it knows, in its order, and only the ones Hermes offers", () => {
  const offered: Preset[] = ["meal-plan", "important-mail", "morning-brief", "price-watch"].map(
    (key) => ({
      ...preset([]),
      key,
      time: key === "price-watch" ? null : { hour: 8, minute: 0 },
    }),
  );
  assert.deepEqual(
    gallery(offered).map((p) => p.key),
    ["morning-brief", "meal-plan"],
  );
});

test("a one-off drafted late in the evening starts at the next hour, tomorrow", () => {
  const late = Date.UTC(2026, 11, 17, 23, 30);
  const draft = {
    ...ownDraft(late, "UTC"),
    instruction: "Send the invoices.",
    kind: "once" as const,
  };
  assert.equal(draft.onceDate, "2026-12-18");
  assert.equal(draft.hour, 0);
  assert.equal(draftProblem(draft, { now: late, needsInstruction: true }), null);
});

test("a routine in the person's own words needs the words, at least one day, and a time ahead", () => {
  const draft = ownDraft(now, "UTC");
  assert.equal(draftProblem(draft, { now, needsInstruction: true }), "instruction");
  const said = { ...draft, instruction: "Tell me if I need an umbrella." };
  assert.equal(draftProblem(said, { now, needsInstruction: true }), null);
  assert.equal(draftProblem({ ...said, days: [] }, { now, needsInstruction: true }), "days");
  const past = { ...said, kind: "once" as const, onceDate: "2026-11-27", hour: 9, minute: 0 };
  assert.equal(draftProblem(past, { now, needsInstruction: true }), "past");
  assert.equal(draftProblem({ ...past, onceDate: "bad" }, { now, needsInstruction: true }), "past");

  const often = (count: number, unit: "minutes" | "hours") =>
    ({ ...said, kind: "every", every: { count, unit } }) as const;
  assert.deepEqual(draftWhen(often(6, "hours")), { kind: "every", minutes: 360 });
  assert.deepEqual(draftWhen(often(20, "minutes")), { kind: "every", minutes: 20 });
  assert.equal(draftProblem(often(0, "minutes"), { now, needsInstruction: true }), "every");
  assert.equal(
    (
      draftWhen({ ...said, kind: "once", onceDate: "2026-12-05", hour: 9, minute: 30 }) as {
        at: number;
      }
    ).at,
    onceInstant("2026-12-05", 9, 30),
  );
  const input = createInput(
    { ...said, days: [3, 1, 1] },
    { botId: "ada", name: nameFromInstruction(said.instruction) },
  );
  assert.equal(input?.name, "Tell me if I need an umbrella");
  assert.deepEqual(input?.when, { kind: "time", hour: draft.hour, minute: 0, days: [1, 3] });
  assert.deepEqual(input?.from, { kind: "own", instruction: "Tell me if I need an umbrella." });
});

test("each repeating form reads in words with its clock, edits back to itself and needs a line that can fire", () => {
  const forms: [Routine["schedule"], string][] = [
    [
      { kind: "times", hours: [9, 13], minute: 0, days: [1, 2, 3, 4, 5] },
      "weekdaysAt(9:00 AM and 1:00 PM)",
    ],
    [{ kind: "month", day: 31, hour: 9, minute: 0 }, "monthDayAt(31|9:00 AM)"],
    [{ kind: "month", day: "last", hour: 9, minute: 0 }, "monthEndAt(9:00 AM)"],
    [{ kind: "year", month: 2, day: 29, hour: 9, minute: 0 }, "yearDayAt(February 29|9:00 AM)"],
    [{ kind: "cron", line: "0 9 1 * 1" }, "custom"],
  ];
  for (const [schedule, words] of forms) {
    const set = routine({ schedule, timezone: "Asia/Tokyo" });
    assert.equal(describeSchedule(set, en), `inZone(${words}|Tokyo)`);
    const draft = editDraft(set, now);
    assert.equal(draft.kind, schedule.kind);
    assert.deepEqual(updateInput(draft, set, set.name), { botId: "ada", routineId: "r1" });
  }
  const office = { kind: "times" as const, hours: [8, 9, 10, 11, 12, 13, 14], minute: 0 };
  assert.equal(
    describeWhen({ ...office, days: [0, 1, 2, 3, 4, 5, 6] }, en),
    "everyDayAt(8:00 AM, 9:00 AM, 10:00 AM, and moreTimes(4))",
  );
  const typed = { ...ownDraft(now, "UTC"), instruction: "Hi", kind: "cron" as const };
  assert.equal(
    draftProblem({ ...typed, line: "0 9 31 4 *" }, { now, needsInstruction: true }),
    "line",
  );
  assert.equal(
    draftProblem({ ...typed, line: "0 9 1 * *" }, { now, needsInstruction: true }),
    null,
  );
});

test("a name comes from the first sentence of the person's words, kept short", () => {
  assert.equal(nameFromInstruction("remind me to stretch. Then breathe."), "Remind me to stretch");
  assert.equal(nameFromInstruction("  "), "");
  assert.equal(nameFromInstruction("x".repeat(80)).length, 60);
});

const routine = (fields: Partial<Routine> = {}): Routine => ({
  id: "r1",
  botId: "ada",
  name: "Morning briefing",
  instruction: "Brief me.",
  schedule: { kind: "time", hour: 8, minute: 0, days: [1, 2, 3, 4, 5] },
  scheduleText: "0 8 * * 1-5",
  timezone: "UTC",
  status: "on",
  running: false,
  nextRunAt: null,
  lastRun: null,
  failing: null,
  delivery: { chat: true, channels: [] },
  result: "review",
  reportsTo: null,
  report: null,
  check: null,
  watch: null,
  onlyAfterChanges: false,
  ifMissed: "run",
  remembers: true,
  startsFrom: null,
  createdAt: 1,
  review: null,
  model: null,
  thinking: "auto",
  ...fields,
});

test("editing sends only what changed, and keeps a schedule the form cannot say", () => {
  const unchanged = editDraft(routine(), now);
  assert.deepEqual(updateInput(unchanged, routine(), "Morning briefing"), {
    botId: "ada",
    routineId: "r1",
  });

  const later = { ...unchanged, hour: 9 };
  const changed = updateInput(later, routine(), "Mornings");
  assert.equal(changed.name, "Mornings");
  assert.deepEqual(changed.when, { kind: "time", hour: 9, minute: 0, days: [1, 2, 3, 4, 5] });

  const other = editDraft(routine({ schedule: { kind: "other", text: "0 9 1 * *" } }), now);
  assert.equal(other.kind, "keep");
  assert.equal(
    updateInput(other, routine({ schedule: { kind: "other", text: "x" } }), "Morning briefing")
      .when,
    undefined,
  );

  // Where results go changes only when the person changed it.
  const reviewed = routine();
  const same = updateInput(editDraft(reviewed, now), reviewed, "Morning briefing");
  assert.equal(same.channels, undefined);
  assert.equal(same.result, undefined);
  const asCard = updateInput(
    { ...editDraft(reviewed, now), result: "card" },
    reviewed,
    "Morning briefing",
  );
  assert.equal(asCard.result, "card");
});

test("a new routine with a check does not ask to know its last report", () => {
  const draft = { ...ownDraft(now, "UTC"), instruction: "Check the orders." };
  const made = (check: string) =>
    createInput({ ...draft, check }, { botId: "ada", name: "Orders" })?.remembers;
  assert.equal(made(""), undefined);
  assert.equal(made("orders/check.py"), false);
});

test("a new routine is on the company's clock, and the form offers the reader's only when it differs", () => {
  const company = "Europe/Istanbul";
  readIn("America/New_York", () => {
    const draft = { ...ownDraft(now, company), instruction: "Check the orders.", hour: 9 };
    assert.equal(createInput(draft, { botId: "ada", name: "Orders" })?.timezone, company);
    const whose = (edited?: Routine) =>
      draftClocks(draft, company, now, edited).map((clock) => clock.whose);
    assert.deepEqual(whose(), ["company", "mine"]);
    assert.deepEqual(whose(routine({ timezone: "Asia/Tokyo" })), ["routine", "company", "mine"]);
  });
  readIn(company, () => {
    assert.deepEqual(draftClocks(ownDraft(now, company), company, now), []);
  });
});

test("editing a routine from another time zone keeps its clock until the person takes their own", () => {
  const theirs = routine({ timezone: "Europe/Istanbul" });
  readIn("America/New_York", () => {
    const draft = editDraft(theirs, now);
    const later = updateInput({ ...draft, hour: 9 }, theirs, theirs.name);
    assert.deepEqual([later.when?.kind, later.timezone], ["time", "Europe/Istanbul"]);
    const clock = draftClock(draft, now, theirs);
    assert.ok(clock && clock !== "bot");
    // 08:00 in Istanbul is midnight in New York.
    assert.deepEqual([clock.city, wallClock(clock.at).h], ["Istanbul", 0]);

    const mine = { ...draft, zone: readerZone() };
    assert.equal(draftClock(mine, now, theirs), null);
    const moved = updateInput(mine, theirs, theirs.name);
    assert.deepEqual([moved.when?.kind, moved.timezone], ["time", "America/New_York"]);
  });

  // One on its Bot's clock stays there: only its hour is sent.
  const unpinned = routine({ timezone: null });
  const draft = editDraft(unpinned, now);
  assert.equal(draftClock(draft, now, unpinned), "bot");
  const later = updateInput({ ...draft, hour: 9 }, unpinned, unpinned.name);
  assert.equal(later.when?.kind, "time");
  assert.equal("timezone" in later, false);
  assert.equal(withKind(draft, "once").zone, "UTC");
});

test("a new routine is on the reader's clock", () => {
  readIn("America/New_York", () => {
    const draft = { ...ownDraft(now, readerZone()), instruction: "Say hello." };
    // 09:00 UTC is 04:00 in New York, so the next full hour is 05:00.
    assert.equal(draft.hour, 5);
    const input = createInput(draft, { botId: "ada", name: "Hello" });
    assert.equal(input?.timezone, "America/New_York");
    const once = draftWhen({ ...draft, kind: "once", onceDate: "2026-12-05", hour: 9 });
    assert.deepEqual(once, { kind: "once", at: Date.UTC(2026, 11, 5, 14, 0) });
  });
});

const run = (
  outcome: RoutineRun["outcome"],
  id: string,
  reason: string | null = null,
): RoutineRun => ({
  id,
  startedAt: 1,
  endedAt: 2,
  outcome,
  output: outcome === "ok" ? "found" : null,
  reason,
  decisions: [],
});

test("quiet runs and failures in a row fold into one line each; the newest failure's reason wins", () => {
  const groups = foldRuns([
    run("ok", "a"),
    run("quiet", "b"),
    run("quiet", "c"),
    run("failed", "d", "new reason"),
    run("failed", "e", "old reason"),
    run("ok", "f"),
    run("quiet", "g"),
  ]);
  assert.deepEqual(
    groups.map((g) => (g.kind === "run" ? g.run.id : `${g.kind}:${g.runs.length}`)),
    ["a", "quiet:2", "failed:2", "f", "quiet:1"],
  );
  const failed = groups[2];
  assert.equal(failed?.kind === "failed" ? failed.reason : null, "new reason");

  // Skipped runs fold like quiet ones, never into them; each missed row already counts its times.
  assert.deepEqual(
    foldRuns([run("skipped", "a"), run("skipped", "b"), run("quiet", "c"), run("missed", "d")]).map(
      (g) => (g.kind === "run" ? g.run.id : `${g.kind}:${g.runs.length}`),
    ),
    ["skipped:2", "quiet:1", "d"],
  );
});

test("the Bot page's note: none yet, not running, failing, how many are on, or paused", () => {
  const list = (routines: Routine[], running = true) => ({
    routines,
    scheduler: { running },
    offline: [],
  });
  assert.deepEqual(routinesNote({ ...list([], false), offline: [routine().botId] }), {
    kind: "offline",
  });
  assert.deepEqual(routinesNote(list([])), { kind: "none" });
  assert.deepEqual(routinesNote(list([routine({ status: "done" })])), { kind: "none" });
  assert.deepEqual(routinesNote(list([routine()], false)), { kind: "notRunning" });
  assert.deepEqual(routinesNote(list([routine(), routine({ id: "r2" })])), {
    kind: "on",
    count: 2,
  });
  assert.deepEqual(routinesNote(list([routine({ status: "paused" })])), { kind: "paused" });
  assert.deepEqual(routinesNote(list([routine()]), true), { kind: "paused" });
  assert.deepEqual(
    routinesNote(list([routine({ failing: { kind: "run", at: 1, times: 2, reason: "" } })])),
    { kind: "failing" },
  );
  const waits = (cause: "account" | "limit" | "unread") => ({
    cause,
    name: "OpenAI",
    since: 1,
    until: null,
    dueAt: null,
    skip: false,
    times: null,
    reason: null,
  });
  assert.deepEqual(routinesNote(list([routine({ waits: waits("account") })])), {
    kind: "failing",
  });
  assert.deepEqual(routinesNote(list([routine({ waits: waits("unread") })])), {
    kind: "on",
    count: 1,
  });
  assert.deepEqual(routinesNote(list([routine({ waits: waits("limit") })])), {
    kind: "on",
    count: 1,
  });
});

test("a check line names a file and its arguments, and an unchanged one is not sent", () => {
  assert.deepEqual(parseCheck(`company/bin/ops job run "day open" --cron`), {
    file: "company/bin/ops",
    args: ["job", "run", "day open", "--cron"],
  });
  assert.equal(parseCheck("   "), null);
  const check = {
    file: "company/bin/ops",
    args: ["job", "run", "day open"],
    managed: true,
    changed: false,
  };
  const held = routine({ check });
  assert.equal(checkLine(check), `company/bin/ops job run "day open"`);
  assert.equal("check" in updateInput(editDraft(held, 0), held, held.name), false);
  assert.equal(updateInput({ ...editDraft(held, 0), check: "" }, held, held.name).check, null);
  assert.equal(checkInput(editDraft(held, 0), held), null);
  assert.deepEqual(checkInput({ ...editDraft(held, 0), check: "bin/other" }, held), {
    botId: held.botId,
    routineId: held.id,
    check: { file: "bin/other", args: [] },
  });
  // Saving the same line sets it again once the file is not the one that was set.
  const { file, args } = check;
  const changed = routine({ check: { ...check, changed: true } });
  assert.deepEqual(checkInput(editDraft(changed, 0), changed)?.check, { file, args });
});

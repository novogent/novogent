import assert from "node:assert/strict";
import { test } from "node:test";

import type { Ask } from "@novogent/api/schemas/chat";
import type { NoteFact } from "@novogent/api/schemas/notifications";

import {
  askLine,
  clip,
  firstLine,
  NOTE_BODY_MAX,
  NOTE_TITLE_MAX,
  noteText,
  type NoteKey,
  type NoteTranslate,
} from "./notes.ts";

// The English strings of the `notifications.note` group, so the lines read as a person sees them.
const ENGLISH: Record<NoteKey, string> = {
  "notifications.note.finished": "Finished",
  "notifications.note.replied": "Sent a reply",
  "notifications.note.replyFailed": "Couldn’t finish its reply",
  "notifications.note.replyFailedWhy": "Couldn’t finish its reply: {{reason}}",
  "notifications.note.inGroup": "{{bot}} in {{group}}",
  "notifications.note.named": "{{who}} named you in {{group}}",
  "notifications.note.namedHidden": "Somebody named you in a group",
  "notifications.note.working.now": "{{done}} of {{total}} done. {{now}}",
  "notifications.note.working.count": "{{done}} of {{total}} steps done",
  "notifications.note.working.busy": "Working on it",
  "notifications.note.working.waits": "Waiting for you",
  "notifications.note.working.stop": "Stop",
  "notifications.note.testTitle": "Notifications work here",
  "notifications.note.test": "What your Bots have to tell you arrives like this.",
  "notifications.note.wantsToRun": "Wants to run “{{command}}”",
  "notifications.note.needsOk": "Needs your OK",
  "notifications.note.wantsScreen": "Wants to use its computer",
  "notifications.note.question": "Has a question for you",
  "notifications.note.loginFor": "Needs your login for {{site}}",
  "notifications.note.login": "Needs your login",
  "notifications.note.codeFor": "Needs a code for {{site}}",
  "notifications.note.code": "Needs a sign-in code",
  "notifications.note.secret": "Needs a secret from you",
  "notifications.note.password": "Needs your password",
  "notifications.note.routineNews": "Has a new result",
  "notifications.note.routineCut": "Ran out of steps before it was done",
  "notifications.note.routineCutWith": "Not finished: {{text}}",
  "notifications.note.couldNotRun": "Couldn’t run",
  "notifications.note.couldNotRunWhy": "Couldn’t run: {{reason}}",
  "notifications.note.decisionTitle": "{{bot}} needs your decision",
  "notifications.note.decision": "{{title}} · Recommends: {{option}}",
  "notifications.note.decisionHidden": "Waiting for your answer",
  "notifications.note.decisionReminderTitle": "{{bot}} still needs your decision",
  "notifications.note.decisionReminder": "{{title}} · Nothing happens without your answer",
  "notifications.note.decisionReminderSilence": "{{title}} · Without your answer soon: {{option}}",
  "notifications.note.decisionReminderHidden": "The time to answer is nearly over",
  "notifications.note.takeover": "Needs you on its computer: {{step}}",
  "notifications.note.takeoverHidden": "Needs you on its computer",
  "notifications.note.review": "Wants your review: {{title}}",
  "notifications.note.reviewHidden": "Wants your review",
  "call.incoming.notAsked": "I didn’t ask for this call",
  "notifications.note.called": "Called you: {{reason}}",
  "notifications.note.calledHidden": "Called you",
  "notifications.note.wantedToCall": "Wanted to call you: {{reason}}",
  "notifications.note.wantedToCallHidden": "Wanted to call you",
  "notifications.note.cardHidden": "Has a card for you",
  "notifications.note.cardQuiet": "Has got no further for {{count}} minutes: {{title}}",
  "notifications.note.cardQuietHidden": "Gets no further on a task",
  "notifications.note.reminder": "You asked to be reminded",
  "notifications.note.reminderHidden": "A message you wanted to come back to",
  "notifications.note.unsent": "Your message didn’t go out",
  "notifications.note.colleagues.asked": "{{name}} asks you for something",
  "notifications.note.colleagues.remind": "{{name}} still waits for your answer",
  "notifications.note.colleagues.closed": "Your colleagues’ answers are in",
  "notifications.note.colleagues.closedBody": "{{answered}} of {{people}} answered: {{title}}",
  "notifications.note.colleagues.hidden": "A colleague asks you for something",
  "notifications.note.colleagues.closedHidden": "See who answered",
  "chat.later.problem.gone": "You can no longer write in that chat.",
  "chat.later.problem.readers": "Other people read that chat now.",
  "chat.later.problem.paused": "The workspace was paused.",
  "chat.later.problem.budget": "The Bot had reached its budget.",
  "chat.later.problem.unreachable": "The Bot couldn’t be reached.",
  "chat.later.problem.missed": "Novogent was off at that time and for a day after it.",
  "chat.later.problem.refused": "The chat didn’t take the message.",
  "chat.later.problem.unknown": "The connection broke while it went.",
  "chat.later.problem.old": "The message is more than a day old.",
  "notifications.note.ruleTitle": "Working rules",
  "notifications.note.ruleHidden": "A rule changed",
  "notifications.note.rule.added": "New rule “{{title}}”",
  "notifications.note.rule.changed": "Changed the rule “{{title}}”",
  "notifications.note.rule.removed": "Removed the rule “{{title}}”",
  "notifications.note.rule.proposed": "Suggests a rule: “{{title}}”",
  "notifications.note.ruleAccept": "Accept",
  "notifications.note.ruleDecline": "Decline",
  "notifications.note.rulesWaiting": "{{count}} rules still wait for your answer",
  "notifications.note.ruleKeep": "Keep",
  "notifications.note.ruleUndo": "Undo",
  "notifications.note.ruleSettled.keep": "Your change to “{{title}}” stays.",
  "notifications.note.ruleSettled.undo": "Your change to “{{title}}” was undone.",
  "notifications.note.ruleSettled.edit": "“{{title}}” was edited after your change.",
  "notifications.note.ruleSettledHidden": "Your change to a rule was answered",
  "notifications.note.botLeft.title": "{{name}} was deleted",
  "notifications.note.botLeft.moved":
    "Work moved to {{to}}. Routines: {{count}}, open tasks: {{cards}}.",
  "notifications.note.botLeft.asked": "Work still depended on it. {{lead}} is sorting it out.",
  "notifications.note.botLeft.both":
    "Work moved to {{to}}. Routines: {{count}}, open tasks: {{cards}}. {{lead}} is sorting out the rest.",
  "notifications.note.couldNotCheck": "Couldn’t check {{source}}, so there may be something new",
  "notifications.note.couldNotCheckWeb": "Couldn’t check its source, so there may be something new",
  "notifications.note.pausedAfter": "Paused after {{count}} failures",
  "notifications.note.pausedAfterWhy": "Paused after {{count}} failures: {{reason}}",
  "notifications.note.repair.credit": "{{name}} is out of credit",
  "notifications.note.repair.key": "{{name}} doesn’t accept the key anymore",
  "notifications.note.repair.signIn": "{{name}} needs you to sign in again",
  "notifications.note.repair.model": "{{name}} doesn’t offer the chosen model",
  "notifications.note.repair.none": "The Bots have no AI account to work with",
  "notifications.note.repair.down": "{{name}} hasn’t answered for a day",
  "notifications.note.repair.ending": "The sign-in to {{name}} ends soon",
  "notifications.note.repair.endingBody": "Sign in again so that the Bots can go on",
  "notifications.note.plea.title": "{{name}} is stopped",
  "notifications.note.plea.everyBotTitle": "All work is paused",
  "notifications.note.plea.body": "{{who}} asks you to let it work again",
  "notifications.note.plea.everyBot": "{{who}} asks you to let the Bots work again",
  "notifications.note.plea.hidden": "Someone asks you to let work go on",
  "notifications.note.repair.waits": "Can’t run until then: {{names}}",
  "notifications.note.repair.waitsMore": "Can’t run until then: {{names}} and {{count}} more",
  "notifications.note.repair.covered": "A backup model does the work until then",
  "notifications.note.repair.hidden": "Open it to put it right",
  "notifications.note.companyBudget": "Company budget",
  "notifications.note.budgetWarned": "Spent {{spent}} of its {{limit}} budget this month",
  "notifications.note.budgetStopped": "Stopped: spent {{spent}} of its {{limit}} budget this month",
  "notifications.note.companyBudgetWarned":
    "The Bots spent {{spent}} of the {{limit}} budget this month",
  "notifications.note.companyBudgetStopped":
    "Every Bot stopped: the Bots spent {{spent}} of the {{limit}} budget this month",
  "notifications.note.budgetWarnedHidden": "Close to this month’s budget",
  "notifications.note.budgetStoppedHidden": "Stopped by this month’s budget",
  "notifications.note.planTitle": "{{name}} subscription",
  "notifications.note.planStopped":
    "{{left}}% left. The Bots on it stopped, to keep the rest for you",
  "notifications.note.planStoppedHidden": "The Bots on it stopped",
  "notifications.note.teamBudget": "{{name}}’s team budget",
  "notifications.note.teamBudgetWarned":
    "The team spent {{spent}} of its {{limit}} budget this month",
  "notifications.note.teamBudgetStopped":
    "The team stopped: it spent {{spent}} of its {{limit}} budget this month",
  "notifications.note.limitTitle": "Routines and tasks wait",
  "notifications.note.limitHidden": "A limit on work was reached",
  "notifications.note.limitStarts":
    "{{count}} starts without a person in 24 hours reached the limit. Chats go on.",
  "notifications.note.limitBot": "{{name}} reached the limit on its use. Chats go on.",
  "notifications.note.limitTeam": "A team reached the limit on its use. Chats go on.",
  "notifications.note.limitCompany": "The Bots reached the workspace’s limit on use. Chats go on.",
};

const t: NoteTranslate = (key, values = {}) =>
  ENGLISH[key].replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(values[name] ?? ""));

const reply = (text: string): NoteFact => ({ kind: "reply", botId: "ada", botName: "Ada", text });
const asking = (ask: Ask): NoteFact => ({ kind: "ask", botId: "ada", botName: "Ada", ask });
const shown = { hideContent: false };
const hidden = { hideContent: true };

test("a reply's note is the Bot's name and the first line it wrote, as plain words", () => {
  assert.deepEqual(noteText(reply("**Done.** I sent the [report](https://x.test)."), t, shown), {
    title: "Ada",
    body: "Done. I sent the report.",
  });
  assert.equal(firstLine("# Weekly numbers\n\nSales went up."), "Weekly numbers");
  assert.equal(firstLine("- [x] Booked the room\n- Sent invites"), "Booked the room");
  assert.equal(firstLine("> Quoted `code` here"), "Quoted code here");
});

test("a colleague's request names who asks and for what, unless content is hidden", () => {
  const fact: NoteFact = {
    kind: "colleagues",
    botId: "",
    botName: "",
    forUser: "mert",
    id: "r1",
    title: "Sales figures for November",
    event: "asked",
    who: "Deniz",
  };
  assert.deepEqual(noteText(fact, t, shown), {
    title: "Deniz asks you for something",
    body: "Sales figures for November",
  });
  assert.equal(noteText(fact, t, hidden)?.body, "A colleague asks you for something");
  assert.equal(
    noteText({ ...fact, event: "closed", people: 3, answered: 2 }, t, shown)?.body,
    "2 of 3 answered: Sales figures for November",
  );
});

test("a lost sign-in names what waits for it, and hidden content leaves the names out", () => {
  const fact: NoteFact = {
    kind: "repair",
    botId: "ada",
    botName: "",
    forOwner: true,
    repairId: "connection:ada:gmail",
    about: "connection",
    cause: "signIn",
    name: "gmail",
    covered: false,
    waits: ["Morning brief", "Follow-ups"],
  };
  assert.deepEqual(noteText(fact, t, shown), {
    title: "Gmail needs you to sign in again",
    body: "Can’t run until then: Morning brief, Follow-ups",
  });
  assert.equal(noteText(fact, t, hidden)?.body, "Open it to put it right");
});

test("code blocks, rules and table borders say nothing, so the first words after them are used", () => {
  assert.equal(firstLine("```js\nconsole.log(1)\n```\n\nIt ran."), "It ran.");
  assert.equal(firstLine("---\n\nAfter the rule"), "After the rule");
  assert.equal(firstLine("| Name | Total |\n| --- | --- |\n| A | 3 |"), "Name Total");
});

test("a long line is cut to 140 characters ending in an ellipsis", () => {
  const long = "word ".repeat(60).trim();
  const line = firstLine(long);
  assert.ok(line.length <= NOTE_BODY_MAX);
  assert.ok(line.endsWith("…"));
  assert.equal(clip("short"), "short");
});

test("a reply with no words says Finished; hidden content says only that a reply came", () => {
  assert.equal(noteText(reply(""), t, shown)?.body, "Finished");
  assert.equal(noteText(reply("```\nonly code\n```"), t, shown)?.body, "Finished");
  assert.deepEqual(noteText(reply("Secret plans"), t, hidden), {
    title: "Ada",
    body: "Sent a reply",
  });
});

test("a call nobody took says why, both sentences ended, and nothing of them where content is hidden", () => {
  const call: NoteFact = {
    kind: "call",
    botId: "ada",
    botName: "Ada",
    forUser: "user-1",
    text: "The invoice is due at five",
    ifWaits: "The order is cancelled tonight.",
    asked: false,
    rang: true,
  };
  assert.deepEqual(noteText(call, t, shown), {
    title: "Ada",
    body: "Called you: The invoice is due at five. The order is cancelled tonight.",
  });
  assert.equal(noteText(call, t, hidden)?.body, "Called you");
  assert.equal(noteText({ ...call, rang: false }, t, hidden)?.body, "Wanted to call you");
  const asked = { ...call, ifWaits: null, asked: true };
  assert.deepEqual(noteText(asked, t, hidden)?.actions, [
    { id: "notAsked", label: "I didn’t ask for this call" },
  ]);
  assert.equal(noteText({ ...asked, rang: false }, t, shown)?.actions, undefined);
});

test("a failed reply says why, and only that it failed where content is hidden", () => {
  const failed: NoteFact = {
    kind: "replyFailed",
    botId: "ada",
    botName: "Ada",
    reason: "Out of credit",
  };
  assert.equal(noteText(failed, t, shown)?.body, "Couldn’t finish its reply: Out of credit");
  assert.equal(noteText(failed, t, hidden)?.body, "Couldn’t finish its reply");
});

test("a long reply says how far its plan is, and only the counts where content is hidden", () => {
  const working: NoteFact = {
    kind: "working",
    botId: "ada",
    botName: "Ada",
    done: 3,
    total: 5,
    step: "Writing the summary",
    waiting: false,
  };
  const bodies = (fact: NoteFact) => [
    noteText(fact, t, shown)?.body,
    noteText(fact, t, hidden)?.body,
  ];
  assert.deepEqual(bodies(working), ["3 of 5 done. Writing the summary", "3 of 5 steps done"]);
  assert.deepEqual(bodies({ ...working, waiting: true }), [
    "3 of 5 done. Waiting for you",
    "3 of 5 done. Waiting for you",
  ]);
  assert.deepEqual(bodies({ ...working, done: 0, total: 0, step: null }), [
    "Working on it",
    "Working on it",
  ]);
});

test("a reply in a group names the Bot and the group", () => {
  const fact: NoteFact = {
    kind: "groupReply",
    botId: "ada",
    botName: "Ada",
    group: "Launch",
    room: { id: "g-1", botIds: ["ada"], createdAt: 1 },
    text: "Done.",
  };
  assert.deepEqual(noteText(fact, t, shown), { title: "Ada in Launch", body: "Done." });
  assert.equal(noteText(fact, t, hidden)?.body, "Sent a reply");
});

test("a step that waits in a group names the Bot, the group and the command, unless content is hidden", () => {
  const fact: NoteFact = {
    kind: "groupAsk",
    botId: "ada",
    botName: "Ada",
    group: "Launch",
    room: { id: "g-1", botIds: ["ada"], createdAt: 1 },
    ask: {
      kind: "approval",
      id: "a1",
      choices: ["once", "deny"],
      target: "command",
      command: "ls",
    },
  };
  assert.deepEqual(noteText(fact, t, shown), {
    title: "Ada in Launch",
    body: "Wants to run “ls”",
  });
  assert.equal(noteText(fact, t, hidden)?.body, "Needs your OK");
});

test("a note of being named says who, where and what, and only that it happened where content is hidden", () => {
  const fact: NoteFact = {
    kind: "named",
    botId: "",
    botName: "",
    forUser: "u-1",
    who: "Deniz",
    group: "Launch",
    room: { id: "g-1", botIds: ["ada"], createdAt: 1 },
    at: "user:1",
    text: "@Ayla look at this",
  };
  assert.deepEqual(noteText(fact, t, shown), {
    title: "Deniz named you in Launch",
    body: "@Ayla look at this",
  });
  assert.equal(noteText(fact, t, hidden)?.body, "Somebody named you in a group");
});

test("asks say what the Bot waits for", () => {
  const command: Ask = {
    kind: "approval",
    id: "a1",
    choices: ["once", "deny"],
    target: "command",
    command: "rm -rf build",
  };
  assert.equal(askLine(command, t, false), "Wants to run “rm -rf build”");
  assert.equal(
    askLine(
      { kind: "approval", id: "a2", choices: ["once"], target: "network", host: "x.test" },
      t,
      false,
    ),
    "Needs your OK",
  );
  const screen: Ask = {
    kind: "approval",
    id: "a3",
    choices: ["once", "deny"],
    target: "screen",
    command: "click at (720, 877)",
  };
  assert.equal(askLine(screen, t, false), "Wants to use its computer");
  assert.equal(askLine(screen, t, true), "Needs your OK");
  const question: Ask = {
    kind: "question",
    id: "q1",
    questions: [{ id: "1", text: "Which  day\nworks?", choices: [], multiple: false }],
  };
  assert.equal(askLine(question, t, false), "Which day works?");
  assert.equal(askLine({ ...question, questions: [] }, t, false), "Has a question for you");
  assert.equal(
    askLine(
      { kind: "login", id: "l1", site: "example.com", origin: "https://example.com" },
      t,
      false,
    ),
    "Needs your login for example.com",
  );
  assert.equal(askLine({ kind: "code", id: "c1" }, t, false), "Needs a sign-in code");
  assert.equal(
    askLine({ kind: "password", id: "p1", purpose: "sudo" }, t, false),
    "Needs your password",
  );
});

test("a long or many-line command is cut inside the quotes, so they still close", () => {
  const ask: Ask = {
    kind: "approval",
    id: "a1",
    choices: ["once"],
    target: "command",
    command: `${"x".repeat(300)}\nsecond line`,
  };
  const line = askLine(ask, t, false);
  assert.ok(line.length <= NOTE_BODY_MAX, `${line.length} characters`);
  assert.ok(line.endsWith("…”"));
  const script = askLine({ ...ask, command: "npm test\nnpm run build" }, t, false);
  assert.equal(script, "Wants to run “npm test…”");
});

test("hidden content keeps what kind of thing the Bot waits for, never its details", () => {
  const login: Ask = {
    kind: "login",
    id: "l1",
    site: "bank.example",
    origin: "https://bank.example",
  };
  assert.equal(askLine(login, t, true), "Needs your login");
  assert.equal(
    askLine(
      { kind: "approval", id: "a", choices: ["once"], target: "command", command: "ls" },
      t,
      true,
    ),
    "Needs your OK",
  );
  assert.equal(noteText(asking(login), t, hidden)?.title, "Ada");
});

test("a routine's note carries the routine's name; a result with no words says nothing", () => {
  const found: NoteFact = {
    kind: "routine",
    botId: "ada",
    botName: "Ada",
    routineId: "r1",
    routine: "Morning brief",
    text: "Three meetings today.",
  };
  assert.deepEqual(noteText(found, t, shown), {
    title: "Morning brief",
    body: "Three meetings today.",
  });
  assert.equal(noteText({ ...found, text: "   " }, t, shown), null);
  assert.equal(noteText(found, t, hidden)?.body, "Has a new result");
  const cut: NoteFact = { ...found, cut: true };
  assert.equal(noteText(cut, t, shown)?.body, "Not finished: Three meetings today.");
  assert.equal(noteText(cut, t, hidden)?.body, "Ran out of steps before it was done");
  const named = noteText({ ...found, routine: "Check ".repeat(30) }, t, shown);
  assert.ok((named?.title.length ?? 0) <= NOTE_TITLE_MAX);
});

test("a failing routine says it couldn't run, and why unless content is hidden", () => {
  const failed: NoteFact = {
    kind: "routineFailed",
    botId: "ada",
    botName: "Ada",
    routineId: "r1",
    routine: "Morning brief",
    reason: "The model's limit was reached",
  };
  assert.equal(noteText(failed, t, shown)?.body, "Couldn’t run: The model's limit was reached");
  assert.equal(noteText({ ...failed, reason: "" }, t, shown)?.body, "Couldn’t run");
  assert.equal(noteText(failed, t, hidden)?.body, "Couldn’t run");
});

test("a decision's note names the Bot, the question and its recommendation, with answer buttons", () => {
  const fact: NoteFact = {
    kind: "decision",
    botId: "ada",
    botName: "Ada",
    decisionId: "d1",
    title: "Renew the hosting plan?",
    recommendation: "Renew for a year",
    actions: [
      { id: "1", label: "Renew for a year" },
      { id: "2", label: "Move to a cheaper host" },
    ],
  };
  assert.deepEqual(noteText(fact, t, shown), {
    title: "Ada needs your decision",
    body: "Renew the hosting plan? · Recommends: Renew for a year",
    actions: [
      { id: "1", label: "Renew for a year" },
      { id: "2", label: "Move to a cheaper host" },
    ],
  });
  // The options are the decision's content: hidden content offers no buttons that would show them.
  assert.deepEqual(noteText(fact, t, hidden), {
    title: "Ada needs your decision",
    body: "Waiting for your answer",
  });
  const reminded = (silence: string | null) => ({ ...fact, reminder: { silence } });
  assert.equal(
    noteText(reminded(null), t, shown)?.body,
    "Renew the hosting plan? · Nothing happens without your answer",
  );
  assert.equal(
    noteText(reminded("Move to a cheaper host"), t, shown)?.body,
    "Renew the hosting plan? · Without your answer soon: Move to a cheaper host",
  );
  assert.deepEqual(noteText(reminded("Move to a cheaper host"), t, hidden), {
    title: "Ada still needs your decision",
    body: "The time to answer is nearly over",
  });
});

test("a takeover request's note names the Bot and the step, and hidden content only the need", () => {
  const fact: NoteFact = {
    kind: "takeover",
    botId: "ada",
    botName: "Ada",
    decisionId: "d1",
    step: "Sign in to the\nnotes site",
  };
  assert.deepEqual(noteText(fact, t, shown), {
    title: "Ada",
    body: "Needs you on its computer: Sign in to the notes site",
  });
  assert.deepEqual(noteText(fact, t, hidden), {
    title: "Ada",
    body: "Needs you on its computer",
  });
});

test("a review's note names the Bot and what it wants reviewed, and hidden content only the ask", () => {
  const fact: NoteFact = {
    kind: "review",
    botId: "ada",
    botName: "Ada",
    decisionId: "d2",
    title: "Three subject\nlines",
  };
  assert.deepEqual(noteText(fact, t, shown), {
    title: "Ada",
    body: "Wants your review: Three subject lines",
  });
  assert.deepEqual(noteText(fact, t, hidden), { title: "Ada", body: "Wants your review" });
});

test("a card's note names the Bot and the card's title, and hidden content only that there is one", () => {
  const fact: NoteFact = {
    kind: "card",
    botId: "ada",
    botName: "Ada",
    cardId: "c1",
    card: "deadline",
    title: "File the VAT\nreturn",
  };
  assert.deepEqual(noteText(fact, t, shown), { title: "Ada", body: "File the VAT return" });
  assert.deepEqual(noteText(fact, t, hidden), { title: "Ada", body: "Has a card for you" });
});

test("a budget's note names the Bot, the team or the company and the amounts in the device's language", () => {
  const stopped: NoteFact = {
    kind: "budget",
    botId: "ada",
    botName: "Ada",
    team: "",
    teamName: "",
    event: "stopped",
    spentCents: 1_025,
    limitCents: 1_000,
    plan: null,
  };
  const plan: NoteFact = {
    ...stopped,
    botId: "",
    botName: "",
    spentCents: 0,
    limitCents: 0,
    plan: { name: "ChatGPT", left: 9 },
  };
  assert.deepEqual(noteText(plan, t, shown), {
    title: "ChatGPT subscription",
    body: "9% left. The Bots on it stopped, to keep the rest for you",
  });
  const waits: NoteFact = {
    ...stopped,
    event: "waits",
    limit: { of: "day", used: 9, allowed: 8 },
  };
  assert.deepEqual(noteText(waits, t, shown), {
    title: "Routines and tasks wait",
    body: "Ada reached the limit on its use. Chats go on.",
  });
  assert.deepEqual(noteText(stopped, t, shown), {
    title: "Ada",
    body: "Stopped: spent $10.25 of its $10.00 budget this month",
  });
  assert.deepEqual(noteText(stopped, t, hidden), {
    title: "Ada",
    body: "Stopped by this month’s budget",
  });
  const warned: NoteFact = { ...stopped, botId: "", botName: "", event: "warned", spentCents: 812 };
  assert.deepEqual(noteText(warned, t, { hideContent: false, language: "tr" }), {
    title: "Company budget",
    body: "The Bots spent $8,12 of the $10,00 budget this month",
  });
  const team: NoteFact = {
    ...stopped,
    botId: "",
    botName: "",
    team: "person:u1",
    teamName: "Deniz",
  };
  assert.deepEqual(noteText(team, t, shown), {
    title: "Deniz’s team budget",
    body: "The team stopped: it spent $10.25 of its $10.00 budget this month",
  });
});

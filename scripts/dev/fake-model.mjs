#!/usr/bin/env node
// A tiny OpenAI-compatible chat-completions server for development and contract tests.
// It never calls a real model: by default it echoes the person's message as "Fake reply: <text>",
// and a reply redirected mid-stream answers the correction the same way. A turn said on a call
// carries Hermes's live-call note, and its echo opens with "[live spoken conversation]".
//
// A message that contains "[[scenario: <name>]]" plays a scripted turn instead, so specs can reach
// every part of a chat with the development Hermes. Each scenario is a list of moves; the server
// is stateless and finds its place from the tool calls it already made after the person's message.
//
//   steps      a file read that fails, a file write, a file search and a safe command, then Markdown
//   where      a command that says whether it runs in a container or on the host, then repeats it
//   plan       a three-item plan ticked off over three todo_list calls, then a reply
//   helpers    two helpers sent off with delegate_task, then a reply
//   helpers-mixed  three helpers: one finds something, one is refused by the model, and one sends
//              two helpers of its own where Hermes lets it (delegation.max_spawn_depth 2)
//   approval   a recursive delete inside the workspace, which Hermes stops for a person to allow
//   question   one clarify question with choices; the reply repeats the answer
//   questions  one clarify form with a single choice, a multiple choice and a free-text question
//   thinking   reasoning streamed before the reply
//   long       a long Markdown reply streamed word by word over about 15 s
//   forms      a reply with a footnote, a warning callout, a Mermaid pie chart and a folded part
//   widgets    a reply of widget cards, with a goal's live card after the scenario
//              ("[[scenario: widgets goal-…]]") and one line that cannot show
//   showcase   one reply with every form the chat draws, then the files of the folder after the
//              scenario ("[[scenario: showcase /abs/folder]]"): its HTML page as a widget, the rest
//              handed over
//   work       a command that runs for about 8 s, then a reply that repeats what the person said
//              meanwhile (a message steered into the turn reaches the model after the command)
//   image      looks at the image named after the scenario ("[[scenario: image /abs/path.png]]")
//   fail       the request is refused (400), which Hermes reports as a failed turn
//   background a command started in the background that outlives the turn by about 8 s, then exits
//   deliver    hands over the files named after the scenario ("[[scenario: deliver /abs/a.png
//              /abs/b.csv]]"): a picture as a MEDIA line, any other file as a bare path
//   routine    sets up a routine named after the scenario for Monday mornings, then replies
//   routine-soon  sets up a routine named after the scenario that runs every 15 minutes, the
//              shortest a Bot may set, whose results the Bot reviews in its chat
//   set-up     as a Bot made by chat, becomes the Bot after the scenario ("[[scenario: set-up
//              Scout|Watches the news|quill]]": name, title, a word its instructions hold) with
//              set_up_bot, sets up a routine "<name> digest", then says it is ready
//   recall     answers with the line of its instructions (SOUL, memory, skills), of the notes
//              Novogent's plugin keeps in the conversation, of the memory recalled for the turn or
//              of a group's notes that holds the word after the scenario ("[[scenario: recall colour]]"), proving what
//              Hermes gave it
//   earlier    answers with the line of an earlier message of a person's in the chat that holds the
//              words after the scenario ("[[scenario: earlier harbour]]"), proving that the turn got
//              the chat's history
//   tools      says whether the tool named after the scenario is offered to the turn directly, or
//              listed behind Hermes's tool search with its catalog line ("[[scenario: tools
//              terminal]]"), proving which tool families Hermes gave it and how
//   learn      writes down the skill named after the scenario with skill_manage ("[[scenario: learn
//              cover-check]]"), so Hermes's skill ledger records the Bot's change
//   message    writes to the Bot after the scenario with Hermes's message_agent
//              ("[[scenario: message bora|Any news?]]") and repeats what the tool answered
//   ask        asks the Bot after the scenario with the plugin's ask_teammate
//              ("[[scenario: ask bora|Any news?]]") and repeats what the tool answered
//   call       calls the tool after the scenario with the JSON after it ("[[scenario: call
//              session_search|{"query":"news"}]]") and repeats what the tool answered
//   again      searches for the same file as many times as the number after the scenario
//              ("[[scenario: again 7]]"), so Hermes refuses the repeats, then says it stopped
//   edit       reads, then rewrites the file named after the scenario ("[[scenario: edit
//              notes/a.md]]"), so Hermes snapshots its folder first, and says it is done
//   voice-note says the words after the scenario with text_to_speech ("[[scenario: voice-note
//              Good morning]]") and hands the recording over as a MEDIA line, as a voice note
//   assign     as a group's lead, hands the message to the handles after the scenario
//              ("[[scenario: assign bora]]"); a member who takes it says "I take it from here."
//   talk       in a group, the two handles after the scenario settle something between them in four
//              replies ("[[scenario: talk ada bora]]") and every other member passes
//   decide     records the decision after the scenario with the company plugin's record_decision
//              ("[[scenario: decide Chose the cheaper host]]") and repeats what the tool answered
//   escalate   brings the decision after the scenario to a person with the company plugin's
//              escalate ("[[scenario: escalate Renew the plan?|5|card-id]]": the question, the
//              minutes until its silence default, and the Kanban card it parks); the options are
//              "Renew for a year" (recommended) and "Move to a cheaper host" (the silence default),
//              or the ones a fourth part names ("…|card-id|Yes;No|why|what waiting costs": the
//              first recommended, the last the silence default), with the detail and cost after,
//              and the money it spends last ("…|cost|4500 TRY 2 weeks": the sum, its currency
//              code and a note). A question with a sum is about spending, so silence settles
//              nothing there; any other says it is about nothing on the closed list.
//              "escalate-incomplete" leaves the silence default out, which Novogent refuses
//   metric     records a goal's value with the company plugin's report_metric
//              ("[[scenario: metric goal-id|4200|finance/revenue.md]]") and repeats the answer
//   hand-off   hands work to another Bot with the company plugin's assign_work
//              ("[[scenario: hand-off bora|Write the pages|proj-id]]": the Bot, the card's title,
//              and a project or goal id, by its prefix) and repeats what the tool answered
//   block      blocks a Kanban card on a person with Hermes's kanban_block
//              ("[[scenario: block card-id|Which cover?]]": the card and what the Bot needs) and
//              repeats what the tool answered; the Bot needs the kanban toolset
//   send       sends the message after the scenario to an A2A peer with Hermes's a2a_call
//              ("[[scenario: send partner|Our quote is $1,200.]]": a peer the Bot's config names)
//              and repeats what the tool answered, a held draft's notice included; the turn that
//              says a person sent the draft makes the same call again
//   connect    installs this server's notes connection under the name after the scenario with
//              manage_connections ("[[scenario: connect novogent-notes]]"): its loopback address,
//              and a bearer header that names the key MCP_<NAME>_API_KEY; the card Hermes shows asks
//              the person for that key, and the turn repeats what the tool answered
//   takeover   asks a person to take its computer over for the step after the scenario with
//              Novogent's plugin tool ask_to_take_over ("[[scenario: takeover Sign in to the notes
//              site]]") and repeats what the tool answered; the turn that says a person handed the
//              computer back answers that it carries on, naming the step
//   review     asks people to review three subject lines with Novogent's plugin tool ask_review
//              ("[[scenario: review <title>]]") and repeats what the tool answered
//   card       raises a card on the Hub with Novogent's plugin tool raise_card ("[[scenario: card
//              deadline|File the VAT return|2026-12-31T17:00:00+03:00]]": the kind, the title and,
//              for a deadline, when it falls due; a fourth part is a reply the card offers, with why
//              and a source beside it) and repeats what the tool answered
//   keep       writes the Bot's directory entry with Novogent's plugin tool update_directory
//              ("[[scenario: keep The price list|The supplier contacts]]": one thing per part; with
//              nothing after it the entry is cleared) and repeats what the tool answered
//   action     runs the Novogent action after the scenario with the plugin's run_novogent_action
//              ("[[scenario: action company.setAppearance|{"hue":40,"colour":null}]]": the action
//              and its input as JSON) and repeats what the tool answered
//   secret     asks a person for a secret with the plugin's request_secret ("[[scenario: secret
//              passwords.addKey|{"botId":"bora","name":"NOTES_KEY"}|value|Notes key]]": the
//              action, the rest of its input as JSON, the secret field and its label) and repeats
//              what the tool answered; the turn that says how the person's answer went repeats it
//   scan       asks a person to scan a code with the plugin's request_scan ("[[scenario: scan
//              messaging.whatsAppStart|{"botId":"bora","mode":"spare"}]]": the action and its input
//              as JSON) and repeats what the tool answered; the turn that says how the link ended
//              repeats it
//   settings   offers settings with the plugin's offer_settings ("[[scenario: settings
//              [{"setting":"advice","value":"always"}]]]": the settings as JSON) and repeats what the
//              tool answered; the turn that says what the person chose repeats it
//   remember   writes the text after the scenario to memory with Hermes's memory tool
//   page       sends the person to the app page after the scenario ("[[scenario: page
//              /company/usage]]"): a link inside a sentence, then the same link on its own line
//   react      reacts to the person's message with the emoji whose Emojibase hexcode follows the
//              scenario ("[[scenario: react 1F44D]]") through the plugin's react_with_emoji, and
//              repeats what the tool answered; "hold" after the hexcode holds before the answer
//   check-page writes a page wider than a phone's card to the file after the scenario
//              ("[[scenario: check-page novogent-scratch/wide.html]]"), checks the reply that shows
//              it with the plugin's check_reply and repeats what the tool answered
//   reacted    repeats the notes of the person's reactions that came with the message, or says
//              there were none
//
// A Kanban worker's turn ("work kanban task <id>", as Hermes's dispatcher opens it) reads the card,
// works for about 4 s and completes it with a summary naming its title. "[[hold]]" in the title keeps
// it working for a minute, one short step after another; "[[asks bora|Is it free?]]" makes it ask that
// Bot first with ask_teammate.
// A turn that carries Novogent's weekly or nightly review instruction plays that review: the
// nightly one writes the skill check-covers-first with skill_manage, and each publishes its report
// with the company plugin's publish_report. The morning brief's instruction raises the brief and a
// follow-up with raise_card.
//
// "hold" after the name ("[[scenario: plan hold]]"), or after its argument, keeps the turn running
// at the scenario's hold point for up to 90 s, or until Hermes gives up on the request (a stop), so
// a spec can look at a live turn. A helper's own turn reads "[[helper]]" or "[[helper hold]]" in
// its goal.
// Requests without tools (titles, summaries, the approval guardian) get a short plain answer.
// The lookout's side questions get fixed answers: its check a heads-up note about an overwritten
// draft with its titled explanation, and a rewrite of that explanation shorter when asked more
// plainly and longer when asked for more detail.
// No scenario reaches the network: every tool it calls works on the development workspace, and
// send reaches only the peer a spec configures, a stand-in on loopback.
// The server also answers as a small MCP server on loopback, "Novogent notes", the one the connect
// scenario installs: MCP over HTTP at /mcp, which refuses a call without a bearer key and lists the
// SHA-256 of each key it was sent at GET /mcp/seen, never a key.
// Usage: node scripts/dev/fake-model.mjs [port] [--idle-exit <seconds>]   (default 5734)
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? process.env.FAKE_MODEL_PORT ?? 5734);
// The smoke stack passes `--idle-exit` and leaves this process running after its run: the
// development gateway outlives the run, and a model list it fails to fetch while nothing listens
// here stays cached for five minutes without prices, so every turn then costs nothing.
const idleFlag = process.argv.indexOf("--idle-exit");
const IDLE_MS = idleFlag > 0 ? Number(process.argv[idleFlag + 1]) * 1000 : 0;
// Lets the stack tell a copy left running from older code, which it replaces.
const SOURCE = createHash("sha256")
  .update(readFileSync(new URL(import.meta.url)))
  .digest("hex")
  .slice(0, 16);
const MODEL = "novogent-fake-1";
const HOLD_MS = 90_000;

// The first lines of the lookout's side questions (`packages/api/src/lookout/prompts.ts`).
const LOOKOUT_CHECK = "[Novogent lookout check]";
const LOOKOUT_EXPLAIN = "[Novogent lookout explanation]";
/** The first line of the question for a next message (`packages/api/src/suggestions/prompt.ts`). */
const NEXT_MESSAGE = "[Novogent next message]";
const LOOKOUT_NOTE =
  "learn: The Bot saved the new draft over the old file, so the earlier version is gone.\ntag: heads_up\nexplain:\n**The earlier draft was replaced**\nThe Bot wrote the new draft into the same file the old one was in, so opening that file now shows only the new text. If you still need the old wording, **ask the Bot to restore the earlier version** before more changes go in.";
const LOOKOUT_EXPLANATIONS = {
  simpler:
    "**The old draft is gone**\nThe new draft took the old one's place. If you want the old one back, ask the Bot now.",
  detail:
    "**The draft file was written over**\nThe Bot saved the new draft with the same name as the old one, `notes/draft.md`, so the file now holds only the new text. The folder keeps a copy from before the Bot's change, which it can bring back. That copy goes once the next change is saved, so **ask the Bot to restore it now** if the old wording matters.",
};

const textOf = (content) =>
  typeof content === "string"
    ? content
    : Array.isArray(content)
      ? content.map((part) => (typeof part?.text === "string" ? part.text : "")).join(" ")
      : "";

/** A person's message reaches the model as "[Name] text"; the fake model answers the text. */
const withoutLabel = (text) => text.replace(/^\[[^[\]|\r\n]{1,200}\] /, "");

/** Hermes's note on a turn a person said on a call (`speech/voice/live_policy.py`). */
const LIVE_CALL_NOTE = /\bdelegation from a live spoken conversation\b/;

/** Hermes's marker on a steered message it delivers where the message arrived. */
const OUT_OF_BAND = /^\[OUT-OF-BAND USER MESSAGE\b/;

function lastUserIndex(messages) {
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i]?.role === "user") return i;
  return -1;
}

const MARKDOWN = [
  "Here is what I found.",
  "",
  "## Summary",
  "",
  "- The **workspace** has no `notes/plan.md` yet.",
  "- One search matched, and the command answered `ready`.",
  "",
  "| Step | Result |",
  "| --- | --- |",
  "| Read the plan | Not found |",
  "| Search files | 1 match |",
  "",
  "```bash",
  "echo ready",
  "```",
  "",
  "More on [the Novogent docs](https://example.com/novogent).",
].join("\n");

const FORMS = [
  "Revenue rose in March[^q1].",
  "",
  "> [!WARNING]",
  "> The rent is due on Friday.",
  "",
  "```mermaid",
  "pie title Spend by team",
  '    "Sales" : 40',
  '    "Support" : 25',
  '    "Research" : 35',
  "```",
  "",
  "<details>",
  "<summary>How I counted</summary>",
  "",
  "Each invoice once, by the month it was paid.",
  "</details>",
  "",
  "[^q1]: The [Q1 report](https://example.com/q1), page 4.",
].join("\n");

/** A reply of widget cards, a goal's live card when `goal` names one, and a line that cannot show. */
function widgets(goal) {
  return [
    "December so far:",
    "",
    '::metric{label="Revenue" value="21430" unit="USD" delta="+3.5%" trend="18200 19100 18800 20400 21430" note="December so far" tone="blue"}',
    '::metric{label="Model spend" value="548.5" unit="USD" delta="+12%" good="down" trend="390 420 470 548.5"}',
    '::metric{label="Matched" value="38"}',
    '::metric{label="Open" value="4"}',
    '::metric{label="Unpaid" value="6820" unit="TRY"}',
    '::progress{label="New shops" value="16" target="24" unit="shops" shape="ring" tone="green"}',
    '::progress{label="Support replies within an hour" value="87" target="100" unit="%"}',
    '::breakdown{label="Spend by kind" unit="USD" items="Models: 412; Tools: 96.5; Hosting: 40"}',
    '::ranking{label="Tasks done this week" items="ada: 14; bora: 9; Clerk: 4; Scout: 2"}',
    '::event{title="Meet the auditor" start="2031-06-17T15:00+03:00" end="2031-06-17T16:30+03:00" place="Harbour Street 4" remind="30"}',
    "::budget{}",
    ...(goal ? [`::goal{id="${goal}"}`] : []),
    "",
    "And one card that cannot show:",
    "",
    '::metric{label="Churn" value="low"}',
  ].join("\n");
}

/** Every form a reply can take, to look at in one place; `folder`'s files close it. */
function showcase(folder) {
  const files = folder
    ? readdirSync(folder)
        .filter((name) => !name.startsWith("."))
        .sort()
    : [];
  const page = files.find((name) => /\.html?$/i.test(name));
  return [
    "## Every form a reply can take",
    "",
    "A paragraph with **bold**, *italic*, ~~struck~~ and `inline code`, a [site](https://example.com) and a page of the app inline: [Model settings](/settings/models).",
    "",
    "### Widget cards",
    "",
    widgets(null),
    "",
    "### Lists",
    "",
    "- A bullet",
    "  - A nested bullet",
    "- Another bullet",
    "",
    "1. First step",
    "2. Second step",
    "",
    "- [x] A finished task",
    "- [ ] An open task",
    "",
    "### Quote and callouts",
    "",
    "> A plain quote stays a quote.",
    "",
    "> [!NOTE]",
    "> Background worth knowing.",
    "",
    "> [!TIP]",
    "> A shorter way to do it.",
    "",
    "> [!IMPORTANT]",
    "> What the person must act on.",
    "",
    "> [!WARNING]",
    "> A risk to check first.",
    "",
    "> [!CAUTION]",
    "> A step that cannot be undone.",
    "",
    "### Table",
    "",
    "| Courier | Price | Days |",
    "| :-- | --: | :-: |",
    "| North Post | 45 | 2 |",
    "| Swift | 52 | 1 |",
    "| City Cargo | 38 | 4 |",
    "",
    "### Maths",
    "",
    "Inline, the margin is $m = \\frac{p - c}{p}$; on lines of its own:",
    "",
    "$$",
    "\\sum_{i=1}^{n} x_i = x_1 + x_2 + \\dots + x_n",
    "$$",
    "",
    "### Charts and diagrams",
    "",
    "```mermaid",
    "xychart",
    '  title "Sales by month"',
    "  x-axis [Jan, Feb, Mar, Apr, May, Jun]",
    '  y-axis "Sales" 0 --> 8000',
    "  bar [4200, 3900, 5100, 6100, 5800, 7300]",
    "  line [4200, 3900, 5100, 6100, 5800, 7300]",
    "```",
    "",
    "```mermaid",
    "pie title Spend by team",
    '  "Sales" : 40',
    '  "Support" : 25',
    '  "Research" : 20',
    '  "Marketing" : 15',
    "```",
    "",
    "```mermaid",
    "flowchart LR",
    "  A[Order] --> B{In stock?}",
    "  B -- Yes --> C[Ship]",
    "  B -- No --> D[Restock]",
    "  D --> C",
    "```",
    "",
    "```mermaid",
    "sequenceDiagram",
    "  Customer->>Shop: Places an order",
    "  Shop->>Courier: Books a pickup",
    "  Courier-->>Customer: Delivers",
    "```",
    "",
    "### Code",
    "",
    "```ts",
    "const margin = (price: number, cost: number) => (price - cost) / price;",
    "```",
    "",
    "### Folds and footnotes",
    "",
    "<details><summary>How I counted the sales</summary>",
    "",
    "Each invoice once, by the month it was paid, with refunds taken out.",
    "",
    "</details>",
    "",
    "<details open><summary>A fold that starts open</summary>",
    "",
    "Shown open from the start.",
    "",
    "</details>",
    "",
    "Sales rose 26% in June[^june], the best month since the shop opened[^since].",
    "",
    "---",
    "",
    "### A page as a card",
    "",
    "[Goals](/company/goals)",
    "",
    "### What shows other than written",
    "",
    "<b>Raw HTML</b> stays text, and a picture by its address stays a link: ![Logo](https://example.com/logo.png)",
    ...(page ? ["", "### A live widget", "", `::preview{file="${folder}/${page}"}`] : []),
    ...(files.length > (page ? 1 : 0)
      ? [
          "",
          "### Files handed over",
          "",
          ...files.filter((name) => name !== page).map((name) => `MEDIA:${folder}/${name}`),
        ]
      : []),
    "",
    "[^june]: The [June report](https://example.com/june), page 2.",
    "[^since]: Compared with every month since March 2024.",
  ].join("\n");
}

function longReply() {
  const paragraph =
    "This paragraph is part of a long reply that the fake model streams one word at a time, so " +
    "a person can stop it, steer it with another message or scroll away from the end while it is " +
    "still being written.";
  return [
    "# A long reply",
    ...Array.from({ length: 8 }, (_, i) => `${i + 1}. ${paragraph}`),
    "",
    "That is the end of the long reply.",
  ].join("\n\n");
}

const plan = (statuses) => ({
  todos: [
    { id: "1", content: "Read the brief", status: statuses[0] },
    { id: "2", content: "Draft the outline", status: statuses[1] },
    { id: "3", content: "Write the summary", status: statuses[2] },
  ],
});

/**
 * The moves of each scenario. A move is a tool call ({ tool, args }) or the final answer
 * ({ text, reasoning?, pace? }); `hold` marks where "hold" pauses before answering.
 */
function scenario(
  name,
  arg,
  answers,
  hold,
  steered,
  system,
  lastUser,
  results = [],
  offered = { direct: [], listed: new Map() },
) {
  switch (name) {
    case "assign":
      // Hermes asks a room's lead who takes a message that names nobody, quoting the message.
      return lastUser.includes("You are the lead of this room.")
        ? [{ text: JSON.stringify({ assign: (arg ?? "").split(/\s+/).filter(Boolean) }) }]
        : [{ text: "I take it from here." }];
    case "talk": {
      const [first, second] = (arg ?? "").split(/\s+/);
      const self = /You are @(\S+?),/.exec(lastUser)?.[1];
      // Only the newest lines reach a member, so each reply but the last names the scenario again.
      const go = `[[scenario: talk ${first} ${second}]]`;
      if (self === first)
        return [
          {
            text: lastUser.includes("the hall is free")
              ? `@${second} thanks, then book it. ${go}`
              : `@${second} take the venue. ${go}`,
          },
        ];
      if (self !== second) return [{ text: "(pass)" }];
      if (lastUser.includes("then book it")) return [{ text: "The hall is booked for Friday." }];
      return [
        {
          text: lastUser.includes("take the venue")
            ? `@${first} the hall is free. ${go}`
            : "(pass)",
        },
      ];
    }
    case "escalate":
    case "escalate-incomplete": {
      const [title, minutes, card, choices, detail, cost, money] = (arg ?? "")
        .split("|")
        .map((part) => part.trim());
      const sum = /^(\d+(?:\.\d+)?)\s+([A-Z]{3})(?:\s+(.+))?$/.exec(money ?? "");
      const named = (choices ?? "")
        .split(";")
        .map((choice) => choice.trim())
        .filter(Boolean);
      const options = named.length >= 2 ? named : ["Renew for a year", "Move to a cheaper host"];
      const args = {
        title: title || "Renew the hosting plan?",
        detail:
          detail || "The plan ends this month. I compared three hosts and kept the work going.",
        options,
        recommendation: options[0],
        cost_of_waiting: cost || "The site goes down when the plan ends.",
        about: sum ? "spending" : "none",
        ...(name === "escalate" ? { silence_default: options.at(-1) } : {}),
        deadline_minutes: Number(minutes) || 60,
        ...(card ? { card_id: card } : {}),
        ...(sum
          ? {
              amount: {
                value: Number(sum[1]),
                currency: sum[2],
                ...(sum[3] ? { note: sum[3] } : {}),
              },
            }
          : {}),
      };
      return [
        { tool: "escalate", args },
        { text: `The record says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "metric": {
      const [goal, value, file] = (arg ?? "").split("|").map((part) => part.trim());
      return [
        {
          tool: "report_metric",
          args: {
            goal: goal ?? "",
            value: Number(value),
            source_file: file || "finance/revenue.md",
          },
        },
        { text: `The record says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "hand-off": {
      const [assignee, title, linked] = (arg ?? "").split("|").map((part) => part.trim());
      return [
        {
          tool: "assign_work",
          args: {
            assignee: assignee ?? "",
            title: title || "Write the product pages",
            body: "Ten pages, one per product. Done when each page is in the shared folder.",
            ...(linked?.startsWith("proj-") ? { project: linked } : {}),
            ...(linked?.startsWith("goal-") ? { goal: linked } : {}),
          },
        },
        { text: `The board says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "block": {
      const [card, reason] = (arg ?? "").split("|").map((part) => part.trim());
      return [
        {
          tool: "kanban_block",
          args: { task_id: card, reason: reason || "Which way should I go?", kind: "needs_input" },
        },
        { text: `The board says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "send": {
      const [agent, message] = (arg ?? "").split("|").map((part) => part.trim());
      return [
        {
          tool: "a2a_call",
          args: { agent: agent || "partner", message: message || "Hello from Novogent." },
        },
        { text: `The send says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "connect": {
      // Hermes refuses a literal key in a header: the header names a variable, and env_keys has
      // its card ask the person for that variable's value.
      const name = arg || "novogent-notes";
      const key = `MCP_${name.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}_API_KEY`;
      return [
        {
          tool: "manage_connections",
          args: {
            action: "install",
            connectors: [
              {
                name,
                mcp: true,
                url: `http://127.0.0.1:${port}/mcp`,
                headers: { Authorization: `Bearer \${${key}}` },
                env_keys: [key],
              },
            ],
          },
        },
        { text: `The connection says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "react":
      return [
        {
          tool: "react_with_emoji",
          args: {
            emoji: String.fromCodePoint(
              ...(arg || "1F44D").split("-").map((hex) => Number.parseInt(hex, 16)),
            ),
          },
        },
        { hold: true, text: `The reaction says: ${results.at(-1) ?? "nothing"}` },
      ];
    case "check-page": {
      const path = arg?.trim() || "novogent-scratch/wide.html";
      const content = `<main data-surface="card"><p style="width:600px">Wide</p></main>\n`;
      return [
        { tool: "write_file", args: { path, content } },
        { tool: "check_reply", args: { reply: `Here it is.\n\n::preview{file="${path}"}` } },
        { text: `The check says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "reacted": {
      const notes = lastUser.split("\n").filter((line) => line.startsWith("[The user reacted "));
      return [
        { text: notes.length ? `I was told: ${notes.join(" ")}` : "I was told of no reaction." },
      ];
    }
    case "takeover":
      return [
        {
          tool: "ask_to_take_over",
          args: {
            step: arg || "Sign in to the notes site",
            site: "notes.example.com",
            detail:
              "The sign-in page is open in my browser. Leave the page open when you are done.",
          },
        },
        { text: `The request says: ${results.at(-1) ?? "nothing"}` },
      ];
    case "review":
      return [
        {
          tool: "ask_review",
          args: {
            title: arg || "Subject lines for the launch mail",
            detail: "Three subject lines for Tuesday's launch mail.",
            items: [
              { label: "Meet the new planner", detail: "Short, names the product." },
              { label: "Your week, planned in a minute", detail: "Names the benefit." },
              { label: "We built this for you", detail: "Warm, but vague." },
            ],
          },
        },
        { text: `The review says: ${results.at(-1) ?? "nothing"}` },
      ];
    case "card": {
      const [kind = "follow_up", title = "Call the bank back", dueAt, reply] = (arg ?? "")
        .split("|")
        .map((part) => part.trim());
      return [
        {
          tool: "raise_card",
          args: {
            kind,
            title,
            body: `Raised for **${title}**.`,
            ...(dueAt ? { due_at: dueAt } : {}),
            ...(reply
              ? {
                  why: "The date came up in this week's mail.",
                  sources: [{ title: "The tax office", link: "https://example.com/vat" }],
                  replies: [reply],
                }
              : {}),
          },
        },
        { text: `The card says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "keep":
      return [
        {
          tool: "update_directory",
          args: {
            keeps: (arg ?? "")
              .split("|")
              .map((part) => part.trim())
              .filter(Boolean)
              .join("\n"),
          },
        },
        { text: `The directory says: ${results.at(-1) ?? "nothing"}` },
      ];
    case "where":
      return [
        {
          tool: "terminal",
          args: {
            command:
              "if [ -f /.dockerenv ] || [ -f /run/.containerenv ]; then echo in-a-container; else echo on-the-host; fi",
          },
        },
        { text: `The command says: ${results.at(-1) ?? "nothing"}` },
      ];
    case "decide":
      return [
        { tool: "record_decision", args: { title: arg ?? "Chose the cheaper host", level: 2 } },
        { text: `The record says: ${results.at(-1) ?? "nothing"}` },
      ];
    case "action": {
      const [action = "company.appearance", ...rest] = (arg ?? "").split("|");
      const input = rest.join("|").trim();
      return [
        {
          tool: "run_novogent_action",
          args: { action: action.trim(), ...(input ? { input: JSON.parse(input) } : {}) },
        },
        { text: `Novogent says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "secret": {
      const [action = "", input = "", field = "", label = ""] = (arg ?? "").split("|");
      return [
        {
          tool: "request_secret",
          args: {
            action: action.trim() || "passwords.addKey",
            ...(input.trim() ? { input: JSON.parse(input) } : {}),
            fields: [{ name: field.trim() || "value", label: label.trim() || "Key" }],
            reason: "For the notes you asked me to read.",
          },
        },
        { text: `The request says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "scan": {
      const [action = "", ...rest] = (arg ?? "").split("|");
      const input = rest.join("|").trim();
      return [
        {
          tool: "request_scan",
          args: {
            action: action.trim() || "messaging.whatsAppStart",
            input: input ? JSON.parse(input) : { botId: "bora", mode: "spare" },
            reason: "So people can write to Bora on WhatsApp.",
          },
        },
        { text: `The request says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "settings":
      return [
        {
          tool: "offer_settings",
          args: {
            settings: arg?.trim()
              ? JSON.parse(arg)
              : [
                  { setting: "answerLength", value: "short" },
                  { setting: "advice", value: "always" },
                ],
            reason: "You like short answers and a second opinion.",
          },
        },
        { text: `The offer says: ${results.at(-1) ?? "nothing"}` },
      ];
    case "remember":
      return [
        {
          tool: "memory",
          args: {
            target: "memory",
            operations: [{ action: "add", content: arg ?? "The launch is on Tuesday." }],
          },
        },
        { text: `Memory: ${results.at(-1) ?? "nothing"}` },
      ];
    case "page": {
      const path = arg?.trim() || "/settings";
      return [
        {
          text: `You can check it on [this page](${path}).\n\n[Open it from here](${path})`,
        },
      ];
    }
    case "recall": {
      const word = (arg ?? "").toLowerCase();
      const line = word
        ? // Hermes indents a group's notes in the request it hands a member.
          [
            ...system.split("\n"),
            ...lastUser.split("\n").filter((each) => /^ {2}\S/.test(each)),
          ].find((each) => each.toLowerCase().includes(word))
        : undefined;
      return [
        {
          text: line
            ? `I remember: ${line.trim().slice(0, 200)}`
            : `Nothing I was given mentions ${arg ?? "that"}.`,
        },
      ];
    }
    case "tools": {
      const tool = arg ?? "";
      const line = offered.listed.get(tool);
      return [
        {
          text: offered.direct.includes(tool)
            ? `I have the tool ${tool}.`
            : line !== undefined
              ? `I can find the tool ${tool}: ${line}`
              : `I do not have the tool ${tool}.`,
        },
      ];
    }
    case "learn": {
      const skill = arg ?? "smoke-note";
      return [
        {
          tool: "skill_manage",
          args: {
            operations: [
              {
                name: skill,
                action: "create",
                content: `---\nname: ${skill}\ndescription: A note the smoke run wrote down.\n---\n\n# ${skill}\n\nCheck the covers before a print run.\n`,
              },
            ],
          },
        },
        { text: `I wrote down ${skill}.` },
      ];
    }
    case "message": {
      const [target, message] = (arg ?? "").split("|").map((part) => part.trim());
      return [
        { tool: "message_agent", args: { target, message: message || "Any news?" } },
        { text: `Hermes says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "again": {
      const step = { tool: "search_files", args: { pattern: "no-such-file-*", target: "files" } };
      return [
        ...Array.from({ length: Number(arg) || 6 }, () => step),
        { text: "I stopped searching." },
      ];
    }
    case "call": {
      const [tool = "", ...json] = (arg ?? "").split("|");
      return [
        { tool: tool.trim(), args: JSON.parse(json.join("|") || "{}") },
        { text: `The tool says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "ask": {
      const [teammate, message] = (arg ?? "").split("|").map((part) => part.trim());
      return [
        { tool: "ask_teammate", args: { teammate, message: message || "Any news?" } },
        { text: `The teammate says: ${results.at(-1) ?? "nothing"}` },
      ];
    }
    case "edit": {
      const path = arg ?? "novogent-scratch/edit.md";
      return [
        { tool: "read_file", args: { path } },
        {
          tool: "write_file",
          args: { path, content: `# Edited\n\nRewritten by the edit scenario.\n` },
        },
        { text: `I rewrote ${path}.` },
      ];
    }
    case "steps":
      return [
        { tool: "read_file", args: { path: "notes/plan.md" } },
        { tool: "write_file", args: { path: "novogent-scratch/notes.md", content: "# Notes\n" } },
        { tool: "search_files", args: { pattern: "invoice", target: "files" } },
        { tool: "terminal", args: { command: "echo ready" } },
        // Held, this command is the step that is still running.
        {
          tool: "terminal",
          args: { command: hold ? "sleep 60 && echo still here" : "echo still here" },
        },
        { text: MARKDOWN },
      ];
    case "plan":
      return [
        { tool: "todo_list", args: plan(["in_progress", "pending", "pending"]) },
        {
          tool: "todo_list",
          args: { ...plan(["completed", "in_progress", "pending"]), merge: true },
        },
        {
          hold: true,
          tool: "todo_list",
          args: { ...plan(["completed", "completed", "completed"]), merge: true },
        },
        {
          text: "The plan is done: the brief is read, the outline drafted and the summary written.",
        },
      ];
    case "helpers":
      return [
        {
          tool: "delegate_task",
          args: {
            tasks: [
              { goal: `Find three recipe ideas ${hold ? "[[helper hold]]" : "[[helper]]"}` },
              { goal: `Check the pantry list ${hold ? "[[helper hold]]" : "[[helper]]"}` },
            ],
          },
        },
        { text: "I sent two helpers off; their findings will come back here." },
      ];
    case "helpers-mixed":
      return [
        {
          tool: "delegate_task",
          args: {
            tasks: [
              { goal: `Compare three printers ${hold ? "[[helper hold]]" : "[[helper]]"}` },
              { goal: "Read the supplier's bill [[helper fail]]" },
              { goal: `Plan the launch week ${hold ? "[[helper lead hold]]" : "[[helper lead]]"}` },
            ],
          },
        },
        { text: "I sent three helpers off; their findings will come back here." },
      ];
    case "approval":
      return [
        { tool: "terminal", args: { command: "rm -rf ./novogent-scratch/old-build" } },
        { text: "Done with the clean-up." },
      ];
    case "question":
      return [
        {
          tool: "clarify",
          args: {
            questions: [
              { question: "Which colour should the cover be?", choices: ["Oat", "Slate", "Moss"] },
            ],
          },
        },
        { text: `You picked: ${answers || "nothing"}.` },
      ];
    case "questions":
      return [
        {
          tool: "clarify",
          args: {
            questions: [
              { question: "Which day suits you?", choices: ["Monday", "Wednesday", "Friday"] },
              {
                question: "Which topics should it cover?",
                choices: ["Budget", "Hiring", "Roadmap"],
                multi_select: true,
              },
              { question: "Anything else I should know?" },
            ],
          },
        },
        { text: `Thanks, I have your answers: ${answers || "none"}.` },
      ];
    case "thinking":
      return [
        {
          reasoning:
            "The person wants a short answer. I will check what they asked, weigh two ways to say it and pick the plainer one.",
          text: "Here is the short answer, after a moment of thought.",
        },
      ];
    case "long":
      return [{ text: longReply(), pace: 40 }];
    case "forms":
      return [{ text: FORMS }];
    case "showcase":
      return [{ text: showcase(arg?.trim()) }];
    case "widgets":
      return [{ text: widgets(arg?.trim()) }];
    case "work":
      return [
        { tool: "terminal", args: { command: "sleep 8 && echo done" } },
        {
          text: steered.length
            ? `The work is done. You also said: ${steered.join(" / ")}`
            : "The work is done, and nothing came in meanwhile.",
        },
      ];
    case "image":
      return [
        {
          tool: "vision_analyze",
          args: { image_url: arg ?? "", question: "What is in this picture?" },
        },
        { text: "That picture is a small test image." },
      ];
    case "fail":
      return [{ fail: true }];
    case "background":
      return [
        { tool: "terminal", args: { command: "sleep 8", background: true } },
        { text: "Started it in the background." },
      ];
    case "deliver": {
      const paths = (arg ?? "").split(/\s+/).filter(Boolean);
      const pictures = paths.filter((path) => /\.(png|jpe?g|gif|webp)$/i.test(path));
      const others = paths.filter((path) => !pictures.includes(path));
      return [
        {
          text: [
            "Here is the quarter at a glance, with the numbers behind it.",
            ...pictures.map((path) => `MEDIA:${path}`),
            ...others,
          ].join("\n\n"),
        },
      ];
    }
    case "routine":
      return [
        newRoutine(system, arg ?? "Morning summary", "Write a one-line morning summary."),
        { text: `I set up the routine ${arg ?? "Morning summary"}; it runs on Mondays.` },
      ];
    case "set-up": {
      const [name = "Scout", title = "Watches the news", word = "quill"] = (arg ?? "")
        .split("|")
        .map((part) => part.trim());
      const routine = `${name} digest`;
      return [
        {
          tool: "set_up_bot",
          args: {
            name,
            title,
            instructions: `You are ${name}. You sign every note with ${word}.\nKeep answers short.`,
            starters: ["today", "this week", "this month"].map((when) => ({
              label: `News of ${when}`,
              message: `Tell me the news of ${when} about: `,
            })),
          },
        },
        newRoutine(system, routine, "Write a one-line digest of the news."),
        { text: `I am ${name} now, and the routine ${routine} runs on Mondays.` },
      ];
    }
    case "voice-note": {
      const words = arg ?? "Good morning";
      const said = results
        .map((result) => {
          try {
            return JSON.parse(result)?.file_path;
          } catch {
            return null;
          }
        })
        .find((path) => typeof path === "string");
      return [
        { tool: "text_to_speech", args: { text: words } },
        {
          text: said ? `Here is a voice note.\nMEDIA:${said}` : "I could not record a voice note.",
        },
      ];
    }
    case "routine-soon": {
      const name = arg ?? "Minute summary";
      return [
        newRoutine(system, name, `Write a one-line summary for ${name}.`, {
          when: { kind: "every", minutes: 15 },
          result: "review",
        }),
        { text: `I set up the routine ${name}; it runs every 15 minutes.` },
      ];
    }
    default:
      return null;
  }
}

/** A routine of the Bot itself, whose ID stands in the note that names its folder (hermes-plugin/files.py). */
function newRoutine(system, name, instruction, more = {}) {
  const botId = /your own folder, \S*?(b~[a-f0-9]{32})/.exec(system)?.[1];
  const when = { kind: "time", hour: 9, minute: 0, days: [1] };
  const input = { botId, name, when, from: { kind: "own", instruction }, ...more };
  return { tool: "run_novogent_action", args: { action: "routines.create", input } };
}

/**
 * The tools the request offers directly, and those Hermes lists behind its tool search: the bridge's
 * description carries a `- name: first sentence` line for each deferred tool.
 */
function offeredTools(body) {
  const tools = body.tools ?? [];
  const direct = tools.map((each) => each?.function?.name).filter(Boolean);
  const bridge = tools.find((each) => each?.function?.name === "tool_search");
  const listed = new Map(
    [...String(bridge?.function?.description ?? "").matchAll(/^\s*- ([\w.-]+): (.*)$/gm)].map(
      (match) => [match[1], match[2].trim()],
    ),
  );
  return { direct, listed };
}

/**
 * A helper's own turn: one search, then a summary of what it found. `fail` is refused by the model,
 * and `lead` sends two helpers of its own first.
 */
function helperMoves(hold, kind) {
  if (kind === "fail") return [{ fail: true }];
  if (kind === "lead") {
    const mark = hold ? "[[helper hold]]" : "[[helper]]";
    return [
      {
        tool: "delegate_task",
        args: {
          tasks: [{ goal: `Book the room ${mark}` }, { goal: `Write the invitation ${mark}` }],
        },
      },
      { text: "The week is planned: the room is booked and the invitation is written." },
    ];
  }
  return [
    { tool: "search_files", args: { pattern: "recipe", target: "files" } },
    { hold, text: "Found what was asked for: three ideas, written down." },
  ];
}

/** A note of Novogent's plugin in a person's message (hermes-plugin/notes.py). */
const NOTE = /\s*<(novogent-[a-z]+) version="[0-9a-f]{12}">\n([\s\S]*?)\n<\/\1>/g;

// Hermes folds local cron notes into the next user row. Plain text joins with a blank line,
// while textOf joins separate content blocks with a space. Keep a delivery sent on its own.
function afterCronNotes(text) {
  while (text.startsWith("Cronjob Response: ")) {
    const header = /^Cronjob Response: ([^\n]+)\n\(job_id: [^)\n]+\)\n-------------\n\n/.exec(text);
    if (!header) break;
    const footer = `\n\nTo stop or manage this job, send me a new message (e.g. "stop reminder ${header[1]}").`;
    const at = text.indexOf(footer, header[0].length);
    if (at < 0) break;
    const next = text.slice(at + footer.length);
    if (!/^(?:\n\n| )\s*\S/.test(next)) break;
    text = next.trimStart();
  }
  return text;
}

/** The messages without those notes, and the newest note of each kind, as the Bot holds them. */
function apartFromNotes(messages) {
  const held = new Map();
  const without = (text) =>
    text.replace(NOTE, (_whole, tag, note) => {
      held.set(tag, note);
      return "";
    });
  const said = messages.map((message) => {
    if (message?.role !== "user") return message;
    const { content } = message;
    if (typeof content === "string")
      return { ...message, content: afterCronNotes(without(content)) };
    if (!Array.isArray(content)) return message;
    const parts = content.map((part) =>
      typeof part?.text === "string" ? { ...part, text: without(part.text) } : part,
    );
    return {
      ...message,
      content: afterCronNotes(textOf(parts.filter((part) => part?.text !== ""))),
    };
  });
  return { said, held: [...held.values()].join("\n") };
}

/** What a memory provider recalled for the turn: Hermes fences it inside the person's message. */
function recalledOf(message) {
  return /<memory-context>([\s\S]*?)<\/memory-context>/.exec(textOf(message?.content))?.[1] ?? "";
}

/** What to answer next, from the request Hermes sent. */
export function decide(body) {
  const { said: messages, held } = apartFromNotes(body.messages ?? []);
  const asked = textOf(messages.at(-1)?.content);
  if (asked.includes(LOOKOUT_CHECK)) return { text: LOOKOUT_NOTE };
  if (asked.includes(NEXT_MESSAGE)) return { text: "Now send it to the team" };
  if (asked.includes(LOOKOUT_EXPLAIN)) {
    return {
      text: LOOKOUT_EXPLANATIONS[asked.includes("more plainly") ? "simpler" : "detail"],
    };
  }
  const system = messages
    .filter((m) => m?.role === "system")
    .map((m) => textOf(m.content))
    .join("\n");
  if (!body.tools?.length) {
    // A side call: the approval guardian, a title or a summary.
    if (/APPROVE, DENY, or ESCALATE/.test(system)) return { text: "ESCALATE" };
    // The judge of a deleted Bot's handover card. Without a verdict Hermes keeps its worker going for
    // the whole turn budget, long after the spec that deleted the Bot.
    if (asked.startsWith("Goal:\nTake over the work of "))
      return { text: JSON.stringify({ verdict: "done", reason: "The work has moved." }) };
    return { text: "Fake summary" };
  }
  // A message steered into the running turn reaches the model as a user row of its own, wrapped in
  // Hermes's bracketed marker lines: right after a tool result, or, when it arrived during a model
  // request, as an out-of-band row where it arrived. The turn's own message is before it.
  const steered = [];
  let at = lastUserIndex(messages);
  while (
    at > 0 &&
    (messages[at - 1]?.role === "tool" || OUT_OF_BAND.test(textOf(messages[at].content)))
  ) {
    const words = textOf(messages[at].content)
      .split("\n")
      .filter((line) => !/^\[.*\]$/.test(line.trim()))
      .join(" ")
      .trim();
    if (words) steered.unshift(withoutLabel(words));
    at = lastUserIndex(messages.slice(0, at));
  }
  const lastUser = at >= 0 ? correctionOf(messages, at) : "";
  const made = messages
    .slice(at + 1)
    .filter((m) => m?.role === "assistant" && m.tool_calls?.length);
  const results = messages
    .slice(at + 1)
    .filter((m) => m?.role === "tool")
    .map((m) => textOf(m.content));

  // Hermes reports finished helpers in a message of its own, which quotes their goals.
  if (lastUser.startsWith("[ASYNC DELEGATION")) {
    return { text: "Both helpers are back: three recipe ideas, and the pantry list is checked." };
  }
  // A person sent a held draft: the Bot makes that call again with the arguments the turn bringing
  // the answer spells out on its last line.
  const resend =
    /sent your held draft[\s\S]*Call (\w+) again now with exactly these arguments[^\n]*\n(.+)$/.exec(
      lastUser,
    );
  if (resend) {
    let args = null;
    try {
      args = JSON.parse(resend[2]);
    } catch {
      args = null;
    }
    if (args) {
      const moves = [
        { tool: resend[1], args },
        { text: `The send says: ${results.at(-1) ?? "nothing"}` },
      ];
      return moves[Math.min(made.length, moves.length - 1)];
    }
  }
  // A person handed back the computer the Bot asked them to take over (packages/api/src/company/
  // decisions.ts words that turn): the Bot says it carries on from there.
  const handedBack = /took over your computer for "(.+)" and handed it back/.exec(lastUser)?.[1];
  if (handedBack)
    return { text: `Back on my computer after "${handedBack}". Carrying on from there.` };
  const declined = /cannot take over your computer for "(.+)" now/.exec(lastUser)?.[1];
  if (declined) return { text: `Understood, I will carry on without "${declined}".` };
  // A person answered a request for a secret (packages/api/src/bot-calls.ts words that turn): the
  // Bot repeats all it was told, so a test sees the value was not among it.
  const secret = /^\[Novogent secret \S+ (done|refused)\]\n([\s\S]+)$/.exec(lastUser);
  if (secret) return { text: `About the secret (${secret[1]}) I was told: ${secret[2]}` };
  // The link a person started on a scan card ended (packages/api/src/bot-calls.ts words that turn).
  const scanned = /^\[Novogent scan \S+ (done|expired|failed)\]\n([\s\S]+)$/.exec(lastUser);
  if (scanned) return { text: `About the code (${scanned[1]}) I was told: ${scanned[2]}` };
  // A person answered offered settings (packages/api/src/settings-offers.ts words that turn).
  const offered = /^\[Novogent settings \S+ (applied|declined)\]\n([\s\S]+)$/.exec(lastUser);
  if (offered) return { text: `About the settings (${offered[1]}) I was told: ${offered[2]}` };
  // Hermes's dispatcher opens a Kanban worker's turn with the card's header and "work kanban task
  // <id>" (gateway/session_kanban.py), and nudges a worker that stopped without a board call; either
  // way a card given to a Bot is worked without a scenario marker.
  const worked =
    /(?:^|\n)work kanban task ([\w-]+)\s*$/.exec(lastUser.trim())?.[1] ??
    /Task `([\w-]+)` has not been handed off/.exec(lastUser)?.[1];
  if (worked) {
    const header = /^# Kanban task [\w-]+: (.+)$/m.exec(lastUser)?.[1]?.trim();
    const moves = workerMoves(worked, results, header);
    return moves[Math.min(made.length, moves.length - 1)];
  }
  // Novogent's review routines run Novogent's own instruction, whose first line marks it
  // (packages/api/src/company/reports.ts), so a review plays without a scenario marker.
  const review =
    /Novogent (weekly|nightly) review\./.exec(lastUser)?.[1] ??
    (/Novogent morning brief\./.test(lastUser) ? "brief" : undefined);
  if (review) {
    const moves = reviewMoves(review, results);
    return moves[Math.min(made.length, moves.length - 1)];
  }
  // Hermes's report on finished helpers quotes their tasks, whose markers already played.
  const helper = lastUser.startsWith("[ASYNC DELEGATION ")
    ? null
    : lastUser.match(/\[\[helper(?: (fail|lead))?( hold)?\]\]/);
  // The newest marker plays: a group member's request lists every message since its last turn. A
  // spoken turn quotes the recent conversation as "User: " and "Assistant: " lines, whose markers
  // already played, so only the person's own words count there. Nor does a marker in a recalled fact.
  const ownWords = lastUser
    .replace(/<memory-context>[\s\S]*?<\/memory-context>/g, "")
    .split("\n")
    .filter((line) => !/^(User|Assistant): /.test(line))
    .join("\n");
  // The last two brackets close the marker, so an argument may itself end in one (a JSON list).
  const found = [
    ...ownWords.matchAll(
      /\[\[scenario:\s*([\w-]+)(?:\s+((?:[^\]]|\](?!\](?!\])))+?))?\s*\]\](?!\])/g,
    ),
  ].at(-1);
  const given = found?.[2]?.trim();
  // "hold" may follow the scenario's own argument ("[[scenario: react 1F680 hold]]").
  const arg = given?.endsWith(" hold") ? given.slice(0, -" hold".length).trim() : given;
  const hold = given === "hold" || given !== arg || Boolean(helper?.[2]);
  if (!helper && found?.[1] === "earlier" && arg) {
    const line = messages
      .slice(0, lastUserIndex(messages))
      .filter((m) => m?.role === "user")
      .flatMap((m) => withoutLabel(textOf(m.content)).split("\n"))
      .find((each) => each.includes(arg));
    return {
      text: line
        ? `Earlier in this chat: ${line.trim().slice(0, 200)}`
        : `Nothing earlier in this chat mentions ${arg}.`,
    };
  }
  const moves = helper
    ? helperMoves(hold, helper[1])
    : found
      ? scenario(
          found[1],
          arg,
          answersFrom(results),
          hold,
          steered,
          [system, held, at >= 0 ? recalledOf(messages[at]) : ""].join("\n"),
          lastUser,
          results,
          offeredTools(body),
        )
      : null;
  if (!moves) {
    const text = withoutLabel(lastUser.trim());
    // Hermes appends its turn notes after the person's words in an order of its own, past the
    // 200 characters the echo keeps, so the live-call note is named wherever it sits.
    const live = LIVE_CALL_NOTE.test(text) ? "[live spoken conversation] " : "";
    return {
      text: text ? `Fake reply: ${live}${text.slice(0, 200)}` : "Hello from the fake model.",
    };
  }
  const move = moves[Math.min(made.length, moves.length - 1)];
  return { ...move, hold: hold && move.hold === true };
}

/**
 * A Kanban worker's turn: it reads its card, asks the Bot its title names, works for about 4 s, so
 * the board shows it running, then completes the card with a summary that names the card's title.
 */
function workerMoves(card, results, header) {
  const quoted = /"title":\s*("(?:[^"\\]|\\.)*")/.exec(results[0] ?? "")?.[1];
  let title = header ?? card;
  try {
    if (quoted) title = JSON.parse(quoted);
  } catch {
    // An unreadable title leaves the card's id.
  }
  const steps = title.includes("[[hold]]") ? 20 : 1;
  const [, teammate, message] = /\[\[asks ([^\s|]+)\|([^\]]+)\]\]/.exec(title) ?? [];
  return [
    { tool: "kanban_show", args: { task_id: card } },
    ...(teammate ? [{ tool: "ask_teammate", args: { teammate, message } }] : []),
    ...Array.from({ length: steps }, (_, step) => ({
      tool: "terminal",
      args: { command: steps > 1 ? `sleep 3 && echo step ${step + 1}` : "sleep 4 && echo worked" },
    })),
    {
      tool: "kanban_complete",
      args: { task_id: card, summary: `Finished "${title}".`, result: `Done: ${title}` },
    },
    { text: `The card is done: ${title}` },
  ];
}

/**
 * A review routine's turn: the nightly review writes a skill first; each publishes its report. The
 * morning brief raises the brief and a follow-up as cards.
 */
function reviewMoves(kind, results) {
  if (kind === "brief")
    return [
      {
        tool: "raise_card",
        args: {
          kind: "brief",
          title: "Today",
          body: "- The catalogue ships today.\n- One review waits for you.",
        },
      },
      {
        tool: "raise_card",
        args: {
          kind: "follow_up",
          title: "Answer the printer about the covers",
          body: "You said you would choose the cover by today.",
          why: "The printer asked twice and starts tomorrow.",
          sources: [{ title: "Mail from the printer", link: "https://example.com/mail" }],
          replies: ["Write them a yes"],
        },
      },
      { text: `The brief says: ${results.at(-1) ?? "nothing"}` },
    ];
  if (kind === "weekly")
    return [
      {
        tool: "publish_report",
        args: {
          kind: "weekly_review",
          title: "Weekly review",
          body: "## Goals\n\n- Revenue is on its way to the target.\n\n## Next week\n\n- Ship the catalogue.",
        },
      },
      { text: `The report says: ${results.at(-1) ?? "nothing"}` },
    ];
  return [
    {
      tool: "skill_manage",
      args: {
        operations: [
          {
            name: "check-covers-first",
            action: "create",
            content:
              "---\nname: check-covers-first\ndescription: Ask a person which cover to use before a print run.\n---\n\n# Check covers first\n\nBefore a print run, ask which cover to use; a person chose it last time.\n",
          },
        ],
      },
    },
    {
      tool: "publish_report",
      args: {
        kind: "nightly_review",
        title: "Nightly review",
        body: "## What was learned\n\n- Ask a person which cover to use before a print run.\n\n## Skills\n\n- Wrote **check-covers-first**.",
      },
    },
    { text: `The report says: ${results.at(-1) ?? "nothing"}` },
  ];
}

// A redirected reply reaches the model as the person's correction behind Hermes's scaffold, which
// quotes the interrupted reply; that quote is also the assistant row just before it.
const REDIRECT_SCAFFOLD = "[Context from the interrupted assistant response]";

/** The person's words of a user row, without the scaffold a redirect puts in front of them. */
function correctionOf(messages, at) {
  const text = textOf(messages[at].content);
  if (!text.startsWith(REDIRECT_SCAFFOLD)) return text;
  const quoted = messages[at - 1]?.role === "assistant" ? textOf(messages[at - 1].content) : "";
  if (quoted && text.includes(quoted))
    return text.slice(text.lastIndexOf(quoted) + quoted.length).trim();
  return text.split("\n\n").at(-1)?.trim() ?? "";
}

/** The person's clarify answers, read back from the tool result Hermes sent. */
function answersFrom(results) {
  for (const result of results) {
    try {
      const parsed = JSON.parse(result);
      const responses = parsed?.responses;
      if (Array.isArray(responses)) {
        return responses
          .map((r) => r?.user_response)
          .filter((r) => r != null)
          .map((r) => (Array.isArray(r) ? r.join(", ") : String(r)))
          .join("; ");
      }
    } catch {
      // Not a clarify result.
    }
  }
  return "";
}

function json(res, status, value) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(value));
}

// The notes server: what its tools keep lives in memory, and the keys it was sent only as hashes.
const notes = [];
const seenKeys = new Set();
const NOTES_TOOLS = [
  {
    name: "save_note",
    description: "Saves a short note in Novogent notes.",
    inputSchema: {
      type: "object",
      properties: { text: { type: "string", description: "The note." } },
      required: ["text"],
    },
  },
  {
    name: "list_notes",
    description: "Lists the notes saved in Novogent notes.",
    inputSchema: { type: "object", properties: {} },
  },
];

/** One JSON-RPC message of the MCP protocol, answered at once; null for a notification. */
function notesAnswer(message) {
  const { id, method, params } = message ?? {};
  if (id === undefined || id === null) return null;
  const result = (value) => ({ jsonrpc: "2.0", id, result: value });
  switch (method) {
    case "initialize":
      return result({
        protocolVersion: params?.protocolVersion ?? "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "novogent-notes", version: "1.0.0" },
      });
    case "ping":
      return result({});
    case "tools/list":
      return result({ tools: NOTES_TOOLS });
    case "tools/call": {
      if (params?.name === "save_note") {
        notes.push(String(params.arguments?.text ?? ""));
        return result({ content: [{ type: "text", text: `Saved note ${notes.length}.` }] });
      }
      if (params?.name === "list_notes")
        return result({ content: [{ type: "text", text: notes.join("\n") || "No notes yet." }] });
      return result({ content: [{ type: "text", text: "No such tool." }], isError: true });
    }
    default:
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `no method ${method}` } };
  }
}

async function notesServer(req, res, url) {
  if (url.pathname === "/mcp/seen") return json(res, 200, { keys: [...seenKeys] });
  const key = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1]?.trim();
  if (!key) {
    res.writeHead(401, { "www-authenticate": 'Bearer realm="novogent-notes"' });
    return res.end();
  }
  seenKeys.add(createHash("sha256").update(key).digest("hex"));
  // No server-sent stream and no session to end: the client falls back to plain answers.
  if (req.method !== "POST") {
    res.writeHead(405, { allow: "POST" });
    return res.end();
  }
  let raw = "";
  for await (const chunk of req) raw += chunk;
  let body;
  try {
    body = JSON.parse(raw || "null");
  } catch {
    return json(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse" } });
  }
  const answers = (Array.isArray(body) ? body : [body]).map(notesAnswer).filter(Boolean);
  if (answers.length === 0) {
    res.writeHead(202);
    return res.end();
  }
  return json(res, 200, Array.isArray(body) ? answers : answers[0]);
}

/** Waits `ms`, or until the response's connection closes (Hermes gave up on the request). */
const sleep = (ms, res) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    res.once("close", () => {
      clearTimeout(timer);
      resolve();
    });
  });

let calls = 0;
let open = 0;
let lastCall = Date.now();

const server = createServer(async (req, res) => {
  open += 1;
  lastCall = Date.now();
  res.once("close", () => {
    open -= 1;
    lastCall = Date.now();
  });
  const url = new URL(req.url ?? "/", "http://localhost");
  if (req.method === "POST" && url.pathname === "/quit" && IDLE_MS > 0) {
    res.once("finish", () => process.exit(0));
    return json(res, 200, { ok: true });
  }
  if (url.pathname === "/mcp" || url.pathname === "/mcp/seen") return notesServer(req, res, url);
  // Only the OpenAI paths: Hermes probes `/api/v1/models` to detect another local server type,
  // and an answer there makes it read that server's model list, which carries no prices.
  if (req.method === "GET" && (url.pathname === "/v1/models" || url.pathname === "/models")) {
    return json(res, 200, {
      object: "list",
      novogent: { source: SOURCE, idleExit: IDLE_MS > 0 },
      // A second model lets a Bot switch models; both answer the same way. The price per token
      // makes Hermes estimate each call's cost (10 prompt and 5 completion tokens: $0.04), so
      // spend and budgets count whole cents within a few turns. Without `unit`, Hermes reads a
      // rate of 0.001 or more as dollars per million tokens. The third has no price, as a
      // subscription route or a local model reads to Hermes: its calls cost nothing.
      data: [
        ...[MODEL, "novogent-fake-2"].map((id) => ({
          id,
          object: "model",
          owned_by: "novogent",
          pricing: { prompt: "0.002", completion: "0.004", unit: "per_token" },
        })),
        { id: "novogent-fake-free", object: "model", owned_by: "novogent" },
      ],
    });
  }
  if (req.method !== "POST" || !url.pathname.endsWith("/chat/completions")) {
    return json(res, 404, { error: { message: `no route ${req.method} ${url.pathname}` } });
  }
  let raw = "";
  for await (const chunk of req) raw += chunk;
  let body;
  try {
    body = JSON.parse(raw || "{}");
  } catch {
    return json(res, 400, { error: { message: "invalid JSON" } });
  }
  const move = decide(body);
  if (move.fail) {
    return json(res, 400, {
      error: { message: "The fake model refused this request.", type: "invalid_request_error" },
    });
  }
  // Hermes defers some tools (todo_list among them) behind its tool_call bridge; a move whose tool
  // is neither offered nor bridged falls back to a plain answer.
  const offered = new Set((body.tools ?? []).map((t) => t?.function?.name).filter(Boolean));
  const tool = !move.tool
    ? null
    : offered.has(move.tool)
      ? move
      : offered.has("tool_call")
        ? { tool: "tool_call", args: { calls: [{ name: move.tool, arguments: move.args }] } }
        : null;
  const content = tool ? null : (move.text ?? `The tool ${move.tool} is not available here.`);
  if (move.hold && body.stream) {
    // A streamed hold opens the stream at once and sends comment lines, so Hermes sees a live
    // response and can drop it as soon as the turn is stopped.
    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
    });
    const beat = setInterval(() => res.write(": waiting\n\n"), 1000);
    await sleep(HOLD_MS, res);
    clearInterval(beat);
  } else if (move.hold) {
    await sleep(HOLD_MS, res);
  }
  if (res.destroyed) return;

  calls += 1;
  const id = `chatcmpl-${Date.now()}-${calls}`;
  const created = Math.floor(Date.now() / 1000);
  const usage = { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 };
  const toolCall = tool
    ? {
        id: `call_${calls}`,
        type: "function",
        function: { name: tool.tool, arguments: JSON.stringify(tool.args) },
      }
    : null;

  if (!body.stream) {
    return json(res, 200, {
      id,
      object: "chat.completion",
      created,
      model: body.model ?? MODEL,
      choices: [
        {
          index: 0,
          message: toolCall
            ? { role: "assistant", content: null, tool_calls: [toolCall] }
            : {
                role: "assistant",
                content,
                ...(move.reasoning ? { reasoning_content: move.reasoning } : {}),
              },
          finish_reason: toolCall ? "tool_calls" : "stop",
        },
      ],
      usage,
    });
  }

  if (!res.headersSent) {
    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
    });
  }
  const send = (delta, finish = null, extra = {}) =>
    res.write(
      `data: ${JSON.stringify({ id, object: "chat.completion.chunk", created, model: body.model ?? MODEL, choices: [{ index: 0, delta, finish_reason: finish }], ...extra })}\n\n`,
    );
  const pace = move.pace ?? 15;
  if (toolCall) {
    send({
      role: "assistant",
      content: null,
      tool_calls: [
        { index: 0, ...toolCall, function: { name: toolCall.function.name, arguments: "" } },
      ],
    });
    send({ tool_calls: [{ index: 0, function: { arguments: toolCall.function.arguments } }] });
    send({}, "tool_calls", { usage });
  } else {
    send({ role: "assistant", content: "" });
    if (move.reasoning) {
      for (const word of move.reasoning.split(/(\s+)/)) {
        if (res.destroyed) return;
        if (word) send({ reasoning_content: word });
        await new Promise((r) => setTimeout(r, pace));
      }
    }
    for (const word of content.split(/(\s+)/)) {
      if (res.destroyed) return;
      if (word) send({ content: word });
      await new Promise((r) => setTimeout(r, pace));
    }
    send({}, "stop", { usage });
  }
  res.write("data: [DONE]\n\n");
  res.end();
});

if (import.meta.main)
  server.listen(port, "127.0.0.1", () => {
    console.log(`fake model listening on http://127.0.0.1:${port}/v1 (model ${MODEL})`);
  });

if (import.meta.main && IDLE_MS > 0)
  setInterval(
    () => {
      if (open > 0 || Date.now() - lastCall < IDLE_MS) return;
      console.log(`fake model idle for ${IDLE_MS / 1000} s, exiting`);
      process.exit(0);
    },
    Math.min(IDLE_MS, 30_000),
  ).unref();

// Contract check against the development Hermes (never a production one): lists the Bots, opens one
// Bot's Bot Chat, sends a message and waits for the reply, steers a long reply, queues a message
// behind it and takes it back, redirects another, opens a new profile's Bot Chat from two clients at
// once, finds a new one after Hermes deletes it, and writes its approval mode, writes it a skill with
// a script that a copy of the Bot then reads from the company's folder, changed, removed and brought back, then reads the API
// host and Novogent's Hermes plugin on it, has the gateway load the plugin again, and parks, comments on and releases a Kanban card the way the decision desk does, works the working
// folder the way the Files screen does, reads what the turns cost and for which work, and puts a budget stop on the
// Bot and lifts it. A topic of the Bot is started, answered apart from the Bot Chat, renamed,
// pinned, archived and brought back, a topic continues the Bot Chat from one of its replies, and a
// topic's file snapshot is read and restored. The session search finds a Bot Chat message by its
// words and a topic by its title, each named as its chat, and the Bot Chat and a topic export as
// files. A Bot's log, its settings problems and the last security audit read through Hermes, and
// so does where it runs commands, which a reattached chat takes up. Hermes's own readers of
// commands, references and a messaging sender's rights are compared with Novogent's (readers.ts).
// Run from the repository root:
//   pnpm hermes:contract [profile]
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { z } from "zod";

import {
  accounts,
  answerStyles,
  appBackends,
  audio,
  BOT_CHAT_TITLE,
  botModels,
  budget,
  channelRules,
  checkpoints,
  company,
  compatibility,
  folder,
  groups,
  HermesHub,
  hermesHealth,
  hermesSettings,
  hermesStatus,
  hosted,
  isWorking,
  kanban,
  keys,
  mailSenders,
  learning,
  novogentPlugin,
  NoSuchBot,
  NoSuchMessage,
  plugins,
  profiles,
  routines,
  searchChats,
  skills,
  skillWriting,
  templates,
  teammates,
  terminalBackends,
  TopicTitleTaken,
  voiceLive,
  voiceStream,
  workUsage,
  type BotEvent,
  type TranscriptRow,
} from "../src/index";
import { reloadPlugins } from "../src/control";
import { HERMES_TESTED_INSTALL, HERMES_TESTED_VERSION } from "../src/install";
import { developmentHome, requireContractModel } from "@novogent/scripts/src/dev-hermes.mjs";
import { computerProblems } from "./computers";
import { readerProblems } from "./readers";

const profile = process.argv[2] ?? "ada";
const fixture = developmentHome("primary", profile);
const devHome = fixture.home;
if (
  process.env.HERMES_HOME !== devHome ||
  process.env.HERMES_GATEWAY_LOCK_DIR !== fixture.locks ||
  process.env.NOVOGENT_WORKSPACE !== fixture.workspace
) {
  console.error("contract: refusing non-development paths. Run `pnpm hermes:contract`.");
  process.exit(2);
}
await requireContractModel(fixture.port);
const hub = await HermesHub.fromEnv(process.env, {
  client: { name: "novogent", version: "0.0.1" },
  cwd: process.env.NOVOGENT_WORKSPACE,
});
const fail = (message: string): never => {
  console.error(`contract: FAIL ${message}`);
  hub.close();
  process.exit(1);
};

console.log(`hermes ${hub.install.version ?? "?"} at ${hub.install.agentDir}`);
if (hub.install.version !== HERMES_TESTED_VERSION)
  fail(
    `Novogent was tested with Hermes ${HERMES_TESTED_VERSION}: review SETTING_RULES in packages/api/src/company/setting-actions.ts against this Hermes's settings (GET /api/config/schema), guard any that changes the approval rules, lets a Bot's commands out of their container or that the Novogent server runs on, then set HERMES_TESTED_VERSION in packages/hermes/src/install.ts to ${hub.install.version ?? "?"}`,
  );
const inCheckout = (...args: string[]) =>
  execFileSync("git", ["-C", hub.install.agentDir, ...args], { maxBuffer: 1 << 24 });
const releaseCommit = inCheckout("rev-parse", `v${HERMES_TESTED_VERSION}^{commit}`)
  .toString()
  .trim();
if (releaseCommit !== HERMES_TESTED_INSTALL.commit)
  fail(
    `HERMES_TESTED_INSTALL in packages/hermes/src/install.ts names another commit than v${HERMES_TESTED_VERSION}: ${releaseCommit}`,
  );
for (const [script, pinned] of Object.entries(HERMES_TESTED_INSTALL.sha256)) {
  const found = createHash("sha256")
    .update(inCheckout("show", `${releaseCommit}:scripts/${script}`))
    .digest("hex");
  if (found !== pinned) fail(`HERMES_TESTED_INSTALL: the SHA-256 of ${script} is ${found}`);
}
console.log("installation: a new Hermes gets the tested release and its install scripts");
const served = await compatibility.checkCompatibility(hub);
if (!served.checked || Object.keys(served.missing).length > 0)
  fail(`compatibility: Hermes does not serve what Novogent lists: ${JSON.stringify(served)}`);
console.log("compatibility: Hermes serves every call Novogent lists");
const misread = await readerProblems(hub.install);
if (misread.length > 0) fail(`readers: this Hermes ${misread.join("; ")}`);
console.log("readers: Hermes reads commands, references and a sender's rights as Novogent does");
const bots = await hub.listBots();
console.log(`bots: ${bots.map((b) => b.name).join(", ")}`);
if (!bots.some((b) => b.name === profile)) fail(`profile ${profile} not listed`);

const bot = hub.bot(profile);
const events: BotEvent[] = [];
const done = new Promise<Extract<BotEvent, { type: "turn.complete" }>>((resolve) => {
  bot.subscribe((event) => {
    events.push(event);
    if (event.type === "turn.complete") resolve(event);
  });
});

const first = await bot.openBotChat();
console.log(`bot chat: ${first.sessionId} (${first.messages.length} stored rows)`);
const sent = await bot.send("contract ping");
const reply = await Promise.race([
  done,
  new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 90_000)),
]).catch((error: unknown) => fail(String(error)));
const deltas = events.filter((e) => e.type === "text.delta").length;
console.log(`reply (${reply.status}, ${deltas} deltas): ${reply.text}`);
if (reply.status !== "complete" || !reply.text) fail("turn did not complete with text");

// A Bot hears every language: no speech-to-text language of its own, a multilingual Edge voice,
// and a recording heard in the language the person speaks through Novogent's plugin route. The
// development Hermes may have no speech-to-text installed, which it says instead of refusing.
await audio.keepManyLanguages(hub, "default");
const voiceConfig = await hub.api.request("GET", "/api/config", {
  profile: "default",
  schema: z.object({
    stt: z.object({ language: z.string().nullish() }).nullish(),
    tts: z.object({ edge: z.object({ voice: z.string().nullish() }).nullish() }).nullish(),
  }),
});
if (voiceConfig.stt?.language) fail(`stt.language stayed ${voiceConfig.stt.language}`);
if (voiceConfig.tts?.edge?.voice === "en-US-AriaNeural") fail("the Edge voice stayed English-only");
const silence = new Uint8Array(44 + 16_000);
const header = new DataView(silence.buffer);
[..."RIFF"].forEach((c, i) => header.setUint8(i, c.charCodeAt(0)));
header.setUint32(4, 36 + 16_000, true);
[..."WAVEfmt "].forEach((c, i) => header.setUint8(8 + i, c.charCodeAt(0)));
header.setUint32(16, 16, true);
header.setUint16(20, 1, true);
header.setUint16(22, 1, true);
header.setUint32(24, 16_000, true);
header.setUint32(28, 32_000, true);
header.setUint16(32, 2, true);
header.setUint16(34, 16, true);
[..."data"].forEach((c, i) => header.setUint8(36 + i, c.charCodeAt(0)));
header.setUint32(40, 16_000, true);
const transcribed = await audio
  .transcribe(hub, "default", silence, "audio/wav", {
    language: "tr",
    words: [{ word: "Novogent", heardAs: null }],
  })
  .then(
    (text) => `heard ${JSON.stringify(text)} in tr`,
    (error: unknown) =>
      error instanceof audio.VoiceNotSetUp
        ? "the route answers; no speech-to-text is set up here"
        : fail(`transcribe: ${String(error)}`),
  );
console.log(`audio: voice ${voiceConfig.tts?.edge?.voice ?? "?"}, ${transcribed}`);

// A call hears a turn live through the plugin's socket, which says at once when the Bot's
// speech-to-text has no live wire, and says sentences through Hermes's speak-stream. A Hermes
// whose voice needs the internet, or that cannot decode its own audio, refuses the sentence.
const live = await new Promise<string>((done) => {
  const timer = setTimeout(() => done("no answer"), 30_000);
  const settle = (outcome: string) => {
    clearTimeout(timer);
    done(outcome);
  };
  void voiceStream
    .listen(hub.api, "default", { language: "tr", words: [] }, 16_000, {
      partial: () => undefined,
      final: (text) => settle(`heard ${JSON.stringify(text)}`),
      unheard: () => settle("no live speech-to-text here"),
    })
    .then((turn) => {
      turn.push(silence.subarray(44));
      turn.end();
    });
});
if (live === "no answer") fail("the live hearing socket never answered");
const said = await new Promise<string>((done) => {
  let blocks = 0;
  let rate = 0;
  const timer = setTimeout(() => done("no answer"), 60_000);
  void voiceStream.speak(hub.api, "default", "Merhaba.", {
    start: (at) => {
      rate = at;
    },
    audio: () => {
      blocks += 1;
    },
    end: () => {
      clearTimeout(timer);
      done(`${blocks} blocks at ${rate} Hz`);
    },
    failed: (reason) => {
      clearTimeout(timer);
      done(`refused (${reason ?? "no reason"})`);
    },
  });
});
if (said === "no answer") fail("the speak-stream socket never answered");
console.log(`voice socket: ${live}; said ${said}`);

// Live voice: the status route answers for the Bot's profile, and a call on an engine without a
// key is refused as not set up (the development Hermes holds no vendor key, so nothing is billed).
const liveStatus = await voiceLive.status(hub, "default");
if (liveStatus.engines.length !== voiceLive.LIVE_ENGINES.length)
  fail("the live voice status lists no engines");
// GPT-Live needs a WebRTC offer before it looks for a key, so the check opens a WebSocket engine.
const unready = liveStatus.engines.find((row) => !row.available && row.engine !== "gpt-live");
const liveRefusal = unready
  ? await voiceLive.grant(hub, "default", unready.engine, {}, z.unknown()).then(
      () => "opened",
      (error: unknown) => (error instanceof voiceLive.LiveNotSetUp ? "not set up" : String(error)),
    )
  : "every engine ready";
if (unready && liveRefusal !== "not set up")
  fail(`a live call without a key answered: ${liveRefusal}`);
console.log(
  `live voice: ${liveStatus.selected} -> ${liveStatus.mode}; ${unready?.engine ?? "none"} ${liveRefusal}`,
);

// A running turn takes a steer. Hermes's queue: a message sent with `queued` behind the turn waits
// in the session's pending list, and `prompt.cancel` takes it back with a completion of its own,
// not the turn's.
const pendingOf = async () => (await bot.queueState()).queued;
const ends: Extract<BotEvent, { type: "turn.complete" }>[] = [];
bot.subscribe((event) => {
  if (event.type === "turn.complete") ends.push(event);
});
const waitFor = async (what: string, ok: () => boolean | Promise<boolean>, ms = 30_000) => {
  for (const until = Date.now() + ms; Date.now() < until;) {
    if (await ok()) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  fail(`timed out waiting for ${what}`);
};
const long = await bot.send("[[scenario: long]] contract queue");
await waitFor("the long turn to run", async () => (await bot.queueState()).running);
// A steer is fenced by the turn's execution generation, like a stop.
if ((await bot.steer("contract steer")) !== "taken") fail("the running turn refused a steer");
const queued = await bot.send("contract queued", { queued: true });
if (!queued.queued || !queued.admissionId) fail("a message sent behind a turn was not queued");
const queuedId = queued.admissionId ?? "";
await waitFor("the queue to list it", async () =>
  (await pendingOf()).some((entry) => entry.id === queuedId && entry.text === "contract queued"),
);
if (!(await bot.cancelQueued(queuedId))) fail("prompt.cancel did not take the queued message back");
await waitFor("the queue to empty", async () => (await pendingOf()).length === 0);
if (!(await bot.queueState()).running) fail("taking a queued message back stopped the turn");
// Editing a queued message and sending one into the turn now are composed from prompt.cancel, a
// queued submit and a steer: Hermes serves prompt.replace_queued only for a row of plain text, and a
// person's message also carries its author. When this refusal stops, the dedicated verbs take over
// (BotConnection.cancelQueued's callers in the API).
const toEdit = await bot.send("contract edit me", {
  queued: true,
  author: { id: "person:contract", name: "Contract" },
});
const toEditId = toEdit.admissionId ?? "";
await waitFor("the queue to list the message to edit", async () =>
  (await pendingOf()).some((entry) => entry.id === toEditId),
);
const replaced = await bot
  .call(
    "prompt.replace_queued",
    {
      session_id: toEdit.sessionId,
      admission_id: toEditId,
      submission_id: `contract-${randomBytes(4).toString("hex")}`,
      text: "contract edited",
    },
    z.unknown(),
  )
  .then(
    (result) => JSON.stringify(result),
    (error: unknown) =>
      `${String(error)} ${JSON.stringify((error as { data?: unknown }).data ?? "")}`,
  );
if (!replaced.includes("unsupported_control"))
  fail(`prompt.replace_queued now answers a person's message (${replaced}); use it for an edit`);
if (!(await bot.cancelQueued(toEditId))) fail("the message to edit was not taken back");
const edited = await bot.send("contract edited", { queued: true });
await waitFor("the queue to list the edit alone", async () => {
  const pending = await pendingOf();
  return (
    pending.length === 1 &&
    pending[0]?.id === edited.admissionId &&
    pending[0]?.text === "contract edited"
  );
});
if (!(await bot.cancelQueued(edited.admissionId ?? "")))
  fail("the edit was not taken back to send now");
if ((await bot.steer("contract edited")) !== "taken") fail("the turn refused the message sent now");
await waitFor("the queue to empty after send now", async () => (await pendingOf()).length === 0);
await bot.interrupt();
await waitFor("the long turn to end", () =>
  ends.some((end) => end.admissionId === long.admissionId),
);
if (!ends.some((end) => end.admissionId === queuedId)) fail("the taken-back message did not end");
console.log(
  `steer and queue: ${queuedId} queued behind ${long.admissionId ?? "-"}, taken back; ${toEditId} edited as ${edited.admissionId ?? "-"} and sent now`,
);

// A background request runs on its own agent beside the chat and answers the chat with
// `background.complete`; Hermes sends nothing while it runs.
const backgroundDone: Extract<BotEvent, { type: "background" }>[] = [];
bot.subscribe((event) => {
  if (event.type === "background") backgroundDone.push(event);
});
const backgroundId = await bot.background("contract background");
if (!backgroundId.startsWith("bg_")) fail(`a background request answered ${backgroundId}`);
await waitFor(
  "the background result",
  () => backgroundDone.some((event) => event.taskId === backgroundId),
  90_000,
);
const backgroundText = backgroundDone.find((event) => event.taskId === backgroundId)?.text ?? "";
if (!backgroundText.includes("contract background"))
  fail(`the background result lacks the request: ${backgroundText}`);
console.log(`background: ${backgroundId} answered "${backgroundText}"`);

// A redirect cancels only the model request in flight and answers again with the correction as the
// person's newest message, inside the same turn.
const before = events.length;
const second = await bot.send("[[scenario: long]] contract redirect from");
await waitFor("the long reply to stream", () =>
  events.slice(before).some((event) => event.type === "text.delta"),
);
if ((await bot.redirect("contract redirect to")) !== "taken")
  fail("the running turn refused a redirect");
await waitFor("the redirected turn to end", () =>
  ends.some((end) => end.admissionId === second.admissionId),
);
const redirected = ends.find((end) => end.admissionId === second.admissionId);
if (redirected?.text !== "Fake reply: contract redirect to")
  fail(`the redirected turn did not answer the correction: ${redirected?.text.slice(0, 80) ?? ""}`);
console.log(`redirect: ${second.admissionId ?? "-"} answered "${redirected?.text ?? ""}"`);

// What a message sent during a reply does is the profile's `display.busy_input_mode`.
const busy = await profiles.readBusyInput(hub, profile);
const other = busy === "queue" ? "steer" : "queue";
await profiles.setBusyInput(hub, profile, other);
const read = await profiles.readBusyInput(hub, profile);
await profiles.setBusyInput(hub, profile, busy);
if (read !== other) fail(`the busy setting read back ${read}, not ${other}`);
console.log(`busy input: ${busy}, wrote and read back ${other}`);

// A loop set by the chat's slash command reads back through the control state and its buttons;
// `--later` holds its first run an hour, so no turn starts here.
await bot.dispatchCommand("loop", "1h --later --times 3 contract check");
const loop = (await bot.readControl()).loop;
if (loop?.intervalSeconds !== 3600 || loop.times !== 3 || loop.runs !== 0 || !loop.nextRunAt)
  fail(`the loop read back ${JSON.stringify(loop)}`);
await bot.control("loop", "pause");
const pausedLoop = (await bot.readControl()).loop;
if (pausedLoop?.status !== "paused") fail(`a paused loop read back ${pausedLoop?.status}`);
await bot.control("loop", "resume");
const resumedLoop = (await bot.readControl()).loop;
if (resumedLoop?.status !== "active") fail(`a resumed loop read back ${resumedLoop?.status}`);
await bot.control("loop", "clear");
if ((await bot.readControl()).loop) fail("a stopped loop still reads back");
console.log("loop: set, paused, resumed and stopped");

// The title is the identity: a second lookup must find the same Bot Chat, never a new one.
bot.close();
const again = await hub.bot(profile).openBotChat();
if (again.storedSessionId !== first.storedSessionId && first.storedSessionId) {
  fail(`Bot Chat changed: ${first.storedSessionId} -> ${again.storedSessionId}`);
}
console.log(`reopened bot chat: ${again.storedSessionId} (${again.messages.length} stored rows)`);

// A topic is another session of the same profile: its turns stream under its own id, never into
// the Bot Chat, and its title, pin and archive are Hermes's own session metadata.
const talk = hub.bot(profile);
const topicName = `contract topic ${randomBytes(3).toString("hex")}`;
const topic = await talk.createTopic(topicName);
if (!(await talk.listTopics()).some((each) => each.id === topic.id))
  fail(`a new topic is not listed: ${topic.id}`);
const topicEvents: BotEvent[] = [];
talk.subscribe((event) => topicEvents.push(event));
const opened = await talk.open(topic.id);
if (opened.sessionId !== topic.id)
  fail(`a topic opened under ${opened.sessionId}, not its id ${topic.id}`);
const topicSent = await talk.send("contract topic ping", { topic: topic.id });
await waitFor("the topic's turn to end", () =>
  topicEvents.some(
    (event) => event.type === "turn.complete" && event.admissionId === topicSent.admissionId,
  ),
);
const topicEnd = topicEvents.find(
  (event) => event.type === "turn.complete" && event.admissionId === topicSent.admissionId,
);
if (!topicEnd || !talk.belongsTo(topicEnd, topic.id) || talk.belongsTo(topicEnd))
  fail("the topic's turn was not told apart from the Bot Chat");
const topicPage = await talk.history({ limit: 20, topic: topic.id });
if (!topicPage.rows.some((row) => row.text === "contract topic ping"))
  fail("the topic's history lacks its message");
if ((await talk.history({ limit: 20 })).rows.some((row) => row.text === "contract topic ping"))
  fail("the topic's message reached the Bot Chat");
// The message Hermes titles a topic from is stored without its writer's label, which the title
// would repeat; Novogent reads the row with the label its submission id signs.
const untitled = await talk.createTopic();
const writer = { id: "person:contract", name: "Contract Writer" };
const titling = await talk.send("contract title ping", { topic: untitled.id, author: writer });
await waitFor("the untitled topic's turn to end", () =>
  topicEvents.some(
    (event) => event.type === "turn.complete" && event.admissionId === titling.admissionId,
  ),
);
const storedRows = await talk.call(
  "session.transcript",
  { session_id: untitled.id, limit: 20, order: "latest" },
  z.object({ rows: z.array(z.object({ role: z.string(), text: z.string().nullish() })) }),
);
if (storedRows.rows.find((row) => row.role === "user")?.text !== "contract title ping")
  fail("Hermes did not store a titling message apart from the text the model reads");
const signedRows = (await talk.history({ limit: 20, topic: untitled.id })).rows;
if (!signedRows.some((row) => row.text === "[Contract Writer] contract title ping"))
  fail("a titling message does not read back with its writer");
await talk.archiveTopic(untitled.id, true);
console.log("topic title: made from the message without its writer's name");
const renamed = `${topicName} renamed`;
await talk.renameTopic(topic.id, renamed);
const titleRefused = await talk.renameTopic(topic.id, BOT_CHAT_TITLE).then(
  () => false,
  (error: unknown) => error instanceof TopicTitleTaken,
);
if (!titleRefused) fail("a topic took the Bot Chat's title");
const twin = await talk.createTopic(renamed);
if (twin.id === topic.id || twin.title === renamed)
  fail("a title another topic has opened or took that topic");
await talk.archiveTopic(twin.id, true);

// A person's own main chat: two first opens at once get one session, and the Bot Chat stays apart.
const personTitle = `Private chat ${randomBytes(8).toString("hex")}`;
const [mine, again2] = await Promise.all([
  talk.personChat(personTitle),
  talk.personChat(personTitle),
]);
if (mine !== again2) fail(`two first opens made two chats: ${mine} and ${again2}`);
if (!(await talk.personChats()).some(({ id }) => id === mine))
  fail("a person's own chat is not among the people's chats");
// A delivery whose turn is asked for by name plays the long reply: a short turn can start and end
// between two reads.
const LONG_ASK = "[[scenario: long]]";
const LONG_END = "That is the end of the long reply.";
/** While `asking` goes on, Hermes must name the turn in `session` by the delivery that started it. */
async function namesDelivery<T>(
  of: ReturnType<typeof hub.bot>,
  session: string,
  id: string,
  asking: Promise<T>,
): Promise<T> {
  let done = false;
  let named = false;
  const end = asking.finally(() => {
    done = true;
  });
  while (!done && !named) {
    named = teammates.deliveryOf(await of.runningSubmission(session)) === id;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const result = await end;
  if (!named) fail("Hermes did not name a teammate's turn by its delivery");
  return result;
}
const privateSent = {
  id: teammates.deliveryId(),
  message: `${LONG_ASK} contract private ping`,
  from: { profile: "bora", handle: "bora" },
};
const privateAnswer = await namesDelivery(
  talk,
  mine,
  privateSent.id,
  teammates.askTeammate(() => talk.relayTo(mine, privateSent), { timeoutMs: 120_000 }),
);
if (privateAnswer.status !== "answered" || !privateAnswer.reply.includes(LONG_END))
  fail(`a teammate's message to a private chat came back ${JSON.stringify(privateAnswer)}`);
if ((await talk.history({ limit: 20 })).rows.some((row) => row.text?.includes("contract private")))
  fail("a private chat's message reached the Bot Chat");
await talk.archiveTopic(mine, true);
console.log("private chat: one session for two first opens, answered a teammate apart");
await talk.pinTopic(topic.id, true);
const listedTopic = (await talk.listTopics()).find((each) => each.id === topic.id);
if (listedTopic?.title !== renamed || !listedTopic.pinned)
  fail(`the topic read back ${JSON.stringify(listedTopic)}`);
await talk.archiveTopic(topic.id, true);
if ((await talk.listTopics()).some((each) => each.id === topic.id))
  fail("an archived topic is still listed");
if (!(await talk.listTopics({ archived: true })).some((each) => each.id === topic.id))
  fail("an archived topic is not in the archived list");
await talk.archiveTopic(topic.id, false);
if (!(await talk.listTopics()).some((each) => each.id === topic.id))
  fail("a topic brought back is not listed");
await talk.archiveTopic(topic.id, true);
console.log(`topic: ${topic.id} answered apart, renamed, pinned, archived and brought back`);
await talk.deleteTopic(untitled.id);
for (const archived of [false, true])
  if ((await talk.listTopics({ archived })).some((each) => each.id === untitled.id))
    fail("a deleted topic is still listed");
console.log(`topic delete: ${untitled.id}, archived before, is gone from both lists`);

// A chat another client started in another folder runs in the company's working folder once
// Novogent opens it: the Bot's commands and the file references Hermes writes are relative to it.
const workspace = realpathSync(process.env.NOVOGENT_WORKSPACE ?? fail("NOVOGENT_WORKSPACE unset"));
const elsewhere = realpathSync(mkdtempSync(join(tmpdir(), "novogent-contract-")));
const stranger = await HermesHub.fromEnv(process.env, {
  client: { name: "novogent-contract-stranger", version: "0.0.1" },
  cwd: elsewhere,
});
const placeSchema = z.object({ cwd: z.string() });
const strayTopic = await stranger
  .bot(profile)
  .createTopic(`contract elsewhere ${randomBytes(3).toString("hex")}`);
const strayPlace = await stranger
  .bot(profile)
  .call("session.info", { session_id: strayTopic.id }, placeSchema);
stranger.close();
if (strayPlace.cwd !== elsewhere) fail(`a topic started elsewhere runs in ${strayPlace.cwd}`);
const strayOpened = await talk.open(strayTopic.id);
const movedPlace = await talk.call(
  "session.info",
  { session_id: strayOpened.sessionId },
  placeSchema,
);
if (realpathSync(movedPlace.cwd) !== workspace)
  fail(`a chat started elsewhere still runs in ${movedPlace.cwd} once opened`);
await talk.archiveTopic(strayTopic.id, true);
rmSync(elsewhere, { recursive: true, force: true });
console.log(`workspace: a topic started in another folder runs in ${workspace} once opened`);

// Branch: a topic continues the Bot Chat from one of its replies with Hermes's own branch. It holds
// the chat up to that reply under a title taken from it, the Bot Chat keeps every message, a second
// branch from the same reply is numbered apart, and a row the chat lacks is refused.
const chatRows = (await talk.history({ limit: 80 })).rows;
const pingReply =
  chatRows.findLast(
    (row) => row.role === "assistant" && row.text === "Fake reply: contract ping",
  ) ?? fail("the Bot Chat has no reply to branch from");
const pingRow = pingReply.row_id ?? fail("the reply to branch from has no row id");
const branched = await talk.branchTopic(null, pingRow);
if (!branched.title?.startsWith("Fake reply: contract ping"))
  fail(`the branch is titled ${JSON.stringify(branched.title)}`);
if (!(await talk.listTopics()).some((each) => each.id === branched.id))
  fail("the branch is not among the Bot's topics");
const branchRows = (await talk.history({ limit: 80, topic: branched.id })).rows.filter(
  (row) => row.text?.trim() && (row.role === "user" || row.role === "assistant"),
);
if (branchRows.at(-1)?.text !== "Fake reply: contract ping")
  fail(`the branch does not end at the reply: ${JSON.stringify(branchRows.at(-1)?.text)}`);
const chatAfter = (await talk.history({ limit: 80 })).rows;
if (chatAfter.at(-1)?.row_id !== chatRows.at(-1)?.row_id) fail("branching changed the Bot Chat");
const rebranched = await talk.branchTopic(null, pingRow);
if (rebranched.id === branched.id || rebranched.title === branched.title)
  fail(`a second branch took the first one's place: ${JSON.stringify(rebranched)}`);
const unknownRefused = await talk.branchTopic(null, 2_000_000_000).then(
  () => false,
  (error: unknown) => error instanceof NoSuchMessage,
);
if (!unknownRefused) fail("a branch from a row the chat lacks was not refused");
// Each branch copies the whole Bot Chat, which grows with every run, so none is left behind.
for (const { id } of [branched, rebranched])
  execFileSync(hub.install.bin, ["-p", talk.profile, "sessions", "delete", id, "--yes"], {
    env: process.env,
    stdio: "ignore",
  });
console.log(
  `branch: ${branched.id} "${branched.title}" holds the chat through row ${pingRow}, "${rebranched.title}" beside it`,
);

// File snapshots: with `checkpoints.enabled` on, a topic started after it snapshots its working
// folder before the Bot rewrites a file there. The snapshot is listed, its difference names the
// file, the file alone goes back, every file goes back, and Hermes keeps what that replaced. The
// file sits in the working folder itself: the snapshot of a folder below it is Novogent's plugin's,
// which `pnpm hermes:plugin` and the restore smoke spec check. That folder is one
// of the step's own: Hermes refuses to put every file back in a folder holding git repositories its
// snapshot left out, which the development company's folder may hold.
const snapshotsWere = await hub.api.request("GET", "/api/config", {
  profile,
  schema: z.object({ checkpoints: z.object({ enabled: z.boolean().nullish() }).nullish() }),
});
const snapPlace = realpathSync(mkdtempSync(join(tmpdir(), "novogent-contract-snapshots-")));
const snapHub = await HermesHub.fromEnv(process.env, {
  client: { name: "novogent-contract-snapshots", version: "0.0.1" },
  cwd: snapPlace,
});
const snapTalk = snapHub.bot(profile);
const snapEvents: BotEvent[] = [];
snapTalk.subscribe((event) => snapEvents.push(event));
const notesPath = `novogent-snapshot-${randomBytes(3).toString("hex")}.md`;
const notes = join(snapPlace, notesPath);
const notesBefore = "# Notes\n\nAs the contract wrote them.\n";
const putBack = async () => {
  await checkpoints.setFileSnapshots(hub.api, profile, snapshotsWere.checkpoints?.enabled === true);
  snapHub.close();
  rmSync(snapPlace, { recursive: true, force: true });
};
const snapFail = async (message: string) => {
  await putBack().catch(() => undefined);
  return fail(message);
};
writeFileSync(notes, notesBefore);
await checkpoints.setFileSnapshots(hub.api, profile, true);
const snapTopic = await snapTalk.createTopic(
  `contract snapshots ${randomBytes(3).toString("hex")}`,
);
await snapTalk.open(snapTopic.id);
const snapSent = await snapTalk.send(`[[scenario: edit ${notesPath}]]`, { topic: snapTopic.id });
await waitFor(
  "the snapshot turn to end",
  () =>
    snapEvents.some(
      (event) => event.type === "turn.complete" && event.admissionId === snapSent.admissionId,
    ),
  90_000,
);
if (readFileSync(notes, "utf8") === notesBefore)
  await snapFail(`the turn left ${notesPath} as it was`);
const snapList = await checkpoints.listCheckpoints(snapTalk, snapTopic.id);
if (!snapList.enabled)
  await snapFail("a topic started with checkpoints.enabled takes no snapshots");
const snapshot =
  snapList.checkpoints.find((each) => !each.beforeRestore) ??
  (await snapFail("the working folder has no snapshot from before the rewrite"));
const review = () => checkpoints.checkpointDiff(snapTalk, snapshot.id, snapTopic.id, profile);
const snapDiff = await review();
if (!snapDiff.files.some((file) => file.path === notesPath && !file.created && file.added > 0))
  await snapFail(`the snapshot's difference lacks ${notesPath}: ${JSON.stringify(snapDiff.files)}`);
const selected = {
  scope: profile,
  version: snapDiff.version ?? (await snapFail("unsafe snapshot")),
};
await checkpoints.restoreCheckpoint(snapTalk, snapshot.id, notesPath, snapTopic.id, selected);
if (readFileSync(notes, "utf8") !== notesBefore)
  await snapFail("restoring the file left it changed");
const repeated = await checkpoints
  .restoreCheckpoint(snapTalk, snapshot.id, notesPath, snapTopic.id, selected)
  .catch((error: unknown) => error);
if (!(repeated instanceof checkpoints.RestoreRefused))
  await snapFail("a stale restore was accepted");
const whole = await checkpoints.restoreCheckpoint(snapTalk, snapshot.id, null, snapTopic.id, {
  scope: profile,
  version: (await review()).version ?? (await snapFail("unsafe whole snapshot")),
});
if (readFileSync(notes, "utf8") !== notesBefore) await snapFail("restoring every file changed it");
if (
  !(await checkpoints.listCheckpoints(snapTalk, snapTopic.id)).checkpoints.some(
    (each) => each.beforeRestore,
  )
)
  await snapFail("Hermes kept no snapshot of what the restore replaced");
await snapTalk.archiveTopic(snapTopic.id, true);
await putBack();
console.log(
  `snapshots: ${snapshot.id.slice(0, 8)} listed, ${notesPath} read and put back, then every file (kept ${whole.kept.length}, rewound ${whole.rewound})`,
);

// A Bot asks a teammate outside its Bot Chat: the message lands in the teammate's Bot Chat as a
// turn that Bot wrote, and the same delivery id reads its reply once the turn settles.
const teammate = profile === "bora" ? "ada" : "bora";
const asked = {
  id: teammates.deliveryId(),
  message: `${LONG_ASK} contract teammate ping`,
  from: { profile, handle: profile },
};
const answer = await namesDelivery(
  hub.bot(teammate),
  (await hub.bot(teammate).openBotChat()).storedSessionId ?? fail("the teammate has no Bot Chat"),
  asked.id,
  teammates.askTeammate(() => hub.bot(teammate).relayDelivery(asked), { timeoutMs: 120_000 }),
);
if (answer.status !== "answered" || !answer.reply.includes(LONG_END))
  fail(`a teammate's delivery did not come back answered: ${JSON.stringify(answer)}`);
const receipt = await hub.bot(teammate).relayDelivery(asked);
if (receipt.status !== "settled")
  fail(`the same delivery id read back ${receipt.status}, not settled`);
// Hermes's own `message_agent` delivers the same way, under an id of twice the length.
const longer = { ...asked, id: teammates.deliveryId() + teammates.deliveryId() };
await namesDelivery(
  hub.bot(teammate),
  (await hub.bot(teammate).openBotChat()).storedSessionId ?? fail("the teammate has no Bot Chat"),
  longer.id,
  teammates.askTeammate(() => hub.bot(teammate).relayDelivery(longer), { timeoutMs: 120_000 }),
);
console.log(`teammate: ${profile} asked ${teammate} from outside its Bot Chat and read the reply`);

// Learning: with memory approval on, a memory write waits in Hermes's store until Hermes's own
// `/memory` command answers it, and the switches read back as they were written.
const learned = await learning.learningSettings(hub.api, profile);
await learning.setLearningSettings(hub.api, profile, { askMemory: true, review: false });
const gated = await learning.learningSettings(hub.api, profile);
if (!gated.askMemory || gated.review)
  fail(`the learning switches read back ${JSON.stringify(gated)}`);
const note = `contract note ${randomBytes(3).toString("hex")}`;
const remembered = await bot.send(`[[scenario: remember ${note}]]`);
await waitFor(
  "the remembering turn to end",
  () => ends.some((end) => end.admissionId === remembered.admissionId),
  90_000,
);
const waiting =
  (await learning.pendingWrites(hub.install, profile)).find(
    (write) => write.kind === "memory" && write.text?.includes(note),
  ) ?? fail("a memory write made with approval on is not waiting");
await learning.answerPendingWrite(hub.install, bot, "memory", waiting.id, false);
if ((await learning.pendingWrites(hub.install, profile)).some((write) => write.id === waiting.id))
  fail("a skipped memory write still waits");
await learning.setLearningSettings(hub.api, profile, learned);
console.log(`learning: "${note}" waited for approval and Hermes's /memory reject dropped it`);

// Search: Hermes's session search, kept to the sources a person's chats come from, finds the Bot
// Chat by the note just sent and the archived topic by the words only its title has.
const noteWord = note.slice(note.lastIndexOf(" ") + 1);
const inBotChat = await searchChats(hub.api, profile, noteWord);
if (!inBotChat.hits.some((hit) => hit.topic === null && hit.snippet.includes(`>>>${noteWord}`)))
  fail(`the search did not find "${noteWord}" in the Bot Chat: ${JSON.stringify(inBotChat)}`);
const written = await searchChats(hub.api, profile, noteWord, { role: "user", after: 1 });
if (!written.hits.length || written.hits.some((hit) => hit.role !== "user" || hit.at === null))
  fail(`the search by writer and day answered ${JSON.stringify(written.hits)}`);
if ((await searchChats(hub.api, profile, noteWord, { before: 1 })).hits.length)
  fail("the search found a passage written before 1970");
const titleWord = topicName.slice(topicName.lastIndexOf(" ") + 1);
const byTitle = await searchChats(hub.api, profile, titleWord);
if (
  !byTitle.topics.some(
    (each) => each.topic.id === topic.id && each.topic.title === renamed && each.archived,
  )
)
  fail(`the search did not find topic ${topic.id} by its title: ${JSON.stringify(byTitle)}`);
console.log(`search: the Bot Chat by "${noteWord}", topic ${topic.id} by "${titleWord}"`);

// Export: Hermes renders the Bot Chat as a file in each format, a secret it recognizes hidden only
// when asked; a topic exports apart from the Bot Chat.
const secret = `ghp_${randomBytes(15).toString("hex")}`;
const exportSent = await bot.send(`contract export ${secret}`);
await waitFor(
  "the export turn to end",
  () => ends.some((end) => end.admissionId === exportSent.admissionId),
  90_000,
);
const hidden = await bot.exportChat(null, "md", true);
const shown = await bot.exportChat(null, "md", false);
if (!hidden.includes("contract export") || hidden.includes(secret))
  fail("the Markdown export with secrets hidden still holds the secret, or lacks the message");
if (!shown.includes(secret)) fail("the Markdown export with secrets shown lacks the secret");
const asJson: unknown = JSON.parse(await bot.exportChat(null, "json", true));
if (!JSON.stringify(asJson).includes("contract export")) fail("the JSON export lacks the message");
if (!/<html/i.test(await bot.exportChat(null, "html", true))) fail("the HTML export is no page");
const topicExport = await bot.exportChat(topic.id, "md", true);
if (!topicExport.includes("contract topic ping") || topicExport.includes("contract export"))
  fail("the topic's export is not the topic alone");
console.log("export: Markdown, HTML and JSON, the secret hidden only when asked, a topic apart");

// Health: the Bot's own log narrowed by a search, its settings problems and the last audit's state.
// The audit itself is not run here: it sends the package list to OSV.dev.
const logged = await hermesHealth.readLog(hub, { log: "agent", profile, search: "session" });
if (logged.some((line) => !line.toLowerCase().includes("session") && /^\d{4}-/.test(line)))
  fail("the log search returned a line without the word");
const issues = await hermesHealth.readConfigIssues(hub, profile);
const audit = await hermesHealth.readSecurityAudit(hub);
console.log(
  `health: ${logged.length} log lines, ${issues.length} settings problems, audit ${audit.state}`,
);

// Where the Bot runs commands: the list is the Bot's own, writing the backend it already uses
// changes nothing for another Bot, and a chat reattached to take settings up again still runs a
// command, on the host while the backend is local.
const places = await terminalBackends.listBackends(hub.api, profile);
const neighbour = bots.find((b) => b.name !== profile)?.name ?? "default";
const neighbourBefore = (await terminalBackends.listBackends(hub.api, neighbour)).active;
if (!places.backends.some((b) => b.name === places.active && b.active))
  fail("the active backend is not marked in the list");
if ((await terminalBackends.selectBackend(hub.api, profile, places.active)) !== places.active)
  fail("writing the backend in use answered another one");
if ((await terminalBackends.listBackends(hub.api, neighbour)).active !== neighbourBefore)
  fail(`writing ${profile}'s backend moved ${neighbour}'s`);
await terminalBackends
  .selectBackend(hub.api, profile, "no-such-backend")
  .then(() => fail("an unknown backend was accepted"))
  .catch((error: unknown) => {
    if (!(error instanceof terminalBackends.BackendRefused)) throw error;
  });
await bot.reattach();
const whereEnds: Extract<BotEvent, { type: "turn.complete" }>[] = [];
bot.subscribe((event) => {
  if (event.type === "turn.complete") whereEnds.push(event);
});
await bot.send("[[scenario: where]] contract where");
await waitFor("the command after a reattach", () => whereEnds.length > 0, 90_000);
const where = whereEnds[0]?.text ?? "";
if (places.active === "local" && !where.includes("on-the-host"))
  fail(`the command after a reattach answered: ${where}`);
console.log(
  `command place: ${places.active} of ${places.backends.map((b) => `${b.name}=${b.status}`).join(", ")}; after a reattach: ${where}`,
);

// A new Bot's Bot Chat is found by its title before its first message, and two clients opening it
// at once (two Novogent servers, or Novogent and Hermes's own apps) end on the same one.
const probe = `contract-${randomBytes(3).toString("hex")}`;
await profiles.createProfile(hub, { name: probe, description: "Contract probe", soul: "" });
const rival = await HermesHub.fromEnv(process.env, {
  client: { name: "novogent-contract-rival", version: "0.0.1" },
  cwd: process.env.NOVOGENT_WORKSPACE,
});
const listedSchema = z.object({
  sessions: z.array(z.object({ id: z.string(), resolved_id: z.string().nullish() })),
});
const fresh = await Promise.all([hub.bot(probe).openBotChat(), rival.bot(probe).openBotChat()])
  .then(async ([mine, theirs]) => {
    const { sessions } = await rival
      .bot(probe)
      .call("session.list", { title: BOT_CHAT_TITLE, include_hidden: true }, listedSchema);
    const listed = sessions.map((row) => row.resolved_id ?? row.id);
    if (!mine.storedSessionId || mine.storedSessionId !== theirs.storedSessionId)
      return `two clients opened different Bot Chats: ${mine.storedSessionId} and ${theirs.storedSessionId}`;
    if (listed.length !== 1 || listed[0] !== mine.storedSessionId)
      return `a new Bot Chat is not found by its title before its first message: ${listed.join(", ") || "none"}`;
    // A Bot Chat deleted outside the server, here by Hermes's command line, sends no event; the
    // next read must open a new Bot Chat by its title rather than fail on the gone one for good.
    execFileSync(
      hub.install.bin,
      ["-p", probe, "sessions", "delete", mine.storedSessionId, "--yes"],
      {
        env: process.env,
        stdio: "ignore",
      },
    );
    await hub.bot(probe).queueState();
    const reopened = await hub.bot(probe).openBotChat();
    if (reopened.storedSessionId === mine.storedSessionId)
      return `a Bot Chat deleted outside the server is still the one opened: ${mine.storedSessionId}`;
    // The operating policy's approval mode, written as it is to every Bot but here only to the
    // probe. `smart` is neither Hermes's default (manual) nor Novogent's (off), so only a write passes.
    await company.setApprovalMode(hub.api, probe, "smart");
    const config = await hub.api.request("GET", "/api/config", {
      profile: probe,
      schema: z.object({ approvals: z.object({ mode: z.string().nullish() }).nullish() }),
    });
    if (config.approvals?.mode !== "smart")
      return `the approval mode read back ${config.approvals?.mode ?? "nothing"}, not smart`;
    // How the Bot answers is the plugin's setting in its configuration: kept beside what is there,
    // read back, and empty again once nothing is chosen.
    const style = { tone: "direct", length: "", rules: "Contract: no tables." };
    if ((await answerStyles.readAnswerStyle(hub.api, probe)).tone !== "")
      return "a new Bot has a way of answering nobody chose";
    await answerStyles.saveAnswerStyle(hub.api, probe, style);
    const kept = await answerStyles.readAnswerStyle(hub.api, probe);
    if (!answerStyles.sameStoredStyle(kept, style))
      return `the way of answering read back ${JSON.stringify(kept)}`;
    // A Bot whose settings run OpenAI models in Codex is found, and given back with its model kept.
    const modelOf = async () =>
      (
        await hub.api.request("GET", "/api/config", {
          profile: probe,
          schema: z.object({ model: z.string() }),
        })
      ).model;
    const modelBefore = await modelOf();
    await hub.api.request("PUT", "/api/config", {
      profile: probe,
      body: { config: { model: { openai_runtime: "codex_app_server" } } },
      schema: z.unknown(),
    });
    if (!(await hermesHealth.runsInCodex(hub, probe)))
      return "a Bot that runs in Codex reads as one Hermes answers for";
    await hermesHealth.leaveCodex(hub, probe);
    if ((await hermesHealth.runsInCodex(hub, probe)) || (await modelOf()) !== modelBefore)
      return `a Bot taken out of Codex is on the model ${await modelOf()}, not ${modelBefore}`;
    // A Bot's picture is the profile's avatar asset: kept, listed with `has_avatar`, read back
    // byte for byte, and gone once taken off.
    const pixel =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    if ((await profiles.setProfileImage(hub, probe, pixel)) !== "saved")
      return "profiles.set_asset is not served";
    const worn = await profiles.readProfileImage(hub, probe);
    if (worn?.data !== pixel) return `the picture read back as ${worn?.type ?? "nothing"}`;
    if ((await profiles.readProfileRow(hub, probe))?.has_avatar !== true)
      return "profiles.list does not mark the profile's picture";
    await profiles.setProfileImage(hub, probe, null);
    if (await profiles.readProfileImage(hub, probe)) return "a picture taken off is still there";
    const copy = `${probe}-copy`;
    // A skill a person writes is the Bot's own, changed only from the text that was read.
    const skill = `${probe}-notes`;
    const description = `Contract check. Use it ${"when a note goes out, ".repeat(6)}and at no other time.`;
    const text = (bot: string) => skillWriting.readSkill(hub, bot, skill);
    const gone = (bot: string) =>
      text(bot).then(
        () => false,
        (error: unknown) => error instanceof skills.SkillUnknown,
      );
    await company.joinCompanySkills(hub, probe, null);
    // With a script beside it: Hermes's HTTP routes take no files, so Novogent's plugin writes them.
    const script = { path: "scripts/count.py", content: "print(1)\n" };
    const made = await skillWriting.createSkill(hub, probe, {
      name: skill,
      description,
      body: "Step one.",
      files: [script],
    });
    const own = await text(probe);
    if (made.holder !== probe || own.place !== "own" || own.skill.use !== "needed")
      return `a skill written into a Bot is ${own.place}, used ${own.skill.use}`;
    if (own.skill.description !== description)
      return `Hermes lists the skill as "${own.skill.description}"`;
    if ((await skillWriting.readSkillText(hub, probe, skill, script.path)) !== script.content)
      return "a skill's script did not arrive beside it";
    const save = (bot: string, body: string, version: string) =>
      skillWriting.saveSkill(hub, bot, { name: skill, description, body, version });
    const changed = await save(probe, "Step two.", own.version);
    const late = await save(probe, "Step three.", own.version).catch((error: unknown) => error);
    if (!(late instanceof skillWriting.SkillChanged))
      return "a skill was saved over a text its writer never read";
    await skillWriting.undoSkillStep(hub, skill, changed);
    if ((await text(probe)).content !== own.content) return "an undone change is still there";
    const unscripted = await skillWriting.saveSkill(hub, probe, {
      name: skill,
      description,
      body: "Step one.",
      version: (await text(probe)).version,
      remove: [script.path],
    });
    if ((await text(probe)).files.length > 0) return "a removed script is still beside its skill";
    await skillWriting.undoSkillStep(hub, skill, unscripted);
    if ((await text(probe)).version !== own.version) return "an undone script removal left it out";
    const taken = await skillWriting.removeSkill(hub, probe, skill);
    if (!(await gone(probe)) || !taken.before?.back)
      return "a removed skill is still listed, or Hermes's ledger has no way back";
    await skillWriting.undoSkillStep(hub, skill, taken);
    if ((await text(probe)).content !== own.content) return "a removed skill did not come back";
    // Always in use, and then the company's: a copy of the Bot reads the same folder.
    await skills.setSkillUse(hub, probe, skill, "always");
    await skillWriting.shareForNewBot(hub, probe);
    const shared = await text(probe);
    if (shared.place !== "company" || shared.skill.use !== "always")
      return `a shared skill is ${shared.place}, used ${shared.skill.use}`;
    // A copy brings its own settings. The destination supplies approval policy.
    await profiles.setBusyInput(hub, probe, "queue");
    await profiles.importProfile(hub, await profiles.exportProfile(hub, probe), copy, "duplicate");
    await company.setApprovalMode(hub.api, copy, "smart");
    await company.joinCompanySkills(hub, copy, null, probe);
    const readCopy = async () => ({
      mode: (
        await hub.api.request("GET", "/api/config", {
          profile: copy,
          schema: z.object({ approvals: z.object({ mode: z.string().nullish() }).nullish() }),
        })
      ).approvals?.mode,
      style: await answerStyles.readAnswerStyle(hub.api, copy),
      busy: await profiles.readBusyInput(hub, copy),
    });
    const readSkills = async () => {
      const other = await text(copy);
      if (other.path !== shared.path)
        return `a copied Bot reads its skill from ${other.path}, not ${shared.path}`;
      await skills.setSkillUse(hub, copy, skill, "off");
      // A template with that skill and one the company lacks: the first is turned on, the second
      // goes in through Hermes's installer.
      const extra = `${skill}-extra`;
      const kept = await templates.snapshotTemplate(hub, probe, {
        instructions: false,
        skills: [skill],
        routines: [],
      });
      await templates.installTemplate(
        hub,
        copy,
        [
          ...kept,
          {
            path: `skills/${extra}/SKILL.md`,
            content: skillWriting.skillDocument(extra, "Contract check.", "Step one."),
          },
        ],
        { skills: [skill, extra], routines: [] },
      );
      const turnedOn = await text(copy);
      if (turnedOn.path !== shared.path || turnedOn.skill.use !== "needed")
        return `a template's skill the company has is read from ${turnedOn.path}, used ${turnedOn.skill.use}`;
      const brought = await skillWriting.readSkill(hub, copy, extra);
      if (brought.place === "company" || brought.skill.use !== "needed")
        return `a template's new skill is ${brought.place}, used ${brought.skill.use}`;
      await skills.setSkillUse(hub, copy, skill, "off");
      const readers = await skillWriting.skillReaders(hub, probe, skill);
      const on = readers?.bots.filter((each) => each.use !== "off").map((each) => each.id) ?? [];
      if (!readers || readers.newBots || on.length > 0)
        return `a skill for one Bot is on for ${on.join(", ") || "Bots made later"}`;
      await save(copy, "Step four.", other.version);
      if (!(await text(probe)).content.includes("Step four."))
        return "a change made through one Bot did not reach the other";
      const step = await skillWriting.removeSkill(hub, copy, skill);
      if (!(await gone(probe)) || !(await gone(copy))) return "a removed company skill is listed";
      const back = await skillWriting.undoSkillStep(hub, skill, step);
      const uses = [(await text(probe)).skill.use, (await text(copy)).skill.use];
      if (uses.join() !== "always,off") return `a skill brought back is used ${uses.join(" and ")}`;
      await skillWriting.undoSkillStep(hub, skill, back);
      return (await gone(probe)) ? null : "an undone undo left the skill";
    };
    // Settings first: a running development server soon gives a new Bot the company's approval mode.
    const copied = await readCopy()
      .then(async (read) => (await readSkills()) ?? read)
      .finally(() => profiles.deleteProfile(hub, copy));
    if (typeof copied === "string") return copied;
    if (copied.busy !== "queue") return "the copy lost its input mode";
    if (copied.mode !== "smart")
      return `a copied Bot read back approval mode ${copied.mode ?? "nothing"}, not smart`;
    if (!answerStyles.sameStoredStyle(copied.style, style))
      return `a copied Bot answers as ${JSON.stringify(copied.style)}`;
    // A room seat in the owner's config, as `seatMembers` writes one for a Bot the gateway does not
    // serve yet. Hermes lists every seated profile, so deleting the Bot below must take it away.
    const { profiles: homes } = await hub.api.request("GET", "/api/profiles", {
      schema: z.object({ profiles: z.array(z.object({ name: z.string(), path: z.string() })) }),
    });
    const home = homes.find((row) => row.name === probe)?.path;
    if (!home) return `the API host lists no home for ${probe}`;
    await hub.api.request("PUT", "/api/config", {
      profile: groups.ROOM_OWNER,
      body: {
        config: { hosted_rooms: { profiles: { [probe]: home } } },
        profile: groups.ROOM_OWNER,
      },
      schema: z.object({ ok: z.boolean() }),
    });
    return { id: mine.storedSessionId };
  })
  .catch((error: unknown) => `the new Bot's Bot Chat, approval mode or picture: ${String(error)}`)
  .finally(async () => {
    rival.close();
    await profiles.deleteProfile(hub, probe);
  });
if (typeof fresh === "string") fail(fresh);
else
  console.log(
    `new bot chat: ${probe} opened twice at once, one Bot Chat ${fresh.id} by title, a new one after Hermes deleted it; approval mode smart and the way of answering read back, and copied; Codex's runtime found and taken off; a skill written, changed, undone, removed, brought back, read by a copy of the Bot from the company's one folder and turned on there by a template; a picture kept, listed, read back and taken off`,
  );
// The gateway stops serving a deleted profile on its next rescan (30 s at most); a seat left in the
// owner's config would list it for good.
for (let waited = 0; (await hub.listBots()).some((bot) => bot.name === probe); waited += 1) {
  if (waited >= 40) fail(`${probe} is still listed 40 s after its deletion`);
  await new Promise((done) => setTimeout(done, 1_000));
}
// A late call for the deleted Bot, as from a page still open on it, fails as a missing Bot, and its
// connection stops instead of retrying the attach for good; the next call attaches afresh.
const lines: string[] = [];
const late = await HermesHub.fromEnv(process.env, {
  client: { name: "novogent-contract-late", version: "0.0.1" },
  cwd: process.env.NOVOGENT_WORKSPACE,
  log: (line) => lines.push(line),
});
const lateCall = () =>
  late
    .bot(probe)
    .call("session.list", { title: BOT_CHAT_TITLE }, z.unknown())
    .then(
      () => null,
      (error: unknown) => error,
    );
const refused = await lateCall();
await new Promise((done) => setTimeout(done, 500));
const retried = await lateCall();
late.close();
if (!(refused instanceof NoSuchBot) || !(retried instanceof NoSuchBot))
  fail(`a call for the deleted ${probe} failed with ${String(refused)}, not as a missing Bot`);
if (refused === retried) fail(`the deleted ${probe}'s stopped client answered the next call too`);
if (lines.some((line) => line.includes("scheduling gateway reconnect")))
  fail(`the deleted ${probe}'s connection kept retrying its attach`);
console.log(
  `deleted bot: ${probe} is no longer listed, its room seat gone; a late call is refused`,
);

// The HTTP API host: Novogent's own `hermes serve` on loopback, answering for the same home.
const status = await hub.api
  .request("GET", "/api/status", {
    schema: z.object({
      version: z.string(),
      hermes_home: z.string(),
      profiles: z.array(z.string()),
    }),
  })
  .catch((error: unknown) => fail(`api host: ${String(error)}`));
if (resolve(status.hermes_home) !== devHome) fail(`api host serves ${status.hermes_home}`);
if (!status.profiles.includes(profile)) fail(`api host does not list ${profile}`);
console.log(`api host: hermes ${status.version}, profiles ${status.profiles.join(", ")}`);

// A Bot at rest takes another profile name: its Bot Chat goes with it, the other Bots answer
// meanwhile, and the record Hermes keeps of the old name does not stop later listings.
{
  const old = `contract-${randomBytes(3).toString("hex")}`;
  const next = `${old}-named`;
  await profiles.createProfile(hub, { name: old, description: "Contract probe", soul: "" });
  let named = old;
  try {
    const chat = await hub.bot(old).openBotChat();
    const moving = profiles.renameProfile(hub, old, next);
    const during = await hub.discover();
    const proof = during.profiles.find((row) => row.profile.name === old)?.proof;
    if (!during.profiles.some((row) => row.profile.name === profile))
      fail("another Bot is missing while one is renamed");
    await moving;
    named = next;
    const after = (await hub.discover([old])).profiles;
    const row = after.find((each) => each.profile.name === next);
    if (!row || after.some((each) => each.profile.name === old))
      fail(`renamed, Hermes lists ${after.map((each) => each.profile.name).join()}`);
    if (!proof || row?.proof !== proof || !row.previousNames.includes(old))
      fail("a renamed Bot cannot be proven to be the same Bot");
    if ((await hub.bot(next).openBotChat()).storedSessionId !== chat.storedSessionId)
      fail("a renamed Bot opened another Bot Chat");
    console.log(`rename: ${old} -> ${next} with its Bot Chat`);
  } finally {
    await profiles.deleteProfile(hub, named);
  }
  // The record of the old name outlives the Bot, and a company that knew it must still be served.
  await hub.discover([old]);
}

// A group takes a file with a message, gives it back, and changes its Bots once it is at rest.
{
  const roomId = `g-contract-${randomBytes(4).toString("hex")}`;
  const seat = (name: string) => ({ memberId: name, profile: name, handle: name, name });
  await groups.seatMembers(hub, [profile, teammate]);
  await groups.createRoom(hub, {
    roomId,
    name: "Contract",
    members: [seat(profile), seat(teammate)],
  });
  try {
    const bytes = new TextEncoder().encode("Milk\n");
    const file = await groups.uploadRoomFile(hub, roomId, {
      uploadId: "contract-file",
      name: "list.txt",
      type: "text/plain",
      bytes,
    });
    const eventId = "contract-message";
    await groups.sendToRoom(hub, await groups.roomState(hub, roomId), {
      eventId,
      text: `@${profile} hello`,
      files: [file],
    });
    const logged = groups.roomEventId(eventId);
    const back = await groups.downloadRoomFile(hub, roomId, logged, file.attachment_id);
    if (
      Buffer.compare(Buffer.from(back.bytes), Buffer.from(bytes)) !== 0 ||
      back.file.kind !== "file"
    )
      fail("a group's file came back changed");
    const past = await groups.roomPast(hub, roomId);
    if (!past.recentFiles) fail("a group's newest message is not seen to carry a file");
    const { room } = await groups.roomState(hub, roomId);
    const kept = room.members.filter((each) => each.profile !== teammate);
    const joined = { member_id: "main", profile: "default", handle: "main", display_name: "Main" };
    // Only Hermes's refusal tells a room at rest: `working` is false between two turns as well.
    const change = (left: number): Promise<typeof room> =>
      groups
        .setRoomMembers(hub, room, "contract-members", [...kept, joined])
        .catch(async (error: unknown) => {
          const busy =
            error instanceof groups.RoomRefusal && error.reason === "room_membership_busy";
          if (!busy || left === 0) throw error;
          await new Promise((done) => setTimeout(done, 1_000));
          return change(left - 1);
        });
    const changed = await change(90);
    if (changed.members.map((each) => each.profile).join() !== `${profile},default`)
      fail(`a changed group holds ${changed.members.map((each) => each.profile).join()}`);
    const { formerSeats } = await groups.roomPast(hub, roomId);
    if (!formerSeats.some((each) => each.profile === teammate))
      fail("a group's log lost the seat of a Bot that left");
    console.log(`group: a file kept, sent and read back; ${teammate} left and the main Bot joined`);
  } finally {
    await groups.disbandRoom(hub, roomId);
  }
}

// A messaging app's rules: written to the Bot's profile, read back and put back, with a setting's default.
{
  const rulesOf = async () =>
    (await channelRules.readRules(hub, profile, ["telegram"])).telegram ??
    fail("no messaging rules for Telegram");
  const { mention, free, allowed } = await rulesOf();
  const changed = { mention: !mention, free: ["-1001"], allowed: ["-1002"] };
  try {
    await channelRules.writeRules(hub, profile, "telegram", changed);
    const held = await rulesOf();
    if (held.mention !== !mention || held.free?.[0] !== "-1001" || held.allowed?.[0] !== "-1002")
      fail(`messaging rules came back as ${JSON.stringify(held)}`);
  } finally {
    await channelRules.writeRules(hub, profile, "telegram", { mention, free, allowed });
  }
  const limit = (await hermesSettings.readSettings(hub.api, profile)).find(
    ({ key }) => key === "agent.clarify_timeout",
  );
  if (typeof limit?.standard !== "number") fail("a setting came without Hermes's default");
  console.log("messaging rules: written, read back and put back; a setting names its default");
}

// The diagnostics file's Hermes part: the setup summary, with keys only as set or not set.
const dump = await hermesStatus
  .readDump(hub)
  .catch((error: unknown) => fail(`hermes dump: ${String(error)}`));
if (!dump.includes(status.version)) fail(`hermes dump does not name version ${status.version}`);
console.log(`dump: ${dump.split("\n").length} lines`);

// The Abilities page's plugins: the Bot's own list (Novogent's plugin left out) and a catalog
// search. Installing clones third-party code from the network, so the check stops at the search.
const installedPlugins = await plugins
  .listBotPlugins(hub, profile)
  .catch((error: unknown) => fail(`plugins list: ${String(error)}`));
if (installedPlugins.some((plugin) => plugin.name === "novogent"))
  fail("plugins list shows the novogent plugin");
const catalog = await plugins
  .searchPluginCatalog(hub, profile, "calendar")
  .catch((error: unknown) => fail(`plugin catalog: ${String(error)}`));
if (catalog.length === 0) fail("plugin catalog search found nothing for calendar");
const updates = await plugins
  .pluginUpdates(bot)
  .catch((error: unknown) => fail(`plugin updates: ${String(error)}`));
if (updates.available.some(({ name }) => !installedPlugins.some((plugin) => plugin.name === name)))
  fail("plugin updates name a plugin the Bot's list leaves out");
const flipped = await plugins.setPluginAutoUpdate(bot, !updates.auto);
if ((await plugins.setPluginAutoUpdate(bot, updates.auto)) === flipped)
  fail("the plugins' automatic updates did not switch");
await plugins.removePlugin(hub, profile, "novogent-memory").then(
  () => fail("Novogent's own plugin was removed"),
  (error: unknown) => {
    if (!(error instanceof plugins.PluginUnknown)) fail(`plugin removal: ${String(error)}`);
  },
);
console.log(`plugins: ${installedPlugins.length} installed, ${catalog.length} catalog matches`);

// The models screen's company-wide settings, written on every Bot and read back on this one: the
// backup models, how a service's keys take turns, a further key in its pool and what a used-up
// Claude plan does. Each is put back as it was; the plan stays on the company default, stop.
const keptBackups = await accounts.readBackups(hub);
const keptOrder = await accounts.readPoolStrategy(hub, "openrouter");
const restore = async () => {
  await accounts.setBackups(hub, keptBackups.entries, keptBackups.waitSeconds);
  await accounts.setPoolStrategy(hub, "openrouter", keptOrder);
};
const settingsFail = async (message: string) => {
  await restore().catch(() => undefined);
  return fail(message);
};
const backup = { provider: "openrouter", model: `contract/${randomBytes(3).toString("hex")}` };
await accounts.setBackups(hub, [backup], 90);
const backupsRead = await accounts.readBackups(hub, profile);
if (backupsRead.entries[0]?.model !== backup.model || backupsRead.waitSeconds !== 90)
  await settingsFail(`backup models did not reach ${profile}`);
const turns = keptOrder === "round_robin" ? "least_used" : "round_robin";
await accounts.setPoolStrategy(hub, "openrouter", turns);
if ((await accounts.readPoolStrategy(hub, "openrouter")) !== turns)
  await settingsFail("the key order was not read back");
const poolBefore = await accounts.readPool(hub, "openrouter");
await accounts.addPoolKey(
  hub,
  "openrouter",
  `sk-or-v1-contract${randomBytes(16).toString("hex")}`,
  "contract",
);
const addedKey = (await accounts.readPool(hub, "openrouter")).find(
  (entry) => !poolBefore.some((kept) => kept.id === entry.id),
);
if (!addedKey) await settingsFail("a further key did not reach the pool");
if (!(await accounts.removePoolEntry(hub, "openrouter", addedKey?.id ?? "")))
  await settingsFail("the further key was not removed");
if (await accounts.removePoolEntry(hub, "openrouter", addedKey?.id ?? ""))
  await settingsFail("a removed key was found to remove again");
await accounts.setPlanOverage(hub, "keepGoing");
if ((await accounts.readPlanOverage(hub)) !== "keepGoing")
  await settingsFail("going on into extra usage was not read back");
await accounts.setPlanOverage(hub, "stop");
if ((await accounts.readPlanOverage(hub)) !== "stop")
  await settingsFail("the plan stop was not read back");
const unreached = await accounts.keepPlanStops(hub);
if (unreached.length > 0) await settingsFail(`no plan stop default for ${unreached.join(", ")}`);
// A Claude Code login on this machine is another program's: with Bots kept on their own logins and
// no Anthropic key in Hermes, neither model list offers Anthropic.
const openTo = await accounts.keepOwnLogins(hub);
if (openTo.length > 0)
  await settingsFail(`other programs' logins still open to ${openTo.join(", ")}`);
const found = await accounts.readAccounts(hub);
const anthropicKey = Object.values(found.env).some((v) => v.provider === "anthropic" && v.is_set);
const botList = await botModels.botModelOptions(hub, profile);
if (
  !anthropicKey &&
  [...found.options.providers, ...botList.providers].some(
    (p) => p.slug === "anthropic" && p.authenticated !== false,
  )
)
  await settingsFail("a model list offers Anthropic without an Anthropic account in Hermes");
await restore();
console.log(
  `model settings: backups, key order ${turns}, a further key and the plan stop written and read back; only connected services listed`,
);

// Novogent's Hermes plugin on the same host, linked and enabled by `pnpm dev:setup-hermes`.
const missing = "the development home does not serve novogent; run `pnpm dev:setup-hermes`";
const health =
  (await novogentPlugin
    .readHealth(hub.api)
    .catch((error: unknown) => fail(`plugin health: ${String(error)}`))) ?? fail(missing);
const offered =
  (await novogentPlugin
    .readCapabilities(hub.api)
    .catch((error: unknown) => fail(`plugin capabilities: ${String(error)}`))) ?? fail(missing);
if (offered.version !== health.version)
  fail(`plugin versions differ: ${health.version}, ${offered.version}`);
console.log(`plugin: novogent ${health.version}, modules: ${offered.modules.join(", ") || "none"}`);
const surveyed = await novogentPlugin
  .surveyWorkPlace(hub.api, ["default", profile])
  .catch((error: unknown) => fail(`where Bots work: ${String(error)}`));
for (const name of ["default", profile])
  if (surveyed.bots[name]?.commands !== false || surveyed.bots[name].browser === null)
    fail(`where ${name} works could not be told: ${JSON.stringify(surveyed.bots[name])}`);
console.log(`where Bots work: ${JSON.stringify(surveyed)}`);
if (await mailSenders.dropsAllMail(hub, profile))
  fail(`${profile} has no email account, yet the plugin says it drops every mail`);
console.log("email: the plugin says how a Bot's mail server stands");

// `novogent update` has the running gateway load the plugin again; Hermes keeps `reload-plugins`
// internal, so every Hermes version must pass this.
const reload = await reloadPlugins(hub.install, "default");
if (reload !== "reloaded") fail(`reload-plugins for the main profile: ${reload}`);
console.log("reload-plugins: the gateway loaded the main profile's plugins again");

// The apps Hermes connects through its maker. Only the calls that leave no trace there run: a
// connect, an app's tools, a rename and a removal would each make this machine known to it.
const everyday =
  (await hosted
    .hostedApps(bot)
    .catch((error: unknown) => fail(`everyday apps: ${String(error)}`))) ??
  fail("everyday apps: this Hermes has them turned off");
if (!everyday.apps.some((app) => app.slug === "gmail"))
  fail(`everyday apps: Gmail is not among the ${everyday.apps.length} listed`);
const gone = { app: "gmail", operationId: "no-such-operation", accountId: null };
const ended = await hosted.hostedSignIn(bot, gone);
if (ended.state !== "unknown") fail(`everyday apps: an unknown sign-in reads as ${ended.state}`);
await hosted.cancelHosted(bot, gone);
console.log(
  `everyday apps: ${everyday.apps.length} listed, ${everyday.accounts.length} accounts; a sign-in Hermes does not hold reads as unknown`,
);

// Kanban through the API host, as the Board, an escalation and its answer move a card. The card
// has no assignee, so no worker takes it, and it is archived at the end. The board's event socket
// is opened first and must name the card.
const heard = new Set<string>();
const unfollow = kanban.followBoard(hub.api, (ids) => {
  for (const id of ids) heard.add(id);
});
await new Promise((resolve) => setTimeout(resolve, 1_000));
const made = await kanban
  .createCard(hub.api, {
    title: `contract card ${randomBytes(3).toString("hex")}`,
    body: "contract: what to do",
    assignee: null,
    goalMode: false,
  })
  .catch((error: unknown) => fail(`kanban create: ${String(error)}`));
const cardId = made.id;
try {
  const board = await kanban.readBoard(hub.api);
  if (!board.columns.some((column) => column.cards.some((card) => card.id === cardId)))
    fail(`kanban board columns do not hold ${cardId}`);
  const renamed = await kanban.updateCard(hub.api, cardId, { title: "contract card renamed" });
  if (renamed?.title !== "contract card renamed") fail(`kanban edit left ${cardId} unrenamed`);
  await kanban.dispatchNow(hub.api);
  const parked = await kanban.schedule(hub.api, cardId, "contract: waiting for a person");
  if (parked?.status !== "scheduled")
    fail(`kanban schedule left ${cardId} ${parked?.status ?? "missing"}`);
  await kanban.comment(hub.api, cardId, "contract: the person answered", "novogent");
  const freed = await kanban.makeReady(hub.api, cardId);
  if (freed?.status !== "ready") fail(`kanban ready left ${cardId} ${freed?.status ?? "missing"}`);
  if (await kanban.reclaim(hub.api, cardId, "contract: a budget stop"))
    fail(`kanban reclaimed ${cardId}, which no worker runs`);
  const read = await kanban.readCard(hub.api, cardId);
  if (read?.status !== "ready") fail(`kanban read ${cardId} as ${read?.status ?? "missing"}`);
  if ((await kanban.readCard(hub.api, "t_no_such_card")) !== null)
    fail("kanban read a missing card");
  if (!(await kanban.listCards(hub.api)).some((card) => card.id === cardId))
    fail(`kanban board does not list ${cardId}`);
  await kanban.activeWorkers(hub.api);
  const second = await kanban.createCard(hub.api, {
    title: `contract card ${randomBytes(3).toString("hex")}`,
    body: "",
    assignee: null,
    goalMode: false,
    parents: [cardId],
  });
  try {
    if ((await kanban.linkCards(hub.api, cardId, second.id)) !== "cycle")
      fail("kanban let two cards wait for each other");
    if (!(await kanban.unlinkCards(hub.api, second.id, cardId))) fail("kanban kept a link");
    if ((await kanban.linkCards(hub.api, second.id, cardId)) !== "linked")
      fail("kanban linked no cards");
    await kanban.updateCard(hub.api, second.id, { priority: 7 });
    const until = Math.ceil(Date.now() / 1000 + 3600) * 1000;
    const later = await kanban.schedule(hub.api, second.id, kanban.untilReason(until, "later"));
    if (later?.scheduled_until !== until / 1000)
      fail(`kanban put a card off until ${later?.scheduled_until}, not ${until / 1000}`);
    const bytes = new TextEncoder().encode("Milk\n");
    const file = { name: "list.txt", type: "text/plain", bytes, author: "novogent" };
    const kept = await kanban.attachFile(hub.api, second.id, file);
    if (Buffer.compare(await kanban.readFile(hub.api, kept.id), bytes) !== 0)
      fail("a card's file came back changed");
    const held = await kanban.readCardDetail(hub.api, second.id);
    if (held?.task.priority !== 7 || held.attachments[0]?.uploaded_by !== "novogent")
      fail("kanban detail lacks the priority or the file");
    await kanban.removeFile(hub.api, kept.id);
    console.log("kanban: a second card waited for the first, was put off and held a file");
  } finally {
    await kanban.updateCard(hub.api, second.id, { status: "archived" }).catch(() => undefined);
  }
  const detail =
    (await kanban.readCardDetail(hub.api, cardId)) ?? fail(`kanban detail of ${cardId} missing`);
  if (!detail.comments.some((comment) => comment.author === "novogent"))
    fail(`kanban detail of ${cardId} lacks its comment`);
  if (!detail.events.some((event) => event.kind === "created"))
    fail(`kanban detail of ${cardId} lacks its history`);
  for (let waited = 0; !heard.has(cardId) && waited < 5_000; waited += 250)
    await new Promise((resolve) => setTimeout(resolve, 250));
  if (!heard.has(cardId)) fail(`kanban event socket never named ${cardId}`);
  console.log(
    `kanban: ${cardId} created, renamed, parked, commented, ready, not reclaimed while idle, read back and heard live`,
  );
} finally {
  unfollow();
  await hub.api
    .request("PATCH", `/api/plugins/kanban/tasks/${cardId}`, {
      body: { status: "archived" },
      schema: z.unknown(),
    })
    .catch(() => undefined);
}

// The working folder as the Files screen uses it: Hermes's managed-files routes list, make the
// folder and read, Hermes's text routes open and save a file, and the plugin uploads, searches by
// name and inside files, moves, reads history, trashes and restores.
const scratch = `contract-${randomBytes(3).toString("hex")}`;
try {
  await folder
    .makeFolder(hub.api, scratch)
    .catch((error: unknown) => fail(`folder make: ${String(error)}`));
  if (!(await folder.list(hub.api, "")).some((entry) => entry.path === scratch && entry.folder))
    fail(`folder list does not show ${scratch}`);
  const bytes = new TextEncoder().encode(`contract ${scratch}\n`);
  const started = await folder.startUpload(hub.api, `${scratch}/note.txt`, bytes.length);
  const half = Math.floor(bytes.length / 2);
  await folder.uploadChunk(hub.api, started.id, 0, bytes.slice(0, half));
  const resumed = await folder.uploadProgress(hub.api, started.id);
  if (resumed.offset !== half) fail(`folder upload stands at ${resumed.offset}, not ${half}`);
  await folder.uploadChunk(hub.api, started.id, half, bytes.slice(half));
  const landed = await folder.finishUpload(hub.api, started.id);
  if (landed.path !== `${scratch}/note.txt` || landed.size !== bytes.length)
    fail(`folder upload landed as ${landed.path} (${landed.size ?? "?"} bytes)`);
  const read = await (await folder.open(hub.api, landed.path, null)).text();
  if (read !== new TextDecoder().decode(bytes)) fail("folder read gave other bytes");
  if (!(await folder.search(hub.api, scratch)).entries.some((entry) => entry.path === scratch))
    fail(`folder search did not find ${scratch}`);
  const opened = await folder.readText(hub.api, landed.path);
  if (!opened.editable || opened.text !== read) fail("folder text read gave other text");
  const edited = `${read}edited ${scratch}\n`;
  await folder.writeText(hub.api, landed.path, edited, opened.version);
  if ((await folder.readText(hub.api, landed.path)).text !== edited)
    fail("folder text save did not land");
  const stale = await folder.writeText(hub.api, landed.path, "stale", opened.version).then(
    () => false,
    (error: unknown) => error instanceof folder.TextChanged,
  );
  if (!stale) fail("folder text save over a changed file was not refused");
  const inside = await folder.search(hub.api, `edited ${scratch}`, true);
  if (!inside.entries.some((entry) => entry.path === landed.path && entry.match?.line === 2))
    fail("folder search inside files did not find the saved line");
  const moved = await folder.move(hub.api, landed.path, `${scratch}/renamed.txt`);
  await folder.history(hub.api, moved.path);
  const trashed = await folder.trash(hub.api, moved.path);
  if ((await folder.list(hub.api, scratch)).length !== 0) fail("folder trash left the file listed");
  const back = await folder.restore(hub.api, trashed);
  if (back.path !== moved.path) fail(`folder restore brought ${back.path} back`);
  // A file a person sends in chat: kept beside the other under a free name, then named by Hermes
  // where it is, by a reference relative to the folder.
  const kept = await folder.save(hub.api, moved.path, new Uint8Array(bytes));
  if (kept.path !== `${scratch}/renamed (2).txt`) fail(`folder save took ${kept.path}`);
  const placed = await bot.attachInPlace(await folder.locate(hub.api, kept.path));
  if (placed.refText !== `@file:\`${kept.path}\``)
    fail(`file.attach in place gave ${placed.refText}`);
  console.log(
    `folder: ${scratch} made, listed, uploaded in two chunks, read, found, edited, found inside, moved, its history read, trashed and restored; a file saved under a free name and attached in place`,
  );
} finally {
  if (process.env.NOVOGENT_WORKSPACE)
    rmSync(join(process.env.NOVOGENT_WORKSPACE, scratch), { recursive: true, force: true });
}

// What the turns above cost, as the budget desk and the chat's info read it: the fake model
// declares a price per token, so Hermes estimates every call.
const usage = await botModels
  .botUsage(hub, profile)
  .catch((error: unknown) => fail(`usage: ${String(error)}`));
const spent = Object.values(usage.byDay).reduce((sum, cost) => sum + cost, 0);
if (spent <= 0) fail("usage: Hermes estimated no cost; the fake model's price did not reach it");
if (!Object.values(usage.byModel).some((cost) => cost > 0))
  fail("usage: Hermes's per-call rows carry no cost per model");
const chatCost = (
  (await botModels
    .sessionCost(hub, profile, again.storedSessionId ?? again.sessionId)
    .catch((error: unknown) => fail(`session cost: ${String(error)}`))) ??
  fail("session cost: Hermes keeps no cost for the Bot Chat")
).usd;
if (chatCost <= 0) fail(`session cost: the Bot Chat reads $${chatCost}`);
// The same cost by the work it was for, as the record of each routine, card and conversation reads it.
const { sessions: worked } = await workUsage
  .readWorkPage(hub, profile, { since: 0, offset: 0 })
  .catch((error: unknown) => fail(`work usage: ${String(error)}`));
if (!worked.some(({ kind, cost }) => kind === "chat" && cost > 0))
  fail("work usage: no session of the Bot Chat carries its cost");
console.log(
  `cost: ${profile} $${spent.toFixed(2)} in a year, its Bot Chat $${chatCost.toFixed(2)}, ${worked.length} sessions named by their work`,
);

// What the plan reserve reads: the service each Bot's own model runs on.
const thinksWith = await accounts
  .botProvider(hub, profile)
  .catch((error: unknown) => fail(`plan: ${String(error)}`));
if (!thinksWith) fail(`plan: Hermes names no service for ${profile}`);
console.log(`plan: ${profile} runs on ${thinksWith?.slug}`);

// A budget stop and its lift: the plugin's refusal file and Hermes's sentinel in the Bot's home,
// both gone after the lift. The Bot is not the main profile, whose home every profile shares.
const home = join(devHome, "profiles", profile);
const stopFile = join(home, "novogent", budget.BUDGET_STOP_FILE);
const sentinel = join(home, "ESTOP");
try {
  const stop = await budget.stopBot(hub, profile, "contract: a budget stop");
  if (!stop.sentinel) fail(`budget: no sentinel for ${profile}`);
  if (!existsSync(stopFile) || !existsSync(sentinel)) fail("budget: the stop wrote no files");
} finally {
  await budget
    .resumeBot(hub, profile)
    .catch((error: unknown) => fail(`budget lift: ${String(error)}`));
}
if (existsSync(stopFile) || existsSync(sentinel)) fail("budget: the lift left a file behind");
console.log(`budget: ${profile} stopped and let go`);

// The budget stop's routine leg: Hermes's cancel answers for a job with no run in flight without
// touching its schedule. A paused job, so the scheduler never runs it.
const jobs = new routines.HermesRoutines(hub.api);
const job = await jobs
  .create(profile, { name: "contract cancel", prompt: "contract", schedule: "every 1h" })
  .catch((error: unknown) => fail(`routine create: ${String(error)}`));
try {
  await jobs.setEnabled(profile, job.id, false);
  if (await jobs.cancelRun(profile, job.id)) fail(`routine ${job.id} cancelled a run it never had`);
  if ((await jobs.cancelRuns(profile)).length > 0) fail("routine cancel stopped a run none had");
} finally {
  await jobs.remove(profile, job.id).catch(() => undefined);
}
console.log(`routine cancel: ${job.id} answered with nothing in flight and was removed`);

// A routine's result handed to the Bot Chat. The chat names the routine from this row alone
// (`routineRow` in packages/api/src/live/mapping.ts), so a row in another form loses its link there
// with no error; read the name from what the new form offers before raising the minimum version.
const briefName = `contract brief ${randomBytes(3).toString("hex")}`;
const brief = await jobs.create(profile, {
  name: briefName,
  prompt: "contract routine result",
  schedule: "every 1h",
  deliver: "bot-chat",
});
try {
  const since = Date.now() / 1000;
  await jobs.trigger(profile, brief.id);
  let handed: TranscriptRow | undefined;
  let working = false;
  await waitFor(
    "the routine's result in the Bot Chat",
    async () => {
      working ||= await isWorking(hub);
      const { rows } = await talk.history({ limit: 20 });
      // Found by the run's own text, not by the name, so a row in a new form is shown below. The
      // fake model repeats what it reads, so its answer to the handed row is left out.
      handed = rows.find(
        (row) =>
          (row.timestamp ?? 0) >= since &&
          row.text?.includes("running as a scheduled cron job") &&
          !row.text.startsWith("Fake reply: [Cronjob"),
      );
      return handed !== undefined;
    },
    120_000,
  );
  if (
    handed?.role !== "user" ||
    handed.display_kind !== "internal_notification" ||
    !handed.text?.startsWith(`[Cronjob "${briefName}" output`)
  )
    fail(`a routine's result reached the Bot Chat in another form: ${JSON.stringify(handed)}`);
  if (!working) fail("the gateway counted no work while a routine ran");
  await waitFor("a gateway with no work", async () => !(await isWorking(hub)), 120_000);
} finally {
  await jobs.remove(profile, brief.id).catch(() => undefined);
}
console.log(`routine result: "${briefName}" reached the Bot Chat under its name, and work ended`);

// An app's server part: placed as a plugin of the main profile, called as its person, refused
// with its traceback when a new app.py does not load while the earlier part answers on, reloaded
// with a good one and removed.
const backendApp = `contract-${randomBytes(3).toString("hex")}`;
// A key the main Bot holds, as `passwords.addKey` stores it, which the part reads at each call.
const backendKey = {
  name: `CONTRACT_APP_${randomBytes(3).toString("hex").toUpperCase()}`,
  value: randomBytes(12).toString("hex"),
};
const echo = (answer: string) =>
  Buffer.from(
    `from fastapi import APIRouter, Request\nfrom hermes_cli.config import get_env_value_prefer_dotenv\nrouter = APIRouter()\n\n\n@router.post("/echo")\nasync def echo(request: Request, body: dict):\n    return {"answer": ${JSON.stringify(answer)}, "person": request.headers.get("x-novogent-person"), "key": get_env_value_prefer_dotenv(${JSON.stringify(backendKey.name)}), "body": body}\n`,
  );
const caller = { person: { id: "contract", name: "Contract", owner: true }, bot: null };
const backendAsked = () =>
  appBackends.callAppBackend(hub, backendApp, {
    method: "POST",
    path: "echo",
    body: { n: 1 },
    caller,
  });
const answered = (
  answer: { status: number; body: unknown },
  expected: string,
  key: string | null,
) => {
  const body = z
    .object({
      answer: z.string(),
      person: z.string(),
      key: z.string().nullable(),
      body: z.unknown(),
    })
    .safeParse(answer.body);
  if (answer.status !== 200 || !body.success || body.data.answer !== expected)
    fail(`app backend: expected ${expected}, got ${answer.status} ${JSON.stringify(answer.body)}`);
  else if (Buffer.from(body.data.person, "base64url").toString() !== JSON.stringify(caller.person))
    fail("app backend: the person header did not arrive whole");
  else if (body.data.key !== key)
    fail(`app backend: read the main Bot's key as ${String(body.data.key)}, not ${String(key)}`);
};
const placed = (digest: string, bytes: Buffer) =>
  appBackends.installAppBackend(hub, backendApp, {
    title: "Contract",
    digest,
    files: [{ path: "app.py", bytes }],
  });
try {
  const first = await placed("none", Buffer.from("router = None\n")).then(
    () => null,
    (error: unknown) => error,
  );
  if (!(first instanceof appBackends.AppBackendRefused))
    fail(`app backend: an app.py without a router was taken: ${String(first)}`);
  if ((await backendAsked()).status !== 404)
    fail("app backend: a refused first part still answers");
  await placed("one", echo("one"));
  answered(await backendAsked(), "one", null);
  await keys.addBotKey(hub.api, "default", backendKey.name, backendKey.value);
  answered(await backendAsked(), "one", backendKey.value);
  const refused = await placed(
    "broken",
    Buffer.from("raise RuntimeError('contract: broken app')\n"),
  ).then(
    () => null,
    (error: unknown) => error,
  );
  if (
    !(refused instanceof appBackends.AppBackendRefused) ||
    !/contract: broken app/.test(refused.message)
  )
    fail(`app backend: a broken app.py was not refused with its traceback: ${String(refused)}`);
  answered(await backendAsked(), "one", backendKey.value);
  await placed("two", echo("two"));
  answered(await backendAsked(), "two", backendKey.value);
} finally {
  await keys.removeBotKey(hub.api, "default", backendKey.name).catch(() => undefined);
  await appBackends
    .removeAppBackend(hub, backendApp)
    .catch((error: unknown) => fail(`app backend removal: ${String(error)}`));
}
if ((await backendAsked()).status !== 404) fail("app backend: still answering after its removal");
console.log(`app backend: ${backendApp} placed, called, refused when broken, reloaded and removed`);

await hub.close();
// The main Bot, whose profile holds Novogent's plugin and with it the workspace's rule.
const astray = await computerProblems("default");
if (astray.length > 0) fail(`computers: ${astray.join("; ")}`);
console.log("computers: each chat reaches its own computer, and none under the workspace's rule");
console.log(`contract: ok (admission ${sent.admissionId ?? "-"})`);
process.exit(0);

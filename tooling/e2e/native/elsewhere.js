// What the workspace's owner does or sees on another device, by DO:
// `history` counts their messages in a chat of BOT that hold TEXT, over all topics with TOPICS=yes;
// `waiting` counts the decisions that wait whose title holds TEXT; `budget` reads the workspace's
// limit in cents, 0 without one; `secret` writes the message that has BOT ask for the key TEXT, and
// `key` says whether BOT holds it;
// `files` counts those of them that carry a file;
// `decide` answers the waiting decision whose title holds TEXT; `group` opens a conversation of ada
// and bora with the phone's companion and says TEXT there; `remove` takes the companion out of it;
// `approvals` sets how the policy has commands approved to TEXT and gives what it was before;
// `publish` publishes the app of media/phone-tool.html as the edition TEXT, `lines` counts the records
// it keeps and `unpublish` removes it; `raise` has BOT bring the decision TEXT to the owner;
// `goal` makes the goal TEXT, `card` a task on nobody and `settled` archives it;
// `count` says how many decisions and cards wait for a person; `say` writes TEXT to BOT;
// `rest` deletes BOT's routines named TEXT, which an earlier run may have left behind;
// `often` waits for BOT's routine TEXT and runs it every minute, which only a person may choose;
// `handOver` has BOT give bora the task TEXT for the goal, `scan` has it bring a code to scan; `room` opens a conversation of ada
// and bora with nobody else; `place` puts a file at PATH that holds TEXT, or media's file FROM, and
// `found` says where the working folder has files named TEXT; `person` reads the owner's own settings
// and `look` changes those that LOOK names; `level` sets which notes of BOT they hear to LEVEL;
// `dataset` puts data named TEXT, which BOT keeps, on the list of what the workspace relies on.
const call = (path, input) => {
  const answer = http.post(`${PEOPLE}/rpc/${path}`, { body: JSON.stringify({ input }) });
  if (!answer.ok) throw new Error(`${path}: ${answer.body}`);
  return json(answer.body);
};
const bot = (profile) => call("bots/list").find((each) => each.profileName === profile).id;

const say = (text) => call("bots/send", { botId: bot(BOT), text });
const put = (query) => {
  const answer = http.post(`${PEOPLE}/file?${query}`, {
    body: typeof TEXT === "undefined" ? "" : TEXT,
  });
  if (!answer.ok) throw new Error(answer.body);
  output.placed = answer.body;
};

const acts = {
  history() {
    const botId = bot(BOT);
    const topics = TOPICS === "yes" ? call("topics/list", { botId }).map(({ id }) => id) : [null];
    const counts = topics.map((topic) => {
      const { items } = call("bots/history", { botId, ...(topic ? { topic } : {}), limit: 100 });
      return items.filter((item) => item.role === "user" && item.text.includes(TEXT)).length;
    });
    output.said = counts.reduce((sum, each) => sum + each, 0);
    output.chats = counts.filter((each) => each > 0).length;
  },
  files() {
    const { items } = call("bots/history", { botId: bot(BOT), limit: 100 });
    const sent = items.filter((item) => item.role === "user" && item.text.includes(TEXT));
    output.files = sent.filter((item) => (item.attachments || []).length > 0).length;
  },
  secret() {
    const input = JSON.stringify({ botId: bot(BOT), name: TEXT });
    output.ask = `Read my notes [[scenario: secret passwords.addKey|${input}|value|Notes key]]`;
  },
  key() {
    const keys = call("passwords/keys", { botId: bot(BOT) });
    output.kept = JSON.stringify(keys).includes(TEXT);
  },
  budget() {
    const rule = call("budget/state").rules.find((each) => !each.botId && !each.team);
    output.budget = rule ? rule.limitCents : 0;
  },
  waiting() {
    const { decisions } = call("company/waiting");
    output.waiting = decisions.filter((each) => each.title && each.title.includes(TEXT)).length;
  },
  decide() {
    const { decisions } = call("company/waiting");
    const found = decisions.find((each) => each.title && each.title.includes(TEXT));
    if (!found) throw new Error("No such decision waits");
    call("company/answer", { id: found.id, choice: found.options[0].id });
  },
  group() {
    const botIds = [bot("ada"), bot("bora")];
    const people = call("shared/people", { botIds }).filter((each) =>
      each.name.startsWith("Phone companion"),
    );
    const companion = people[people.length - 1];
    const made = call("groups/create", { name: TEXT, botIds, people: [companion.id] });
    // A message names the readers its writer saw.
    const { audience } = call("groups/get", { groupId: made.id });
    call("groups/send", {
      groupId: made.id,
      id: `phone-${Date.now()}`,
      text: TEXT,
      audience: audience.revision,
    });
    output.group = made.id;
    output.companion = companion.id;
  },
  approvals() {
    const { policy, updatedAt } = call("company/policy");
    output.approvals = policy.approvalMode;
    if (policy.approvalMode !== TEXT)
      call("company/setPolicy", { policy: { ...policy, approvalMode: TEXT }, updatedAt });
  },
  publish() {
    put(`path=apps/phone-tool.html&from=phone-tool.html&edition=${TEXT}`);
    call("apps/publish", { page: "apps/phone-tool.html" });
  },
  lines() {
    const { records } = call("apps/records/list", { app: "phone-tool", collection: "lines" });
    output.lines = records.map(({ data }) => data.text).join(",");
  },
  unpublish() {
    call("apps/remove", { name: "phone-tool" });
  },
  raise() {
    say(`Ask me first [[scenario: escalate ${TEXT}|60]]`);
    const until = Date.now() + 60000;
    while (!output.decision && Date.now() < until) {
      const { decisions } = call("company/waiting");
      const found = decisions.find((each) => each.title === TEXT);
      if (found) output.decision = found.id;
    }
    if (!output.decision) throw new Error("The decision never came");
  },
  goal() {
    output.goal = call("goals/save", {
      title: TEXT,
      target: 5,
      unit: "towns",
      sourceFile: null,
    }).id;
  },
  card() {
    output.card = call("board/create", { title: TEXT, botId: null }).id;
  },
  settled() {
    call("board/move", { id: output.card, to: "archived" });
  },
  count() {
    output.count = call("company/waiting").decisions.length + call("hub/board").blocked.length;
  },
  rest() {
    const botId = bot(BOT);
    for (const { id, name } of call("routines/list", { botId }).routines)
      if (name === TEXT) call("routines/remove", { botId, routineId: id });
  },
  often() {
    const botId = bot(BOT);
    const until = Date.now() + 60000;
    let found;
    while (!found && Date.now() < until)
      found = call("routines/list", { botId }).routines.find((each) => each.name === TEXT);
    if (!found) throw new Error("The routine never came");
    call("routines/update", { botId, routineId: found.id, when: { kind: "every", minutes: 1 } });
  },
  handOver() {
    say(`Hand it over [[scenario: hand-off ${bot("bora")}|${TEXT}|${output.goal}]]`);
  },
  scan() {
    const input = JSON.stringify({ botId: bot("bora"), mode: "spare" });
    say(`Connect it [[scenario: scan messaging.whatsAppStart|${input}]]`);
  },
  say() {
    say(TEXT);
  },
  room() {
    output.room = call("groups/create", {
      name: "Owners only",
      botIds: [bot("ada"), bot("bora")],
      people: [],
    }).id;
  },
  place() {
    put(`path=${encodeURIComponent(PATH)}${typeof FROM === "undefined" ? "" : `&from=${FROM}`}`);
  },
  found() {
    output.found = call("files/search", { query: TEXT })
      .entries.map(({ path }) => path)
      .join(",");
  },
  level() {
    call("notifications/setBot", { botId: bot(BOT), level: LEVEL });
  },
  look() {
    call("settings/setAppearance", JSON.parse(LOOK));
  },
  person() {
    const appearance = call("settings/appearance");
    output.lookout = appearance.lookout;
    output.language = appearance.language;
  },
  dataset() {
    const made = call("data/save", {
      title: TEXT,
      about: "Every supplier with its prices",
      source: "The suppliers' price mails",
      keeper: bot(BOT),
      validHours: 36,
    });
    output.dataset = made.id;
  },
  remove() {
    call("shared/remove", { id: output.group, userId: output.companion });
  },
};
acts[DO]();

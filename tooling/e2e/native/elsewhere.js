// What the workspace's owner does or sees on another device, by DO:
// `history` counts their messages in a chat of BOT that hold TEXT, over all topics with TOPICS=yes;
// `files` counts those of them that carry a file;
// `decide` answers the waiting decision whose title holds TEXT; `group` opens a conversation of ada
// and bora with the phone's companion and says TEXT there; `remove` takes the companion out of it.
const call = (path, input) => {
  const answer = http.post(`${PEOPLE}/rpc/${path}`, { body: JSON.stringify({ input }) });
  if (!answer.ok) throw new Error(`${path}: ${answer.body}`);
  return json(answer.body);
};
const bot = (profile) => call("bots/list").find((each) => each.profileName === profile).id;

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
  remove() {
    call("shared/remove", { id: output.group, userId: output.companion });
  },
};
acts[DO]();

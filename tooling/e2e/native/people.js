// Has the workspace's owner do ACTION on another device: `pair` answers with a link, `member`
// with one for a new person who may only write to the Bot ada, `companion` with one for a person who
// may write to ada and bora, `approve?code=` approves the code the
// app shows, and `close` signs every other device out. `enroll`, `show` and
// `leave` give the phone a face, finger or passcode, show it, and take it away. `switcher` opens
// Android's app switcher, for which Maestro has no key. `cut` and `join` take an Android phone off
// the network and bring it back. `home` answers with a link to the server at a second
// address, whose updates are a stand-in's, `shut` closes that address, and `restart` restarts the
// server.
const answer = http.post(
  `${PEOPLE}/${ACTION}${ACTION === "approve" ? `?code=${maestro.copiedText}` : ""}`,
  { body: "" },
);
if (!answer.ok) throw new Error(`${ACTION}: ${answer.body}`);
output.link = answer.body;

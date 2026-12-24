// Has the workspace's owner do ACTION on another device: `pair` answers with a link, `approve?code=`
// approves the code the app shows, and `close` signs every other device out. `enroll`, `show` and
// `leave` give the phone a face, finger or passcode, show it, and take it away. `switcher` opens
// Android's app switcher, for which Maestro has no key.
const answer = http.post(
  `${PEOPLE}/${ACTION}${ACTION === "approve" ? `?code=${maestro.copiedText}` : ""}`,
  { body: "" },
);
if (!answer.ok) throw new Error(`${ACTION}: ${answer.body}`);
output.link = answer.body;

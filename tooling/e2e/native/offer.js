// Has the workspace's server offer the phone app the code named CODE from now on.
const answer = http.post(`${OFFERS}/${CODE}`, { body: "" });
if (!answer.ok) throw new Error(`No code named ${CODE}: ${answer.status}`);

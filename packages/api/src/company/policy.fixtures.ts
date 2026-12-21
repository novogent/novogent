/** A Hermes API host and prompt refresh command for policy delivery tests. */
export const FAKE_HERMES = `#!/usr/bin/env node
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
const log = (entry) => process.env.HERMES_FAKE_LOG && appendFileSync(process.env.HERMES_FAKE_LOG, JSON.stringify(entry) + "\\n");
const argv = process.argv.slice(2);
if (argv.includes("plugins") && argv.includes("list")) {
  console.log(JSON.stringify([{name:"novogent",status:"enabled"}]));
  process.exit(0);
}
if (argv.includes("refresh-prompts")) {
  log({ key: "refresh", profile: argv[argv.indexOf("-p") + 1] });
  console.log(JSON.stringify({ epoch: 1, sessions: 1 }));
  process.exit(0);
}
const server = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    const url = new URL(request.url, "http://hermes");
    const profile = url.searchParams.get("profile");
    log({ key: request.method + " " + url.pathname, profile, body: body ? JSON.parse(body) : null });
    const refused = profile === process.env.HERMES_FAKE_REFUSE;
    response.writeHead(refused ? 500 : 200, { "content-type": "application/json" });
    const result = url.pathname === "/api/profiles"
      ? { profiles: [{ name: "default", path: process.env.HERMES_HOME, is_default: true }] }
      : url.pathname === "/api/plugins/novogent/health" ? {ok:true,plugin:"novogent",version:"0.1.0"}
      : url.pathname === "/api/plugins/novogent/capabilities" ? {plugin:"novogent",version:"0.1.0",modules:["files","authority","budget"]}
      : url.pathname === "/api/files" ? {entries:[],path:".",root:process.env.HERMES_HOME}
      : url.pathname === "/api/plugins/novogent/files/counts" ? {counts:{}}
      : url.pathname === "/api/analytics/usage" ? {daily:[]}
      : url.pathname === "/api/analytics/models" ? {models:[]}
      : url.pathname === "/api/cron/jobs" ? [] : { ok: true };
    response.end(JSON.stringify(refused ? { detail: "refused" } : result));
  });
});
server.listen(0, "127.0.0.1", () => console.log("HERMES_BACKEND_READY port=" + server.address().port));
process.on("SIGTERM", () => process.exit(0));
`;

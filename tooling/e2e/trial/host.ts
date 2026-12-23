// The workspace of a desktop trial (.github/workflows/desktop-trial.yml): the smoke stack on a new
// development Hermes, behind https on another name, as the finished app needs it. It writes what
// the app's half (client.ts) needs into TRIAL_DIR and stops once that half has written `done`.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { join } from "node:path";
import { createServer } from "node:tls";

const dir = process.env.TRIAL_DIR;
if (!dir || !process.env.NOVOGENT_WEB_DIR)
  throw new Error("TRIAL_DIR and NOVOGENT_WEB_DIR are needed");
const PORT = 8443;
const LIMIT_MS = 25 * 60_000;
const origin = `https://novogent.test:${PORT}`;
process.env.TRUSTED_ORIGINS = origin;
process.env.NOVOGENT_SMOKE_HERMES = "smoke-1";

// The paths and the workspace are chosen as the modules load, so they load after the settings.
const { prepareWorkspace } = await import("../src/workspaces.ts");
const { startStack } = await import("../src/stack/stack.ts");
const { createBot, createOwner, newCredentials } = await import("../src/account.ts");

// The stack takes a server's "OK" for its start; one that serves the web app answers with the page.
const fetched = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const response = await fetched(input, init);
  if (!/^http:\/\/localhost:\d+\/$/.test(String(input)) || !response.ok) return response;
  return (await response.clone().text()).includes("/@vite/client") ? response : new Response("OK");
};

await prepareWorkspace("smoke-1");
const stack = await startStack({
  webMode: "dev",
  logDir: join(dir, "logs"),
  buildDir: join(dir, "build"),
});
const proxy = createServer(
  { key: readFileSync(join(dir, "key.pem")), cert: readFileSync(join(dir, "cert.pem")) },
  (socket) => {
    const server = connect(Number(new URL(stack.server).port), "localhost");
    socket.pipe(server).pipe(socket);
    socket.on("error", () => server.destroy());
    server.on("error", () => socket.destroy());
  },
).listen(PORT, "0.0.0.0");
try {
  const { cookies } = await createOwner(stack, newCredentials()).session();
  const name = `trial-${Date.now().toString(36)}`;
  const bot = await createBot(
    stack,
    { profileName: name, name, hue: 200, role: "", soul: "" },
    cookies,
  );
  writeFileSync(join(dir, "workspace.json"), JSON.stringify({ origin, cookies, bot }));
  console.log("trial: the workspace is ready");
  for (const end = Date.now() + LIMIT_MS; !existsSync(join(dir, "done")) && Date.now() < end;)
    await new Promise((wake) => setTimeout(wake, 1_000));
} finally {
  rmSync(join(dir, "workspace.json"), { force: true });
  proxy.close();
  await stack.stop();
}
process.exit();

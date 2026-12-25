import { trustSystemCertificates } from "@novogent/installer/certificates";

import { ENV } from "./env.server";
import { failureText } from "./request-gate";
import { startWorkspaceServer } from "./workspace-server";

// Work nobody waits for can fail on what a caller sent; that one failure is logged, and the server
// goes on for everyone else. An exception thrown outside a promise still ends it.
process.on("unhandledRejection", (reason) => console.error(failureText(reason)));

trustSystemCertificates();
const server = await startWorkspaceServer(ENV);
console.log(`Server is running on http://localhost:${server.port}`);

async function shutDown() {
  await server.close();
  process.exit(0);
}
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void shutDown());

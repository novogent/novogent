import { ENV } from "./env.server";
import { startWorkspaceServer } from "./workspace-server";

const server = await startWorkspaceServer(ENV);
console.log(`Server is running on http://localhost:${server.port}`);

async function shutDown() {
  await server.close();
  process.exit(0);
}
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void shutDown());

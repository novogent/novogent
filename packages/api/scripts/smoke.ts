// End-to-end smoke test against a running dev server (pnpm run dev:server) and the dev Hermes:
// signs a throwaway member up through an invitation (random credentials, never printed or
// stored), lists the Bots, sends a message to one Bot and waits for the streamed reply.
// Novogent has no public sign-up, so the superadmin makes the invitation on the Invitations screen:
//   SMOKE_INVITATION='<invitation link>' pnpm --filter @novogent/api smoke [botId]
import { randomBytes } from "node:crypto";

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

import type { AppRouterClient } from "../src/routers/index";

const server = process.env.SERVER_URL ?? "http://localhost:5731";
const origin = process.env.CORS_ORIGIN ?? "http://localhost:5732";
const botId = process.argv[2] ?? "ada";

const link = process.env.SMOKE_INVITATION ?? "";
const invitation = URL.canParse(link) ? (new URL(link).searchParams.get("invite") ?? "") : link;
if (!invitation) {
  console.error(
    "smoke: set SMOKE_INVITATION to an invitation link from the Invitations screen; there is no public sign-up.",
  );
  process.exit(2);
}

const email = `smoke-${randomBytes(6).toString("hex")}@example.test`;
const signUp = await fetch(`${server}/api/auth/sign-up/email`, {
  method: "POST",
  headers: { "content-type": "application/json", origin },
  body: JSON.stringify({
    email,
    password: randomBytes(24).toString("base64url"),
    name: "Smoke",
    invitation,
  }),
});
if (!signUp.ok) throw new Error(`sign-up failed: ${signUp.status} ${await signUp.text()}`);
const cookie = signUp.headers
  .getSetCookie()
  .map((c) => c.split(";")[0])
  .join("; ");

const client: AppRouterClient = createORPCClient(
  new RPCLink({ url: `${server}/rpc`, headers: { cookie, origin } }),
);

const bots = await client.bots.list();
console.log(`bots: ${bots.map((b) => b.id).join(", ")}`);
const before = await client.bots.history({ botId, limit: 10 });
console.log(`history: ${before.length} messages`);

const controller = new AbortController();
const stream = await client.bots.events({ botId }, { signal: controller.signal });
const text = `smoke ${new Date().toISOString()}`;
await client.bots.send({ botId, text });

let deltas = 0;
const timer = setTimeout(() => controller.abort(), 90_000);
for await (const event of stream) {
  if (event.type === "text.delta") deltas++;
  if (event.type === "turn.complete") {
    console.log(`reply (${event.status}, ${deltas} deltas): ${event.text}`);
    break;
  }
}
clearTimeout(timer);
controller.abort();

const after = await client.bots.history({ botId, limit: 10 });
const last = after.at(-1);
console.log(`history: ${after.length} messages; last: ${last?.role}: ${last?.text}`);
if (!last || last.role !== "assistant" || !last.text.includes(text)) {
  console.error("smoke: FAIL");
  process.exit(1);
}
console.log("smoke: ok");
process.exit(0);

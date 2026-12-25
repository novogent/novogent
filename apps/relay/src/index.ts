import { readFileSync } from "node:fs";

import { serve } from "@hono/node-server";
import { z } from "zod";

import { Addresses } from "./address.ts";
import { Apple } from "./apple.ts";
import { createRelay } from "./relay.ts";

const env = z
  .object({
    /** The public https origin phones and servers reach the relay at, without a path. */
    RELAY_ORIGIN: z.url().refine((value) => new URL(value).origin === value),
    /** The path of Apple's `.p8` push key, outside the repository and readable by its owner alone. */
    APNS_KEY_FILE: z.string().min(1),
    APNS_KEY_ID: z.string().regex(/^[A-Z0-9]{10}$/),
    APNS_TEAM_ID: z.string().regex(/^[A-Z0-9]{10}$/),
    APNS_TOPIC: z.string().default("com.novogent.bot"),
    PORT: z.coerce.number().int().default(5760),
    HOST: z.string().default("127.0.0.1"),
  })
  .parse(process.env);

const key = readFileSync(env.APNS_KEY_FILE, "utf8");
const apple = new Apple({
  key,
  keyId: env.APNS_KEY_ID,
  teamId: env.APNS_TEAM_ID,
  topic: env.APNS_TOPIC,
});
const app = createRelay({
  origin: env.RELAY_ORIGIN,
  // Addresses are sealed with a key derived from Apple's, so there is one secret to keep.
  addresses: new Addresses(key),
  send: (note) => apple.send(note),
  log: (line) => console.error(line),
});

const server = serve({ fetch: app.fetch, port: env.PORT, hostname: env.HOST }, ({ port }) =>
  console.log(`The relay is listening on ${env.HOST}:${port}`),
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    apple.close();
    server.close(() => process.exit(0));
  });

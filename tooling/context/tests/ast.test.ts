import { describe, expect, it } from "vitest";

import { extractFile } from "../src/index/ast";

const ROUTER = `
import { eventIterator } from "@orpc/server";
import { z } from "zod";

import { protectedProcedure, publicProcedure, rateLimit } from "../index";
import { botSchema, chatEventSchema } from "../schemas/bots";
import { adminRouter } from "./admin";

const botInput = z.object({ botId: z.string() });

/** Bot procedures. */
export const botsRouter = {
  /** Every Bot of this company. */
  list: protectedProcedure.output(z.array(botSchema)).handler(async () => []),
  send: protectedProcedure
    .use(rateLimit)
    .input(botInput.extend({ text: z.string().min(1) }))
    .output(z.object({ accepted: z.boolean() }))
    .handler(async () => ({ accepted: true })),
  events: protectedProcedure
    .input(botInput)
    .output(eventIterator(chatEventSchema))
    .handler(async function* () {}),
  settings: {
    read: publicProcedure.handler(() => ({})),
  },
  adminRouter,
  ...adminRouter,
  helper: notAProcedure,
};

export const healthCheck = publicProcedure.handler(() => "OK");
`;

const SCHEMA = `
import { sql } from "drizzle-orm";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

/** People who sign in. Owned by better-auth. */
export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(sql\`(unixepoch())\`),
});
export type User = typeof user.$inferSelect;
export { user as person } from "./other";
export * from "./auth";
`;

describe("extractFile", () => {
  it("reads oRPC procedures with their base, middleware, schemas, stream flag and doc", () => {
    const record = extractFile("packages/api/src/routers/bots.ts", ROUTER);
    const byKey = Object.fromEntries(record.procedures.map((p) => [`${p.router}.${p.key}`, p]));
    expect(Object.keys(byKey).sort()).toEqual([
      "botsRouter.events",
      "botsRouter.list",
      "botsRouter.send",
      "botsRouter.settings.read",
      "healthCheck.",
    ]);
    expect(byKey["botsRouter.list"]).toMatchObject({
      base: "protectedProcedure",
      output: "z.array(botSchema)",
      stream: false,
      doc: "Every Bot of this company.",
    });
    expect(byKey["botsRouter.send"]).toMatchObject({
      middleware: ["rateLimit"],
      input: "botInput.extend({ text: z.string().min(1) })",
      output: "z.object({ accepted: z.boolean() })",
    });
    expect(byKey["botsRouter.events"]).toMatchObject({
      input: "botInput",
      output: "eventIterator(chatEventSchema)",
      stream: true,
    });
    expect(byKey["botsRouter.settings.read"]?.base).toBe("publicProcedure");
    expect(byKey["healthCheck."]?.base).toBe("publicProcedure");
  });

  it("records nested router references, shorthands and spreads, but not plain values", () => {
    const record = extractFile("packages/api/src/routers/bots.ts", ROUTER);
    expect(record.routerRefs.map((ref) => [ref.key, ref.target])).toEqual([
      ["adminRouter", "adminRouter"],
      ["", "adminRouter"],
      ["helper", "notAProcedure"],
    ]);
    const plain = extractFile(
      "packages/i18n/src/index.ts",
      `import { en } from "./en"; export const resources = { en: { translation: en } };`,
    );
    expect(plain.routerRefs).toEqual([]);
    expect(plain.procedures).toEqual([]);
  });

  it("reads SQLite table declarations, exports with docs, re-exports and stars", () => {
    const record = extractFile("packages/db/src/schema/auth.ts", SCHEMA);
    expect(record.tableDeclarations).toEqual([{ symbol: "user", name: "user", line: 6 }]);
    expect(record.exports.find((entry) => entry.name === "user")?.doc).toBe("People who sign in.");
    expect(record.exports.find((entry) => entry.name === "User")?.kind).toBe("type");
    expect(record.exports.find((entry) => entry.name === "person")).toMatchObject({
      kind: "reexport",
      source: "user",
      from: "./other",
    });
    expect(record.exports.find((entry) => entry.kind === "star")?.from).toBe("./auth");
  });

  it("names a default export after its declaration so callers and impact meet one record", () => {
    const record = extractFile(
      "apps/native/app/index.tsx",
      `export default function Home() { return null; }`,
    );
    expect(record.exports).toEqual([
      expect.objectContaining({ name: "Home", kind: "function" }),
      expect.objectContaining({ name: "default", kind: "reexport", source: "Home" }),
    ]);
    const assigned = extractFile("apps/web/src/a.ts", `const config = {}; export default config;`);
    expect(assigned.exports).toEqual([
      expect.objectContaining({ name: "default", kind: "reexport", source: "config" }),
    ]);
  });

  it("keeps table writes and ignores Map#delete only once definitions resolve", () => {
    const record = extractFile(
      "packages/x/src/a.ts",
      `import { session } from "./schema"; const m = new Map(); const key = "k"; m.delete(key); db.insert(session).values({});`,
    );
    expect(record.writes.map((write) => [write.local, write.op])).toEqual([
      ["key", "delete"],
      ["session", "insert"],
    ]);
  });

  it("parses JavaScript modules too", () => {
    const record = extractFile(
      "tooling/scripts/src/heavy-lock.mjs",
      `import { join } from "node:path";\n/** The lock directory. */\nexport const lockDirectory = (root) => join(root, ".cache");\n`,
    );
    expect(record.exports).toEqual([
      expect.objectContaining({ name: "lockDirectory", doc: "The lock directory." }),
    ]);
    expect(record.calls).toContainEqual(
      expect.objectContaining({ from: "lockDirectory", to: "join", kind: "call" }),
    );
  });
});

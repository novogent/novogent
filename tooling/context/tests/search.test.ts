import { describe, expect, it } from "vitest";

import { findCommand, symbolCommand } from "../src/commands";
import type { ContextIndex, FileRecord } from "../src/index/types";
import { search, tokenize, type SearchHit } from "../src/query/search";
import { file, fixture } from "./fixtures/context-index";

const CHAT = "packages/core/src/chat.ts";
const ICONS = "packages/ui/src/components/icons.tsx";
const ROUTER = "packages/api/src/routers/bots.ts";

const record = (
  path: string,
  exports: FileRecord["exports"],
  procedures: FileRecord["procedures"] = [],
): FileRecord => file(path, { exports, procedures });

const index: ContextIndex = {
  ...fixture.index,
  files: {
    [CHAT]: record(CHAT, [
      {
        name: "chatReducer",
        kind: "function",
        line: 4,
        endLine: 9,
        doc: "Pure reducer shared by every client: history and live events to chat state.",
      },
      { name: "sendMessageNow", kind: "const", line: 12, endLine: 20 },
      { name: "messageFormatter", kind: "const", line: 22, endLine: 30 },
    ]),
    [ICONS]: record(ICONS, [{ name: "ChatBubble", kind: "const", line: 1, endLine: 1 }]),
    [ROUTER]: record(
      ROUTER,
      [],
      [
        {
          router: "botsRouter",
          key: "send",
          base: "protectedProcedure",
          middleware: [],
          input: "botInput.extend({ text: z.string() })",
          stream: false,
          doc: "Sends a user message to the Bot Chat.",
          file: ROUTER,
          line: 40,
          endLine: 46,
          path: "bots.send",
        },
      ],
    ),
    "packages/core/src/chat.test.ts": record("packages/core/src/chat.test.ts", [
      { name: "chatReducerFixture", kind: "const", line: 1, endLine: 1 },
    ]),
  },
};

const names = (hits: SearchHit[]): string[] => hits.map((hit) => hit.name);

describe("search", () => {
  it("splits identifiers and folds common suffixes", () => {
    expect(tokenize("sendMessage")).toEqual(tokenize("sending messages"));
    expect(tokenize("HTTPServerError")).toEqual(["http", "server", "error"]);
    expect(tokenize("where is the bot_chat")).toEqual(["bot", "chat"]);
  });

  it("ranks documents matching every word above those matching one", () => {
    const { hits } = search(index, "send message");
    expect(names(hits).slice(0, 2).sort()).toEqual(["bots.send", "sendMessageNow"]);
    expect(names(hits).indexOf("messageFormatter")).toBeGreaterThan(1);
  });

  it("puts an exact name first and skips test files", () => {
    const { hits } = search(index, "sendMessageNow");
    expect(hits[0]?.name).toBe("sendMessageNow");
    expect(names(search(index, "fixture").hits)).not.toContain("chatReducerFixture");
  });

  it("restricts by kind and caps the result", () => {
    const routes = search(index, "send", { kinds: ["route"] }).hits;
    expect(routes.map((hit) => hit.kind)).toEqual(["route"]);
    expect(search(index, "chat", { limit: 1 }).hits).toHaveLength(1);
  });

  it("renders hits with their follow-up query and reports a miss", () => {
    const ctx = { ...fixture, index };
    const found = findCommand(ctx, "chat reducer");
    expect(found.ok).toBe(true);
    expect(found.text).toContain("chatReducer");
    expect(found.text).toContain(`${CHAT}:4`);
    expect(found.text).toContain("next: ctx symbol");
    expect(findCommand(ctx, "zzz").ok).toBe(false);
  });

  it("suggests near names when an exact lookup misses", () => {
    const result = symbolCommand({ ...fixture, index }, "sendMessage");
    expect(result.ok).toBe(false);
    expect(result.text).toContain("did you mean: sendMessageNow");
  });
});

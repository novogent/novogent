import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { beforeAll, describe, expect, it } from "vitest";

import { createServer, type IndexProvider } from "../src/mcp";
import { fixture } from "./fixtures/context-index";

const provider: IndexProvider = { get: () => Promise.resolve(fixture) };

let client: Client;

const callText = async (
  name: string,
  args: Record<string, unknown>,
): Promise<{ text: string; isError: boolean }> => {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as { type: string; text?: string }[];
  return {
    text: content.map((part) => part.text ?? "").join("\n"),
    isError: result.isError === true,
  };
};

beforeAll(async () => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "ctx-test", version: "0" });
  await Promise.all([
    createServer(provider).connect(serverTransport),
    client.connect(clientTransport),
  ]);
});

describe("ctx MCP server", () => {
  it("exposes every ctx command as a described ctx_ tool", async () => {
    expect(client.getServerVersion()?.name).toBe("novogent-ctx");
    const { tools } = await client.listTools();
    const names = tools.map((tool) => tool.name).sort();
    expect(names).toEqual([
      "ctx_adr",
      "ctx_callees",
      "ctx_callers",
      "ctx_check",
      "ctx_consumers",
      "ctx_find",
      "ctx_impact",
      "ctx_pattern",
      "ctx_promote",
      "ctx_recall",
      "ctx_remember",
      "ctx_retire",
      "ctx_stats",
      "ctx_symbol",
      "ctx_table",
      "ctx_twins",
      "ctx_unit",
      "ctx_verify",
    ]);
    // A description that does not say when to call it leaves the model guessing.
    for (const tool of tools) {
      expect(tool.description ?? "").toMatch(/[Cc]all this|Record a/);
      expect(tool.inputSchema.properties).toHaveProperty("format");
    }
  });

  it("answers ctx_stats from the live index", async () => {
    const { text, isError } = await callText("ctx_stats", {});
    expect(isError).toBe(false);
    expect(text).toContain("units 1, files 4, tables 1, procedures 1");
  });

  it("returns a pattern exemplar as text and as records", async () => {
    const rendered = await callText("ctx_pattern", {
      idOrPath: "fixture-exemplar",
    });
    expect(rendered.isError).toBe(false);
    expect(rendered.text).toContain("tooling/context/src/commands.ts");

    const json = await callText("ctx_pattern", {
      idOrPath: "fixture-exemplar",
      format: "json",
    });
    expect(JSON.parse(json.text)).toMatchObject({ id: "fixture-exemplar" });
  });

  it("flags an unknown table as a tool error instead of an empty answer", async () => {
    const { text, isError } = await callText("ctx_table", {
      name: "no_such_table",
    });
    expect(isError).toBe(true);
    expect(text).toBe('no table matches "no_such_table"');
  });

  it("serves a procedure path through ctx_consumers", async () => {
    const { text, isError } = await callText("ctx_consumers", { target: "widgets.list" });
    expect(isError).toBe(false);
    expect(text).toContain("# procedure widgets.list");
  });

  it("rejects a call whose arguments do not match the schema", async () => {
    const { text, isError } = await callText("ctx_table", {});
    expect(isError).toBe(true);
    expect(text).toContain("name");
  });
});

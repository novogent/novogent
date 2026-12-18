import { describe, expect, it } from "vitest";

import { consoleInRuntime } from "../../../src/checks/console-in-runtime";
import { filterAccepts, messages, runCheck } from "../../helpers/run-check";

const CONNECTION = "packages/hermes/src/connection.ts";

describe("console-in-runtime", () => {
  it("reads package source, not apps, scripts or tests", () => {
    expect(filterAccepts(consoleInRuntime, CONNECTION)).toBe(true);
    expect(filterAccepts(consoleInRuntime, "packages/core/src/react/use-bot-chat.ts")).toBe(true);
    expect(filterAccepts(consoleInRuntime, "apps/server/src/index.ts")).toBe(false);
    expect(filterAccepts(consoleInRuntime, "packages/hermes/scripts/contract.ts")).toBe(false);
    expect(filterAccepts(consoleInRuntime, "packages/core/src/chat.test.ts")).toBe(false);
  });

  it("allows a log callback the caller passes in and a marked call", () => {
    const violations = runCheck(consoleInRuntime, {
      relativePath: CONNECTION,
      content: [
        "export class BotConnection {",
        "  constructor(private readonly options: { log?: (line: string) => void }) {}",
        "  private log(line: string): void {",
        "    this.options.log?.(line);",
        "  }",
        "  warnOnce(): void {",
        "    // @allow-console: printed once before the logger exists",
        '    console.warn("starting");',
        "  }",
        "}",
      ].join("\n"),
    });
    expect(violations).toEqual([]);
  });

  it("refuses a console call in package runtime code", () => {
    const violations = runCheck(consoleInRuntime, {
      relativePath: CONNECTION,
      content: 'export function connect() {\n  console.log("connect failed");\n}\n',
    });
    expect(messages(violations)).toEqual(["console.log() in package runtime code."]);
    expect(violations[0]?.line).toBe(2);
  });
});

import { describe, expect, it } from "vitest";

import { corePlatformFree } from "../../../src/checks/core-platform-free";
import { filterAccepts, messages, runCheck } from "../../helpers/run-check";

const HOOK = "packages/core/src/react/use-bot-chat.ts";

describe("core-platform-free", () => {
  it("reads packages/core source, not its node --test files", () => {
    expect(filterAccepts(corePlatformFree, HOOK)).toBe(true);
    expect(filterAccepts(corePlatformFree, "packages/core/src/chat.ts")).toBe(true);
    expect(filterAccepts(corePlatformFree, "packages/core/src/chat.test.ts")).toBe(false);
    expect(filterAccepts(corePlatformFree, "packages/ui/src/components/button.tsx")).toBe(false);
  });

  it("allows react, API type imports and the zod contracts", () => {
    const violations = runCheck(corePlatformFree, {
      relativePath: HOOK,
      content: [
        'import type { AppRouterClient } from "@novogent/api/routers/index";',
        'import type { ChatEvent } from "@novogent/api/schemas/bots";',
        'import { chatMessageSchema } from "@novogent/api/schemas/bots";',
        'import { useCallback, useEffect, useReducer } from "react";',
        'import { chatReducer } from "../chat";',
        "export function useBotChat({ client }: { client: AppRouterClient }) {",
        "  const controller = new AbortController();",
        "  const options = { signal: controller.signal, window: 5 };",
        "  return { client, options, at: Date.now() };",
        "}",
      ].join("\n"),
    });
    expect(violations).toEqual([]);
  });

  it("refuses React Native, Expo, DOM, Node and server imports", () => {
    const violations = runCheck(corePlatformFree, {
      relativePath: HOOK,
      content: [
        'import { Platform } from "react-native";',
        'import * as SecureStore from "expo-secure-store";',
        'import { createPortal } from "react-dom";',
        'import { readFile } from "node:fs/promises";',
        'import { EventEmitter } from "events";',
        'import { createDb } from "@novogent/db";',
        'import { Hono } from "hono";',
      ].join("\n"),
    });
    expect(violations.map((v) => v.line)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(messages(violations)[0]).toContain("React Native");
    expect(messages(violations)[3]).toContain("Node");
  });

  it("refuses a value import of the API server code", () => {
    const violations = runCheck(corePlatformFree, {
      relativePath: HOOK,
      content: 'import { appRouter } from "@novogent/api/routers/index";\n',
    });
    expect(messages(violations)).toEqual([
      'Value import of "@novogent/api/routers/index" loads the API server code into every client.',
    ]);
  });

  it("refuses browser and Node globals, not same-named properties or locals", () => {
    const violations = runCheck(corePlatformFree, {
      relativePath: "packages/core/src/chat.ts",
      content: [
        "export const store = () => window.localStorage.getItem('x');",
        "export const env = () => process.env.NODE_ENV;",
        "export const label = (state: { document: string }) => state.document;",
      ].join("\n"),
    });
    expect(violations.map((v) => [v.line, v.message.match(/"(\w+)"/)?.[1]])).toEqual([
      [1, "window"],
      [2, "process"],
    ]);
  });
});

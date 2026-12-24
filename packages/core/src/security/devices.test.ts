import assert from "node:assert/strict";
import { test } from "node:test";

import { deviceKind } from "./devices.ts";

test("common browsers and systems are named, the browser that also claims another first", () => {
  const cases: Array<[string, ReturnType<typeof deviceKind>]> = [
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15",
      { app: "browser", browser: "Safari", system: "macOS" },
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      { app: "browser", browser: "Edge", system: "Windows" },
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      { app: "browser", browser: "Chrome", system: "Android" },
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
      { app: "browser", browser: "Chrome", system: "iOS" },
    ],
    [
      "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
      { app: "browser", browser: "Firefox", system: "Linux" },
    ],
  ];
  for (const [agent, kind] of cases) assert.deepEqual(deviceKind(agent), kind, agent);
});

test("the desktop app is told from the browser it is built on", () => {
  assert.deepEqual(
    deviceKind(
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) desktop/0.0.1 Chrome/140.0.0.0 Electron/45.5.0 Safari/537.36",
    ),
    { app: "desktop", browser: null, system: "Linux" },
  );
});

test("the phone app is told from the phone's browser", () => {
  assert.deepEqual(deviceKind("Novogent/0.0.7 (iPhone)"), {
    app: "phone",
    browser: null,
    system: "iOS",
  });
});

test("a missing or unknown agent names nothing", () => {
  assert.deepEqual(deviceKind(null), { app: "browser", browser: null, system: null });
  assert.deepEqual(deviceKind("curl/8.10.1"), { app: "browser", browser: null, system: null });
});

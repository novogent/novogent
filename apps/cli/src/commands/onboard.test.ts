import assert from "node:assert/strict";
import { test } from "node:test";

import { setupLink, type OnboardResult } from "@novogent/installer";
import { showInstallation } from "./onboard.ts";

test("the owner code is shown in the terminal and never handed to the browser's command line", () => {
  const done: OnboardResult = {
    home: "/home/ada/.novogent",
    port: 5731,
    url: "https://novogent.example.com",
    here: "http://localhost:5731",
    others: [],
    access: "local",
    ownerCode: "a-one-time-code",
    running: true,
  };
  const notes: string[] = [];
  const opened: string[] = [];
  const ui = {
    t: (key: string) => key,
    note: (body: string) => void notes.push(body),
    outro: () => undefined,
  };
  showInstallation(ui, done, (url) => opened.push(url));
  assert.deepEqual(opened, ["http://localhost:5731"]);
  assert.ok(notes.join("\n").includes(setupLink(done.url, "a-one-time-code")));

  // Nothing opens while no server runs.
  showInstallation(ui, { ...done, running: false }, (url) => opened.push(url));
  assert.equal(opened.length, 1);
});

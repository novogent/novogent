import assert from "node:assert/strict";
import { test } from "node:test";

import { appFit, takesCodeFrom } from "./app-fit.ts";

const fit = (app: string, version?: unknown, oldestApp?: unknown) =>
  appFit(app, { version, oldestApp }, "1.2.0");

test("an app and a server fit when each is new enough for the other", () => {
  assert.equal(fit("1.3.0", "1.2.0", "1.3.0"), "fits");
  assert.equal(fit("1.10.0", "2.0.0", "1.9.9"), "fits");
});

test("the one that is behind is the one that has to update", () => {
  assert.equal(fit("1.3.0", "1.1.9", "1.0.0"), "serverTooOld");
  assert.equal(fit("1.3.0", "1.4.0", "1.3.1"), "appTooOld");
});

test("a server that names no version, or one nobody can read, is too old", () => {
  assert.equal(fit("1.3.0"), "serverTooOld");
  assert.equal(fit("1.3.0", "1.4.0"), "serverTooOld");
  assert.equal(fit("1.3.0", "soon", "1.0.0"), "serverTooOld");
  assert.equal(fit("1.3.0", "1.4.0", 1), "serverTooOld");
});

test("the app leaves the server its code comes from only for a newer release", () => {
  assert.equal(takesCodeFrom("1.3.0", { version: "1.3.0" }, false), true);
  assert.equal(takesCodeFrom("1.3.0", { version: "1.3.0" }, true), false);
  assert.equal(takesCodeFrom("1.3.0", { version: "1.4.0" }, true), true);
  assert.equal(takesCodeFrom("1.3.0", { version: "1.2.9" }, false), false);
  assert.equal(takesCodeFrom("1.3.0", {}, false), false);
});

import assert from "node:assert/strict";
import { delimiter } from "node:path";
import { test } from "node:test";

import { mergePath, parseShellEnv } from "./login-shell.ts";

test("the shell's PATH and Hermes home come from between the marks only", () => {
  const output = [
    "Welcome back\nPATH=/greeting/bin\n",
    "__NOVOGENT_SHELL_ENV__",
    "HOME=/Users/someone\nPATH=/opt/homebrew/bin:/usr/bin\nHERMES_HOME=/Users/someone/.hermes\n",
    "__NOVOGENT_SHELL_ENV__",
    "PATH=/after/bin\n",
  ].join("");
  assert.deepEqual(parseShellEnv(output), {
    PATH: "/opt/homebrew/bin:/usr/bin",
    HERMES_HOME: "/Users/someone/.hermes",
  });
  assert.deepEqual(parseShellEnv("a shell that printed no marks"), {});
});

test("the shell's folders come first and none repeats", () => {
  const shell = ["/opt/homebrew/bin", "/usr/bin"].join(delimiter);
  const own = ["/usr/bin", "/bin"].join(delimiter);
  assert.equal(mergePath(shell, own), ["/opt/homebrew/bin", "/usr/bin", "/bin"].join(delimiter));
});

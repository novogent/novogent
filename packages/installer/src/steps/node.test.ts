import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { layoutOf } from "../layout.ts";
import { servicePath } from "../server-env.ts";
import { writeLauncher } from "./node.ts";

const posix = process.platform !== "win32";

/** A folder with a `node` that prints which folder it is and its arguments. */
function fakeNode(root: string, name: string): string {
  const folder = join(root, name, "bin");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "node"), `#!/bin/sh\necho "${name} $*"\n`, { mode: 0o755 });
  return folder;
}

test(
  "the launcher runs the Node Hermes reports now, else the one found at install",
  { skip: !posix },
  () => {
    const root = mkdtempSync(join(tmpdir(), "novogent-node-"));
    const installed = fakeNode(root, "node-26.12.1");
    const moved = fakeNode(root, "node-26.13.0");
    const hermes = join(root, "hermes");
    const layout = layoutOf(join(root, "home"));
    writeLauncher(layout, { source: "hermes", folder: installed, version: "26.12.1" }, hermes);

    // `hermes pm env node` after an update that moved Node.
    writeFileSync(hermes, `#!/bin/sh\nprintf '{\\n  "PATH": "${moved}"\\n}\\n'\n`, { mode: 0o755 });
    assert.equal(
      execFileSync(layout.node, ["serve", "--home", "x"], { encoding: "utf8" }).trim(),
      "node-26.13.0 serve --home x",
    );

    // Hermes does not answer: the folder found at install still runs.
    writeFileSync(hermes, "#!/bin/sh\nexit 1\n", { mode: 0o755 });
    assert.equal(
      execFileSync(layout.node, ["serve"], { encoding: "utf8" }).trim(),
      "node-26.12.1 serve",
    );
  },
);

test("the server's PATH starts with the Node's folder and leaves a running AppImage out", () => {
  const path = servicePath(
    { folder: "/opt/node/bin" },
    {
      PATH: ["/tmp/.mount_NeogenX/usr/bin", "/usr/bin", "/opt/node/bin"].join(":"),
      APPDIR: "/tmp/.mount_NeogenX",
    },
  );
  if (posix) assert.equal(path, "/opt/node/bin:/usr/bin");
});

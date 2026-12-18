import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { layoutOf } from "../layout.ts";
import { createTunnel } from "./cloudflare.ts";

// A stand-in `cloudflared` that knows one tunnel and, as the real one does, refuses to write a
// credentials file that already exists.
const SCRIPT = `#!/bin/sh
case "$*" in
  *" list "*) echo '[{"id": "tunnel-1", "name": "novogent-example"}]' ;;
  *" token "*)
    for last; do :; done
    while [ "$1" != "--cred-file" ]; do shift; done
    if [ -e "$2" ]; then echo "$2 already exists" >&2; exit 1; fi
    echo '{"TunnelID": "'"$last"'"}' > "$2" ;;
  *) exit 1 ;;
esac
`;

test(
  "an existing tunnel gets its credentials again over the ones already here",
  { skip: process.platform === "win32" },
  async (t) => {
    const home = mkdtempSync(join(tmpdir(), "novogent-tunnel-"));
    t.after(() => rmSync(home, { recursive: true, force: true }));
    const bin = join(home, "cloudflared");
    writeFileSync(bin, SCRIPT);
    chmodSync(bin, 0o755);
    const layout = layoutOf(home);

    assert.deepEqual(await createTunnel(bin, layout, "novogent-example"), {
      id: "tunnel-1",
      name: "novogent-example",
      reused: true,
    });
    const credentials = join(layout.tunnel, "credentials.json");
    writeFileSync(credentials, '{"TunnelID": "stale"}');
    assert.equal((await createTunnel(bin, layout, "novogent-example")).id, "tunnel-1");
    assert.match(readFileSync(credentials, "utf8"), /tunnel-1/);
    assert.equal(existsSync(`${credentials}.new`), false);
  },
);

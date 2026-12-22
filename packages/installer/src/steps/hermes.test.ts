import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { checkGateway, installHermes, refreshGatewayService } from "./hermes.ts";

// A stand-in `hermes` that answers the gateway commands from files in its home.
const SCRIPT = `#!/bin/sh
case "$*" in
  *"gateway service-status"*)
    if [ -f "$HERMES_HOME/service" ]; then echo '{"installed": true}'; else echo '{"installed": false}'; fi ;;
  *"gateway start"*)
    touch "$HERMES_HOME/started" ;;
  *"gateway attach"*)
    if [ -f "$HERMES_HOME/ready" ]; then echo '{"state": "ready", "ticket": "single-use"}'; exit 0; fi
    echo '{"state": "inaccessible", "reason_code": "service_identity_unverified", "detail": "the service file differs"}'
    exit 7 ;;
esac
`;

function fakeHermes(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), "novogent-hermes-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const bin = join(home, "hermes");
  writeFileSync(bin, SCRIPT);
  chmodSync(bin, 0o755);
  return { home, choice: { bin, home, lockDir: null } };
}

const posix = { skip: process.platform === "win32" };

test(
  "the gateway check keeps Hermes's verdict and drops the ticket it grants",
  posix,
  async (t) => {
    const { home, choice } = fakeHermes(t);
    assert.deepEqual(await checkGateway(choice), {
      ready: false,
      reason: "gateway inaccessible: service_identity_unverified\nthe service file differs",
    });
    writeFileSync(join(home, "ready"), "");
    assert.deepEqual(await checkGateway(choice), { ready: true, reason: null });
  },
);

test(
  "Hermes's installer runs from a new private folder, never one that was there",
  posix,
  async (t) => {
    const { home } = fakeHermes(t);
    const temporary = process.env.TMPDIR;
    process.env.TMPDIR = home;
    t.after(() => {
      if (temporary === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = temporary;
    });
    const planted = join(home, `novogent-hermes-installer-${process.pid}`);
    mkdirSync(planted);
    writeFileSync(join(planted, "install.sh"), "planted");
    t.mock.method(globalThis, "fetch", () => Promise.resolve(new Response("the installer")));
    let folder = "";
    const code = await installHermes(
      (_command, [script = ""]) => {
        folder = dirname(script);
        assert.notEqual(folder, planted);
        assert.equal(statSync(folder).mode & 0o777, 0o700);
        assert.equal(readFileSync(script, "utf8"), "the installer");
        return Promise.resolve(3);
      },
      { skipBrowser: true },
    );
    assert.equal(code, 3);
    assert.equal(existsSync(folder), false);
    assert.equal(readFileSync(join(planted, "install.sh"), "utf8"), "planted");
  },
);

test("only a gateway service the home has is refreshed", posix, async (t) => {
  const { home, choice } = fakeHermes(t);
  assert.equal(await refreshGatewayService(choice), null);
  assert.equal(existsSync(join(home, "started")), false);
  writeFileSync(join(home, "service"), "");
  assert.equal((await refreshGatewayService(choice))?.ok, true);
  assert.equal(existsSync(join(home, "started")), true);
});

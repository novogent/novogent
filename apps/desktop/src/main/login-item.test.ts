import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { autostartFile, execLine, linuxLoginItem } from "./login-item.ts";

const scratch = mkdtempSync(join(tmpdir(), "novogent-login-item-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

test("the autostart entry sits in XDG_CONFIG_HOME, else ~/.config, and quotes its command", () => {
  assert.equal(
    autostartFile({ XDG_CONFIG_HOME: "/x/config" }, "/home/ada", "novogent"),
    "/x/config/autostart/novogent.desktop",
  );
  assert.equal(
    autostartFile({ XDG_CONFIG_HOME: "relative" }, "/home/ada", "novogent"),
    "/home/ada/.config/autostart/novogent.desktop",
  );
  assert.equal(
    execLine(["/home/ada/My Apps/Novogent.AppImage", "50%", 'a"$b']),
    String.raw`"/home/ada/My Apps/Novogent.AppImage" "50%%" "a\\"\\$b"`,
  );
});

test("on Linux the entry turns on and off, follows a desktop that hides it, and follows a moved program", () => {
  const file = join(scratch, "on-off", "autostart", "novogent.desktop");
  const item = linuxLoginItem(file, "Novogent", ["/opt/Novogent/novogent"]);
  item.refresh();
  assert.equal(existsSync(file), false, "refresh never adds an entry");
  assert.equal(item.state(), "off");

  assert.equal(item.set(true), "on");
  assert.match(readFileSync(file, "utf8"), /^Exec="\/opt\/Novogent\/novogent"$/m);

  writeFileSync(file, `${readFileSync(file, "utf8")}Hidden=true\n`);
  assert.equal(item.state(), "off", "a desktop's startup settings turned it off");
  assert.equal(item.set(true), "on");

  writeFileSync(file, `${readFileSync(file, "utf8")}X-GNOME-Autostart-Delay=5\n`);
  linuxLoginItem(file, "Novogent", ["/home/ada/Novogent-2.AppImage"]).refresh();
  const moved = readFileSync(file, "utf8");
  assert.match(moved, /^Exec="\/home\/ada\/Novogent-2\.AppImage"$/m);
  assert.match(moved, /^X-GNOME-Autostart-Delay=5$/m, "the person's own lines stay");

  assert.equal(item.set(false), "off");
  assert.equal(existsSync(file), false);
});

test("an autostart folder that cannot be written leaves the entry off", () => {
  const blocker = join(scratch, "not-a-folder");
  writeFileSync(blocker, "");
  const item = linuxLoginItem(join(blocker, "autostart", "novogent.desktop"), "Novogent", ["/x"]);
  assert.equal(item.set(true), "off");
});

import { type ChildProcess, execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Where the desktop spec runs the app. On Linux with mutter, gjs and D-Bus it is a headless
 * Wayland compositor on a private session bus, so nothing appears on the screen of the machine
 * running the spec, and two stand-in services on that bus record what the app sends to the
 * desktop: the notification server (`org.freedesktop.Notifications`) and the tray host
 * (`org.kde.StatusNotifierWatcher`). `E2E_DESKTOP_DISPLAY=host` uses the real display instead,
 * as macOS and Windows always do; there nothing is recorded. On those two the app runs `quiet`
 * unless that variable is set: its windows are invisible and never take the focus.
 */
export interface DesktopSession {
  /** The environment the app starts with. */
  readonly env: NodeJS.ProcessEnv;
  /** True when the stand-in services record notifications and tray items. */
  readonly recording: boolean;
  /** True when the app's windows stay invisible and leave the focus where it is (quiet.cjs). */
  readonly quiet: boolean;
  /** Notifications the app showed, in order. */
  notes(): readonly { summary: string; body: string }[];
  /** The same notifications with the id the server gave each and the buttons it asked for. */
  shown(): readonly ShownNote[];
  /** Presses a note's button the way the desktop does: the server's `ActionInvoked` signal. */
  press(id: number, key: string): void;
  /** Tray items the app registered: the bus name and object path to read them at. */
  trayItems(): readonly { name: string; path: string }[];
  /** Calls a method on the private bus and returns gdbus's printed answer. */
  call(name: string, path: string, method: string, ...args: string[]): string;
  stop(): Promise<void>;
}

/** A notification as the stand-in server received it; `actions` keeps each button's key and label. */
export interface ShownNote {
  id: number;
  summary: string;
  body: string;
  actions: { key: string; label: string }[];
}

/** The stand-in services, a GJS script; each event is one JSON line on its output. */
const SERVICES = String.raw`
const { Gio, GLib } = imports.gi;
const say = (event) => print(JSON.stringify(event));
const notifications = '<node><interface name="org.freedesktop.Notifications">' +
  '<method name="Notify"><arg type="s" direction="in"/><arg type="u" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="as" direction="in"/><arg type="a{sv}" direction="in"/><arg type="i" direction="in"/><arg type="u" direction="out"/></method>' +
  '<method name="CloseNotification"><arg type="u" direction="in"/></method>' +
  '<method name="GetCapabilities"><arg type="as" direction="out"/></method>' +
  '<method name="GetServerInformation"><arg type="s" direction="out"/><arg type="s" direction="out"/><arg type="s" direction="out"/><arg type="s" direction="out"/></method>' +
  '<signal name="NotificationClosed"><arg type="u"/><arg type="u"/></signal>' +
  '<signal name="ActionInvoked"><arg type="u"/><arg type="s"/></signal>' +
  '</interface></node>';
const watcher = '<node><interface name="org.kde.StatusNotifierWatcher">' +
  '<method name="RegisterStatusNotifierItem"><arg type="s" direction="in"/></method>' +
  '<method name="RegisterStatusNotifierHost"><arg type="s" direction="in"/></method>' +
  '<property name="RegisteredStatusNotifierItems" type="as" access="read"/>' +
  '<property name="IsStatusNotifierHostRegistered" type="b" access="read"/>' +
  '<property name="ProtocolVersion" type="i" access="read"/>' +
  '<signal name="StatusNotifierItemRegistered"><arg type="s"/></signal>' +
  '<signal name="StatusNotifierItemUnregistered"><arg type="s"/></signal>' +
  '<signal name="StatusNotifierHostRegistered"/>' +
  '</interface></node>';
let next = 0;
const items = [];
const notes = Gio.DBusExportedObject.wrapJSObject(notifications, {
  Notify(app, replaces, icon, summary, body, actions) {
    const id = replaces || ++next;
    say({ kind: "note", id, summary, body, actions });
    return id;
  },
  CloseNotification() {},
  GetCapabilities() { return ["body", "actions"]; },
  GetServerInformation() { return ["novogent-e2e", "Novogent", "1", "1.2"]; },
});
// The spec's own button: it makes the notification server say a note's action was invoked.
const control = Gio.DBusExportedObject.wrapJSObject('<node><interface name="org.novogent.E2E">' +
  '<method name="Press"><arg type="u" direction="in"/><arg type="s" direction="in"/></method>' +
  '</interface></node>', {
  Press(id, key) { notes.emit_signal("ActionInvoked", new GLib.Variant("(us)", [id, key])); },
});
const tray = Gio.DBusExportedObject.wrapJSObject(watcher, {
  RegisterStatusNotifierItemAsync([service], invocation) {
    const name = service.startsWith("/") ? invocation.get_sender() : service;
    const path = service.startsWith("/") ? service : "/StatusNotifierItem";
    items.push(name + path);
    say({ kind: "tray", name, path });
    invocation.return_value(null);
  },
  RegisterStatusNotifierHost() {},
  get RegisteredStatusNotifierItems() { return items; },
  get IsStatusNotifierHostRegistered() { return true; },
  get ProtocolVersion() { return 0; },
});
const own = (name, object, path) => Gio.bus_own_name(Gio.BusType.SESSION, name, Gio.BusNameOwnerFlags.NONE,
  (connection) => object.export(connection, path), () => say({ kind: "owned", name }), null);
Gio.bus_own_name(Gio.BusType.SESSION, "org.freedesktop.Notifications", Gio.BusNameOwnerFlags.NONE,
  (connection) => {
    notes.export(connection, "/org/freedesktop/Notifications");
    control.export(connection, "/org/novogent/E2E");
  },
  () => say({ kind: "owned", name: "org.freedesktop.Notifications" }), null);
own("org.kde.StatusNotifierWatcher", tray, "/StatusNotifierWatcher");
new GLib.MainLoop(null, false).run();
`;

/** A session bus that only routes messages: nothing is started on demand. */
const BUS_CONFIG = `<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN"
 "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig>
  <type>session</type>
  <listen>unix:tmpdir=${tmpdir()}</listen>
  <auth>EXTERNAL</auth>
  <policy context="default">
    <allow send_destination="*" eavesdrop="true"/>
    <allow eavesdrop="true"/>
    <allow own="*"/>
  </policy>
</busconfig>
`;

const available = (command: string) =>
  spawnSync("sh", ["-c", `command -v ${command}`], { stdio: "ignore" }).status === 0;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check: () => boolean, what: string, timeoutMs = 15_000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > end) throw new Error(`The desktop session did not start: ${what}.`);
    await wait(100);
  }
}

function stopProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve();
    }, 5_000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill("SIGTERM");
  });
}

function hostSession(): DesktopSession {
  return {
    env: { ...process.env },
    recording: false,
    quiet: process.platform !== "linux" && process.env.E2E_DESKTOP_DISPLAY !== "host",
    notes: () => [],
    shown: () => [],
    press: () => {
      throw new Error("Only a recording session has a notification server to press.");
    },
    trayItems: () => [],
    call: () => {
      throw new Error("Only a recording session has a private bus to call.");
    },
    stop: async () => undefined,
  };
}

/** Opens the session the desktop spec runs the app in; see `DesktopSession`. */
export async function openDesktopSession(): Promise<DesktopSession> {
  const headless =
    process.platform === "linux" &&
    process.env.E2E_DESKTOP_DISPLAY !== "host" &&
    ["mutter", "dbus-daemon", "gjs", "gdbus"].every(available);
  if (!headless) return hostSession();

  const runtime = process.env.XDG_RUNTIME_DIR ?? tmpdir();
  const display = `novogent-e2e-${process.pid}`;
  const scratch = mkdtempSync(join(tmpdir(), "novogent-desktop-session-"));
  const children: ChildProcess[] = [];

  // No service directories: the stock session config would start the machine's own portal,
  // gvfs and accessibility services on this bus, and gvfs would reach for the real session's mounts.
  const config = join(scratch, "bus.conf");
  writeFileSync(config, BUS_CONFIG);
  const bus = spawn(
    "dbus-daemon",
    [`--config-file=${config}`, "--print-address=1", "--nofork", "--nopidfile"],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  children.push(bus);
  let address = "";
  bus.stdout?.on("data", (chunk: Buffer) => {
    address ||= chunk.toString().split("\n")[0]?.trim() ?? "";
  });
  await until(() => address.startsWith("unix:"), "no private D-Bus address");

  const base: NodeJS.ProcessEnv = { ...process.env, DBUS_SESSION_BUS_ADDRESS: address };
  delete base.DISPLAY;
  delete base.WAYLAND_DISPLAY;

  const compositor = spawn(
    "mutter",
    [
      "--headless",
      "--wayland",
      "--no-x11",
      "--virtual-monitor",
      "1280x800",
      "--wayland-display",
      display,
    ],
    { env: base, stdio: "ignore" },
  );
  children.push(compositor);
  await until(() => existsSync(join(runtime, display)), "mutter opened no Wayland socket");

  const script = join(scratch, "services.js");
  writeFileSync(script, SERVICES);
  const services = spawn("gjs", [script], { env: base, stdio: ["ignore", "pipe", "inherit"] });
  children.push(services);
  const notes: ShownNote[] = [];
  const trayItems: { name: string; path: string }[] = [];
  const owned = new Set<string>();
  let pending = "";
  services.stdout?.on("data", (chunk: Buffer) => {
    pending += chunk.toString();
    const lines = pending.split("\n");
    pending = lines.pop() ?? "";
    for (const line of lines) {
      const event: unknown = JSON.parse(line);
      if (typeof event !== "object" || event === null || !("kind" in event)) continue;
      if (event.kind === "owned" && "name" in event) owned.add(String(event.name));
      if (event.kind === "note" && "summary" in event && "body" in event) {
        const flat =
          "actions" in event && Array.isArray(event.actions) ? event.actions.map(String) : [];
        const actions = [];
        for (let index = 0; index + 1 < flat.length; index += 2)
          actions.push({ key: flat[index] ?? "", label: flat[index + 1] ?? "" });
        const id = "id" in event ? Number(event.id) : 0;
        notes.push({ id, summary: String(event.summary), body: String(event.body), actions });
      }
      if (event.kind === "tray" && "name" in event && "path" in event)
        trayItems.push({ name: String(event.name), path: String(event.path) });
    }
  });
  await until(() => owned.size === 2, "the stand-in services did not take their bus names");

  const call = (name: string, path: string, method: string, ...args: string[]) =>
    execFileSync(
      "gdbus",
      [
        "call",
        "--address",
        address,
        "--dest",
        name,
        "--object-path",
        path,
        "--method",
        method,
        // Positional from here, so a negative number is not read as an option.
        "--",
        ...args,
      ],
      { encoding: "utf8", timeout: 10_000 },
    );

  return {
    env: {
      ...base,
      WAYLAND_DISPLAY: display,
      XDG_SESSION_TYPE: "wayland",
      ELECTRON_OZONE_PLATFORM_HINT: "wayland",
    },
    recording: true,
    quiet: false,
    notes: () => notes.map(({ summary, body }) => ({ summary, body })),
    shown: () => notes,
    press: (id, key) => {
      call(
        "org.freedesktop.Notifications",
        "/org/novogent/E2E",
        "org.novogent.E2E.Press",
        String(id),
        JSON.stringify(key),
      );
    },
    trayItems: () => trayItems,
    call,
    stop: async () => {
      for (const child of children.reverse()) await stopProcess(child);
      rmSync(scratch, { recursive: true, force: true });
    },
  };
}

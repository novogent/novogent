import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { promisify } from "node:util";

// The workspace has to be named before paths.ts is loaded, so the harness's modules come after it.
const workspace = (process.env.NOVOGENT_SMOKE_HERMES ??= "smoke-9");
const { repository, runPaths } = await import("./paths.ts");
const { startStack } = await import("./stack/stack.ts");
const { prepareWorkspace } = await import("./workspaces.ts");
const { otherVersion } = await import("./native-versions.ts");
const { ownerElsewhere } = await import("./native-people.ts");
const { closedGate } = await import("./native-gate.ts");
const { relayTo } = await import("./native-relay.ts");
const { codeOffers, testCertificate } = await import("./native-code.ts");

// `pnpm smoke:native [spec…] [--ios] [--ipad] [--android] [--no-build]`: the phone app's specs
// (native/*.yaml) on an iPhone, an iPad and an Android phone, simulated on this Mac, against the
// isolated stack of `pnpm smoke` in a workspace of its own. It builds the app as people get it,
// makes its own simulators once, and has one of them on at a time, because three at once slow this
// Mac until the specs time out. `--no-build` takes the last build, for a run after a change to a
// spec alone.

type PersonAct = import("./native-people.ts").PersonAct;

const run = promisify(execFile);
const APP_ID = "com.novogent.bot";
const IMAGE = "system-images;android-36;google_apis_playstore;arm64-v8a";
const MAESTRO = "2.14.0";
const LOG_BYTES = 256 * 1024 * 1024;
const specsDir = resolve(repository, "tooling/e2e/native");
const appDir = resolve(repository, "apps/native");

type System = "ios" | "android";
/** The passcode of the simulated Android phone, which has no finger to show. */
const PIN = "2580";
interface Device {
  readonly name: string;
  readonly system: System;
  readonly id: string;
  /** Puts the app on a device that never had it. */
  install(app: string): Promise<void>;
  /** Lets the device reach this Mac's port at the Mac's own address, `localhost`. */
  reach(port: string): Promise<void>;
  log(): Promise<string>;
  /** Gives the phone a person it knows, shows it that person, or takes them away again. */
  person: Record<PersonAct, () => Promise<unknown>>;
  /** Shuts the device down when this run started it. */
  stop(): Promise<void>;
}

const androidHome = process.env.ANDROID_HOME ?? join(homedir(), "Library/Android/sdk");
const adb = join(androidHome, "platform-tools/adb");
const started: Device[] = [];

const ENROLLED = "com.apple.BiometricKit.enrollmentChanged";
const SENSOR = "com.apple.BiometricKit_Sim";

const simctl = (args: string[], maxBuffer = LOG_BYTES) =>
  run("xcrun", ["simctl", ...args], { maxBuffer });

/** The simulator `name` on the newest iOS this Mac has, made when there is none. */
async function simulator(name: string, type: string): Promise<Device> {
  const model = `com.apple.CoreSimulator.SimDeviceType.${type}`;
  const listed = JSON.parse((await simctl(["list", "--json", "devices", "runtimes"])).stdout) as {
    devices: Record<string, { name: string; udid: string; state: string }[]>;
    runtimes: {
      identifier: string;
      platform: string;
      version: string;
      isAvailable: boolean;
      supportedDeviceTypes: { identifier: string }[];
    }[];
  };
  const runtime = listed.runtimes
    .filter((each) => each.platform === "iOS" && each.isAvailable)
    // Some releases of iOS come for one phone alone.
    .filter((each) => each.supportedDeviceTypes.some(({ identifier }) => identifier === model))
    .toSorted((a, b) => b.version.localeCompare(a.version, "en", { numeric: true }))[0];
  if (!runtime)
    throw new Error(`No iOS for a simulated ${type}: add one in Xcode, Settings, Components.`);
  const known = listed.devices[runtime.identifier]?.find((each) => each.name === name);
  const id =
    known?.udid ?? (await simctl(["create", name, model, runtime.identifier])).stdout.trim();
  const mine = known?.state !== "Booted";
  const biometrics = (...words: string[]) => simctl(["spawn", id, "notifyutil", ...words]);
  const device: Device = {
    name: `${name}, iOS ${runtime.version}`,
    system: "ios",
    id,
    async install(app) {
      // The keychain outlives the app on iOS.
      await simctl(["uninstall", id, APP_ID]).catch(() => undefined);
      await simctl(["keychain", id, "reset"]);
      await simctl(["install", id, app]);
    },
    reach: async () => undefined,
    async log() {
      const recent = ["log", "show", "--last", "5m", "--style", "compact"];
      const ours = ["--predicate", 'process == "Novogent"'];
      return (await simctl(["spawn", id, ...recent, ...ours])).stdout;
    },
    person: {
      enroll: () => biometrics("-s", ENROLLED, "1", "-p", ENROLLED),
      // An iPhone looks at a face and this iPad at a finger, and only while the app asks, which a
      // spec cannot see; so the person stays in front of it for a while.
      async show() {
        for (let second = 0; second < 8; second += 1) {
          await biometrics("-p", `${SENSOR}.pearl.match`, "-p", `${SENSOR}.fingerTouch.match`);
          await new Promise((wake) => setTimeout(wake, 1_000));
        }
      },
      leave: () => biometrics("-s", ENROLLED, "0", "-p", ENROLLED),
      // A spec swipes it open.
      switcher: async () => undefined,
      // A simulator has the Mac's own network.
      cut: async () => undefined,
      join: async () => undefined,
    },
    async stop() {
      if (mine) await simctl(["shutdown", id]).catch(() => undefined);
    },
  };
  started.push(device);
  await simctl(["bootstatus", id, "-b"]);
  return device;
}

/** The run's own Android phone, made when there is none. */
async function emulator(): Promise<Device> {
  const avd = "novogent-smoke";
  const port = "5584";
  const id = `emulator-${port}`;
  const program = join(androidHome, "emulator/emulator");
  const manager = join(androidHome, "cmdline-tools/latest/bin");
  if (!existsSync(program) || !existsSync(join(androidHome, IMAGE.replaceAll(";", "/"))))
    throw new Error(`No Android emulator: run \`${manager}/sdkmanager emulator "${IMAGE}"\`.`);
  if (!(await run(program, ["-list-avds"])).stdout.split("\n").includes(avd)) {
    const what = ["--name", avd, "--package", IMAGE, "--device", "pixel_9"];
    const making = run(join(manager, "avdmanager"), ["create", "avd", ...what]);
    // It asks whether to change the hardware.
    making.child.stdin?.end("no\n");
    await making;
  }
  const mine = !(await run(adb, ["devices"])).stdout.includes(id);
  if (mine)
    spawn(
      program,
      ["-avd", avd, "-port", port, "-no-window", "-no-audio", "-no-boot-anim", "-no-snapshot"],
      { detached: true, stdio: "ignore" },
    ).unref();
  const phone = (...args: string[]) => run(adb, ["-s", id, ...args], { maxBuffer: LOG_BYTES });
  const relays: Awaited<ReturnType<typeof relayTo>>[] = [];
  const device: Device = {
    name: "Pixel 9, Android 16",
    system: "android",
    id,
    async install(app) {
      await phone("uninstall", APP_ID).catch(() => undefined);
      await phone("install", app);
      await phone("logcat", "-c");
    },
    async reach(to) {
      const relay = await relayTo(Number(to));
      relays.push(relay);
      await phone("reverse", `tcp:${to}`, `tcp:${relay.port}`);
    },
    log: async () => (await phone("logcat", "-d")).stdout,
    person: {
      enroll: () => phone("shell", "locksettings", "set-pin", PIN),
      show: () => phone("shell", `input text ${PIN} && input keyevent KEYCODE_ENTER`),
      leave: () => phone("shell", "locksettings", "clear", "--old", PIN),
      switcher: () => phone("shell", "input", "keyevent", "KEYCODE_APP_SWITCH"),
      async cut() {
        for (const relay of relays) relay.cut();
        await phone("shell", "cmd", "connectivity", "airplane-mode", "enable");
      },
      async join() {
        for (const relay of relays) relay.join();
        await phone("shell", "cmd", "connectivity", "airplane-mode", "disable");
      },
    },
    async stop() {
      for (const relay of relays) relay.close();
      if (mine) await phone("emu", "kill").catch(() => undefined);
    },
  };
  started.push(device);
  const deadline = Date.now() + 240_000;
  const booted = async () =>
    (await phone("shell", "getprop", "sys.boot_completed").catch(() => undefined))?.stdout.trim();
  while ((await booted()) !== "1") {
    if (Date.now() > deadline) throw new Error("The Android emulator did not start in 4 minutes.");
    await new Promise((wake) => setTimeout(wake, 1_000));
  }
  return device;
}

/** Runs a command to its end with its output on the screen, and answers its exit code. */
const show = (command: string, args: string[], cwd: string, env = process.env): Promise<number> =>
  new Promise((done, failed) => {
    const child = spawn(command, args, { cwd, env, stdio: "inherit" });
    child.once("error", failed);
    child.once("close", (code) => done(code ?? 1));
  });

const built: Record<System, string> = {
  ios: join(appDir, "ios/build/Build/Products/Release-iphonesimulator/Novogent.app"),
  android: join(appDir, "android/app/build/outputs/apk/release/app-release.apk"),
};

async function build(system: System): Promise<void> {
  const since = Date.now();
  // A build is a heavy check (AGENTS.md "One heavy check at a time").
  const lock = resolve(repository, "tooling/e2e/node_modules/.bin/heavy-lock");
  const script = [process.execPath, "scripts/native.mts", "build", system];
  if ((await show(lock, script, appDir)) !== 0) throw new Error(`The ${system} build failed.`);
  console.log(`smoke native: built ${system} in ${Math.round((Date.now() - since) / 1000)} s`);
}

/** Maestro keeps the whole system's log of each spec, up to 90 MB, which a passed one has no use for. */
function dropDeviceLogs(folder: string): void {
  for (const name of readdirSync(folder, { recursive: true, encoding: "utf8" }))
    if (/^device-.*\.log$/.test(basename(name))) rmSync(join(folder, name));
}

const maestroEnv: NodeJS.ProcessEnv = {
  ...process.env,
  PATH: `${join(androidHome, "platform-tools")}:${process.env.PATH}`,
  // It sends usage reports unless it is told not to.
  MAESTRO_CLI_NO_ANALYTICS: "true",
  MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true",
};

async function maestro(): Promise<string> {
  const program = process.env.MAESTRO ?? join(homedir(), ".maestro/bin/maestro");
  const version = await run(program, ["--version"], { env: maestroEnv }).then(
    ({ stdout }) => stdout.trim().split("\n").at(-1),
    () => undefined,
  );
  if (version !== MAESTRO)
    throw new Error(
      `The specs need Maestro ${MAESTRO} (found ${version ?? "none"}); tooling/e2e/README.md says how to install it.`,
    );
  return program;
}

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith("--")));
const names = args.filter((arg) => !arg.startsWith("--"));
const DEVICES = ["--ios", "--ipad", "--android"];
const unknown = [...flags].filter((flag) => ![...DEVICES, "--no-build"].includes(flag));
if (unknown.length > 0) throw new Error(`Unknown option ${unknown.join(", ")}`);
const specs = readdirSync(specsDir)
  .filter((file) => file.endsWith(".yaml"))
  .filter((file) => names.length === 0 || names.some((name) => file.includes(name)));
// It sends through a relay to Apple, and its app has to be built with that relay's address.
const throughApple = specs.indexOf("closed.yaml");
if (throughApple >= 0 && !process.env.NOVOGENT_RELAY) {
  specs.splice(throughApple, 1);
  console.log("smoke native: closed is left out without NOVOGENT_RELAY");
}
if (specs.length === 0) throw new Error(`No native spec matches ${names.join(", ")}`);
const everyDevice = !DEVICES.some((flag) => flags.has(flag));
const wants = (flag: string) => everyDevice || flags.has(flag);

const paths = runPaths();
mkdirSync(paths.results, { recursive: true });
let stack: Awaited<ReturnType<typeof startStack>> | undefined;
let others: Awaited<ReturnType<typeof otherVersion>>[] = [];
let offers: Awaited<ReturnType<typeof codeOffers>> | undefined;
let gate: Awaited<ReturnType<typeof closedGate>> | undefined;
let people: Awaited<ReturnType<typeof ownerElsewhere>> | undefined;
let stopping: Promise<unknown> | undefined;
const stop = () => {
  for (const other of others) other.close();
  offers?.close();
  people?.close();
  gate?.close();
  return (stopping ??= Promise.all([...started.map((device) => device.stop()), stack?.stop()]));
};
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => void stop().finally(() => process.exit(130)));

try {
  const program = await maestro();
  // The build under test takes code signed with a throwaway key.
  process.env.NOVOGENT_PHONE_CERTIFICATE = await testCertificate();
  // And it has the page of every control, which a released app does not.
  process.env.EXPO_PUBLIC_NOVOGENT_CONTROLS = "1";
  if (!flags.has("--no-build")) {
    if (wants("--ios") || wants("--ipad")) await build("ios");
    if (wants("--android")) await build("android");
  }
  await prepareWorkspace(workspace);
  if (specs.includes("updates.yaml")) {
    offers = await codeOffers(paths.dir);
    process.env.NOVOGENT_PHONE_DIR = offers.folder;
  }
  gate = await closedGate();
  stack = await startStack({
    alsoAt: gate.url,
    webMode: "dev",
    logDir: paths.logs,
    buildDir: join(paths.dir, "web-build"),
  });
  const { server } = stack;
  let current: Device | undefined;
  const signsIn = (spec: string) =>
    /(people|elsewhere)\.js|parts\/pair\.yaml/.test(readFileSync(join(specsDir, spec), "utf8"));
  if (specs.some(signsIn))
    people = await ownerElsewhere(
      stack,
      gate,
      async (act) => void (await current?.person[act]()),
      async (address) => void (await current?.reach(new URL(address).port)),
    );
  // One from before servers named their version, one that has left this app behind and an older one.
  others = [
    await otherVersion(server, {}),
    await otherVersion(server, { version: "99.0.0", oldestApp: "99.0.0" }, true),
    await otherVersion(server, { version: "0.0.1", oldestApp: "0.0.1" }),
  ];
  const [old = "", ahead = "", older = ""] = others.map(({ url }) => url);
  const addresses = {
    SERVER: server,
    OLD_SERVER: old,
    NEW_SERVER: ahead,
    OLDER_SERVER: older,
    // Maestro itself asks this one, from this Mac.
    ...(offers ? { OFFERS: offers.url } : {}),
    ...(people ? { PEOPLE: people.url } : {}),
  };
  const words = {
    ...addresses,
    HOST: new URL(server).host,
    // The same server under another name, which the app takes for another workspace.
    SECOND: server.replace("localhost", "127.0.0.1"),
  };
  const devices = [
    ...(wants("--ios") ? [() => simulator("Novogent iPhone", "iPhone-18-Pro")] : []),
    ...(wants("--ipad") ? [() => simulator("Novogent iPad", "iPad-A16")] : []),
    ...(wants("--android") ? [emulator] : []),
  ];
  let failed = 0;
  let skipped = 0;
  for (const start of devices) {
    const device = await start();
    current = device;
    await device.install(built[device.system]);
    for (const address of Object.values(addresses)) await device.reach(new URL(address).port);
    for (const spec of specs) {
      if (spec === "closed.yaml" && device.system !== "ios") {
        skipped += 1;
        continue;
      }
      const name = basename(spec, ".yaml");
      // The spec before may have left code on offer, or the phone without a network.
      offers?.offer("none");
      await device.person.join();
      const results = join(paths.results, `${device.name.replace(/\W+/g, "-")}-${name}`);
      mkdirSync(results, { recursive: true });
      console.log(`smoke native: ${name} on ${device.name}`);
      const report = ["--format", "junit", "--output", join(results, "report.xml")];
      const output = ["--test-output-dir", results, ...report];
      // An iPad draws its list beside the chat, and its forms over the page.
      const wide = device.name.includes("iPad") ? "yes" : "no";
      const given = Object.entries({ ...words, WIDE: wide }).flatMap(([key, value]) => [
        "-e",
        `${key}=${value}`,
      ]);
      const code = await show(
        program,
        ["--device", device.id, "test", ...output, ...given, join(specsDir, spec)],
        repository,
        { ...maestroEnv, ...people?.env },
      );
      people?.forget(results);
      if (code === 0) {
        dropDeviceLogs(results);
        continue;
      }
      failed += 1;
      writeFileSync(join(results, "device.log"), await device.log());
      console.error(`smoke native: ${name} failed on ${device.name}; see ${results}`);
    }
    await device.stop();
  }
  const strays = others.flatMap((other) => other.strays);
  if (strays.length > 0)
    throw new Error(
      `The app asked a server it does not fit for ${[...new Set(strays)].join(", ")}`,
    );
  const passed = devices.length * specs.length - failed - skipped;
  console.log(`smoke native: ${passed} passed, ${failed} failed; ${paths.dir}`);
  process.exitCode = failed === 0 ? 0 : 1;
} catch (error) {
  console.error(`smoke native: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await stop();
}

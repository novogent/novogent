/**
 * Builds the phone app on this computer and opens it, with no Expo account:
 *
 *   node scripts/native.mts open ios|android [--device <name>]   the development app, with Metro
 *   node scripts/native.mts build ios|android                    a release build for a simulator
 *
 * `ios/` and `android/` are written by `expo prebuild` and written again when anything the native
 * part is made of changes (its fingerprint), so nobody edits them or remembers to renew them.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { certificate } from "./certificate.mts";
import { fingerprint, type System } from "./fingerprint.mts";

const app = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const METRO_PORT = "5733";
/** The Java the Android build tools are tested with; a newer default breaks Gradle. */
const JAVA = 21;

export function androidHome(): string {
  const home = process.env.ANDROID_HOME ?? join(homedir(), "Library/Android/sdk");
  if (!existsSync(home))
    throw new Error("No Android SDK: install it, or say where it is in ANDROID_HOME.");
  return home;
}

function javaHome(): string {
  const named = [
    process.env.JAVA_HOME,
    `/opt/homebrew/opt/openjdk@${JAVA}/libexec/openjdk.jdk/Contents/Home`,
    `/Library/Java/JavaVirtualMachines/openjdk-${JAVA}.jdk/Contents/Home`,
  ].find((home) => {
    try {
      return new RegExp(`JAVA_VERSION="${JAVA}\\.`).test(
        readFileSync(join(home ?? "", "release"), "utf8"),
      );
    } catch {
      return false;
    }
  });
  if (!named) throw new Error(`The Android build needs Java ${JAVA}: brew install openjdk@${JAVA}`);
  return named;
}

function environment(system: System): NodeJS.ProcessEnv {
  const shared = { ...process.env, EXPO_NO_TELEMETRY: "1" };
  return system === "ios"
    ? // CocoaPods refuses a shell without a UTF-8 language.
      { ...shared, LANG: "en_US.UTF-8" }
    : { ...shared, ANDROID_HOME: androidHome(), JAVA_HOME: javaHome() };
}

function run(system: System, command: string, args: string[], cwd = app): void {
  const { status, error } = spawnSync(command, args, {
    cwd,
    env: environment(system),
    stdio: "inherit",
  });
  if (error) throw error;
  if (status !== 0) throw new Error(`${command} ${args.slice(0, 2).join(" ")} failed (${status})`);
}

const expo = join(app, "node_modules/.bin/expo");

/** Writes the native project when there is none or when what it is made of changed. */
async function prepare(system: System): Promise<void> {
  const mark = join(app, system, ".novogent-fingerprint");
  const signer = certificate ? readFileSync(join(app, certificate), "utf8") : "";
  const { version } = JSON.parse(readFileSync(join(app, "native-version.json"), "utf8")) as {
    version: number;
  };
  // What the fingerprint leaves out or knows by its path alone, and the project still holds.
  const relay = process.env.NOVOGENT_RELAY ?? "";
  const hash = [await fingerprint(system), version, signer, relay].join("\n");
  // `pod install` puts headers of React into the build folder, and only it brings them back.
  const whole = system === "android" || existsSync(join(app, "ios/build/rncore-facades"));
  const last = whole && existsSync(mark) ? readFileSync(mark, "utf8") : "";
  if (last === hash) return;
  // Another version, certificate or relay is a line in the project, which need not be compiled anew.
  const clean = last.split("\n")[0] === hash.split("\n")[0] ? [] : ["--clean"];
  run(system, expo, ["prebuild", ...clean, "--platform", system]);
  writeFileSync(mark, hash);
}

/** Builds the app as people get it, its code inside, for a simulator, and says where it is. */
export async function build(system: System): Promise<string> {
  await prepare(system);
  if (system === "android") {
    // The one processor type of an emulator on this Mac: four would take four times as long.
    run(
      system,
      "./gradlew",
      [
        // Gradle looks for changes in this folder alone, and the code comes from other packages too.
        ":app:createBundleReleaseJsAndAssets",
        "--rerun",
        ":app:assembleRelease",
        "-PreactNativeArchitectures=arm64-v8a",
        "--console=plain",
        "-q",
      ],
      join(app, "android"),
    );
    return join(app, "android/app/build/outputs/apk/release/app-release.apk");
  }
  const output = join(app, "ios/build");
  const project = ["-workspace", join(app, "ios/Novogent.xcworkspace"), "-scheme", "Novogent"];
  const target = ["-configuration", "Release", "-destination", "generic/platform=iOS Simulator"];
  const settings = ["-derivedDataPath", output, "-quiet", "ARCHS=arm64"];
  run(system, "xcodebuild", [...project, ...target, ...settings, "build"]);
  const products = join(output, "Build/Products/Release-iphonesimulator");
  const bundle = readdirSync(products).find((name) => name.endsWith(".app"));
  if (!bundle) throw new Error(`xcodebuild left no app in ${products}`);
  return join(products, bundle);
}

async function main([action, system, ...rest]: string[]): Promise<void> {
  if ((system !== "ios" && system !== "android") || (action !== "open" && action !== "build"))
    throw new Error("Usage: native.mts open|build ios|android [--device <name>]");
  if (action === "build") {
    console.log(await build(system));
    return;
  }
  await prepare(system);
  run(system, expo, [`run:${system}`, "--port", METRO_PORT, ...rest]);
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });

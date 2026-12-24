const { execFileSync } = require("node:child_process");
const { dirname, join } = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { withUniwindConfig } = require("uniwind/metro");
const { wrapWithReanimatedMetroConfig } = require("react-native-reanimated/metro-config");

// The Bot face's engine runs in a web view, so Metro takes it as one string, made again on each start.
const uiNative = dirname(require.resolve("@novogent/ui-native/package.json"));
execFileSync(process.execPath, [join(uiNative, "scripts/face-engine.mts")], { stdio: "inherit" });

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

module.exports = withUniwindConfig(wrapWithReanimatedMetroConfig(config), {
  cssEntryFile: "./global.css",
  dtsFile: "./uniwind-types.d.ts",
});

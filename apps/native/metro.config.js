const { execFileSync } = require("node:child_process");
const { dirname, join } = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { withUniwindConfig } = require("uniwind/metro");
const { wrapWithReanimatedMetroConfig } = require("react-native-reanimated/metro-config");

// The Bot face's engine, the drawing of formulas and diagrams and the readers of PDF, Excel and Word
// files run in a web view, so Metro takes each as one string, made again on each start.
const uiNative = dirname(require.resolve("@novogent/ui-native/package.json"));
for (const script of ["face-engine.mts", "frame-code.mts", "file-readers.mts"])
  execFileSync(process.execPath, [join(uiNative, "scripts", script)], { stdio: "inherit" });

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// pnpm keeps one copy of a package for each React version beside it, and core stands beside the
// web's. A second copy has a React context of its own, so the app's providers would not reach core.
const ONE_COPY = ["@tanstack/react-query"];
const inApp = join(__dirname, "index.ts");
const { resolveRequest } = config.resolver;
config.resolver.resolveRequest = (context, name, platform) =>
  (resolveRequest ?? context.resolveRequest)(
    ONE_COPY.includes(name) ? { ...context, originModulePath: inApp } : context,
    name,
    platform,
  );

module.exports = withUniwindConfig(wrapWithReanimatedMetroConfig(config), {
  cssEntryFile: "./global.css",
  dtsFile: "./uniwind-types.d.ts",
});

// The phone app's own compiler settings, with the file NOVOGENT_PHONE_MARK names in place of its mark.
const { join } = require("node:path");

const app = join(__dirname, "../../../../apps/native");
const config = require(join(app, "metro.config.js"));
const own = config.resolver.resolveRequest;
const origin = join(app, "app/index.tsx");

config.watchFolders = [...(config.watchFolders ?? []), __dirname];
config.resolver.resolveRequest = (context, name, platform) => {
  const resolve = own ?? context.resolveRequest;
  if (name === "@/components/mark")
    return { type: "sourceFile", filePath: join(__dirname, process.env.NOVOGENT_PHONE_MARK) };
  if (name === "novogent:mark")
    return { type: "sourceFile", filePath: join(app, "components/mark.tsx") };
  // These files stand outside the app and use its packages.
  if (context.originModulePath.startsWith(__dirname))
    return resolve({ ...context, originModulePath: origin }, name, platform);
  return resolve(context, name, platform);
};

module.exports = config;

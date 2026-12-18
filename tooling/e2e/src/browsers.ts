// `pnpm smoke:browsers`: makes a Chromium available to the specs, downloading
// the pinned build only when no usable one is on the machine or when
// `--download` asks for it.
import { spawnSync } from "node:child_process";
import { chromium } from "@playwright/test";
import { chooseChromium } from "./browser.ts";

const force = process.argv.includes("--download");
const choice = chooseChromium();

if (!force && choice.source !== "missing") {
  const where =
    choice.source === "pinned"
      ? "the Chromium build the installed Playwright pins"
      : choice.source === "system"
        ? "the system Chromium (the pinned build is not installed)"
        : "the Chromium E2E_CHROMIUM names";
  console.log(`Specs launch ${where}: ${choice.executablePath}. Nothing to download.`);
  if (choice.source === "system")
    console.log("Run `pnpm smoke:browsers --download` to install the pinned build instead.");
  process.exit(0);
}

console.log(`Downloading the pinned Chromium to ${chromium.executablePath()}.`);
const result = spawnSync("playwright", ["install", "chromium"], { stdio: "inherit" });
if (result.error) throw result.error;
process.exit(result.status ?? 1);

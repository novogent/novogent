import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { devHermesHome, devHermesLocks, repository } from "./paths.ts";

const ENGINE = join(repository, "scripts/dev/fake-voice.mjs");
const PROVIDER = "novogent-fake";

/**
 * Gives a Bot of the development Hermes the stand-in speech engine (`scripts/dev/fake-voice.mjs`)
 * through Hermes's own command providers, so its calls, dictation and voice notes go through
 * Hermes's real audio routes and text_to_speech tool. Use it on a Bot the spec made, never on ada
 * or bora. `hear` sets the words every later recording is heard as.
 */
export function giveFakeVoice(profile: string): { hear: (words: string) => void } {
  const words = join(devHermesHome, "profiles", profile, "fake-voice-words.txt");
  const set = (key: string, value: string) =>
    execFileSync("hermes", ["-p", profile, "config", "set", "--force", key, value], {
      env: { ...process.env, HERMES_HOME: devHermesHome, HERMES_GATEWAY_LOCK_DIR: devHermesLocks },
      stdio: "ignore",
      timeout: 60_000,
    });
  set("stt.enabled", "true");
  set("stt.provider", PROVIDER);
  set(`stt.providers.${PROVIDER}.type`, "command");
  set(
    `stt.providers.${PROVIDER}.command`,
    `node '${ENGINE}' hear {input_path} {output_path} '${words}'`,
  );
  set("tts.provider", PROVIDER);
  set(`tts.providers.${PROVIDER}.type`, "command");
  set(`tts.providers.${PROVIDER}.command`, `node '${ENGINE}' speak {input_path} {output_path}`);
  set(`tts.providers.${PROVIDER}.output_format`, "wav");
  return { hear: (text) => writeFileSync(words, text) };
}

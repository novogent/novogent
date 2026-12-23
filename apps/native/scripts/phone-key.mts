/**
 * `pnpm release:phone-key <new folder>`: makes the RSA key that signs the phone app's code, in a
 * folder outside this repository, and the certificate built into the app, `certificate.pem`.
 * Whoever has the key can run code in every installed app, so it belongs on no server and in no
 * secret store GitHub can read. A new certificate is a native change: installed apps keep the old
 * one and need a new build.
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const app = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const YEARS = "30";

/** Writes the key pair into `folder` and `certificate.pem` into `certificate`, both empty. */
function makePhoneKey(folder: string, certificate: string): void {
  const named = ["--certificate-common-name", "Novogent"];
  const lasting = ["--certificate-validity-duration-years", YEARS];
  const into = ["--key-output-directory", folder, "--certificate-output-directory", certificate];
  const made = spawnSync(
    join(app, "node_modules/.bin/expo-updates"),
    ["codesigning:generate", ...into, ...lasting, ...named],
    { cwd: app, stdio: ["ignore", "ignore", "inherit"] },
  );
  if (made.status !== 0) throw new Error(`expo-updates codesigning:generate (${made.status})`);
  chmodSync(join(folder, "private-key.pem"), 0o600);
}

function main(folder: string | undefined): void {
  if (!folder || !isAbsolute(folder))
    throw new Error("give one absolute path of a new folder, outside the repository");
  if (existsSync(folder)) throw new Error(`${folder} is already there; no key is ever replaced`);
  const out = join(app, "certificate.pem");
  if (existsSync(out)) throw new Error("the app has a certificate; remove it first to replace it");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const inside = relative(realpathSync(join(app, "../..")), realpathSync(folder));
  if (!inside.startsWith("..") && !isAbsolute(inside))
    throw new Error("the private key cannot be kept inside the repository");
  const made = mkdtempSync(join(tmpdir(), "novogent-certificate-"));
  try {
    makePhoneKey(folder, made);
    copyFileSync(join(made, "certificate.pem"), out);
  } finally {
    rmSync(made, { recursive: true, force: true });
  }
  console.log(`The private key is in ${folder}. Keep a copy offline; nobody can make it again.`);
  console.log("Commit apps/native/certificate.pem, after `pnpm native:raise`.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2).find((arg) => arg !== "--"));
  } catch (error) {
    console.error(`release:phone-key: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

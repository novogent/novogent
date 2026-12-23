/**
 * Compiles the phone app's code for both systems and signs it, for a server to hand to installed
 * apps (ADR-033):
 *
 *   node scripts/phone-code.mts --key <private key> --out <new folder>
 *
 * The folder holds `<native version>/<system>.json`, the manifest an app reads, `<system>.sig`, the
 * header that proves it, and `assets/` with every file, gzipped, under the SHA-256 of its content. The manifest names the
 * files by relative addresses, so one signature holds for every company's server.
 */
import { spawnSync } from "node:child_process";
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  type KeyObject,
  sign,
  X509Certificate,
} from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";

import { certificate } from "./certificate.mts";
import { type System, SYSTEMS } from "./fingerprint.mts";

const app = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const KEY_ID = "novogent";

interface Exported {
  fileMetadata: Record<System, { bundle: string; assets: { path: string; ext: string }[] }>;
}

export interface Signed {
  manifest: string;
  signature: string;
  /** Each file by its SHA-256 in hex, the name it is served under. */
  files: Map<string, Buffer>;
}

/** The signed manifest of one system's compiled code. `read` gives a file the export names. */
export function signedCode(
  exported: Exported["fileMetadata"][System],
  read: (path: string) => Buffer,
  release: { nativeVersion: number; version: string; createdAt: Date; config: object },
  key: KeyObject,
): Signed {
  const files = new Map<string, Buffer>();
  const asset = (path: string, extension: string) => {
    const content = read(path);
    const digest = createHash("sha256").update(content).digest();
    const name = digest.toString("hex");
    files.set(name, content);
    return {
      // The app looks a picture up by the name the compiler gave it.
      key: basename(path).replace(/\.[^.]+$/, ""),
      hash: digest.toString("base64url"),
      url: `assets/${name}`,
      contentType: extension === "hbc" ? "application/javascript" : "application/octet-stream",
      fileExtension: `.${extension}`,
    };
  };
  const body = {
    createdAt: release.createdAt.toISOString(),
    runtimeVersion: String(release.nativeVersion),
    launchAsset: asset(exported.bundle, "hbc"),
    assets: exported.assets.map(({ path, ext }) => asset(path, ext)),
    metadata: {},
    // `expo-constants` reads the app's configuration here once the app runs this code.
    extra: { version: release.version, expoClient: release.config },
  };
  const id = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const uuid = `${id.slice(0, 8)}-${id.slice(8, 12)}-4${id.slice(13, 16)}-8${id.slice(17, 20)}-${id.slice(20, 32)}`;
  const manifest = JSON.stringify({ id: uuid, ...body });
  const proof = sign("RSA-SHA256", Buffer.from(manifest), key).toString("base64");
  return { manifest, signature: `sig="${proof}", keyid="${KEY_ID}"`, files };
}

/** The private key, which has to be the other half of the certificate the app is built with. */
function signingKey(path: string): KeyObject {
  if (!certificate) throw new Error("The app has no certificate to check signed code against.");
  const key = createPrivateKey(readFileSync(path));
  const built = new X509Certificate(readFileSync(join(app, certificate)));
  if (!built.publicKey.equals(createPublicKey(key)))
    throw new Error(
      "The key is not the one of the app's certificate, so no app would take the code.",
    );
  return key;
}

function main(): void {
  const { values } = parseArgs({ options: { key: { type: "string" }, out: { type: "string" } } });
  if (!values.key || !values.out)
    throw new Error("Usage: phone-code.mts --key <private key> --out <new folder>");
  const out = resolve(values.out);
  if (existsSync(out)) throw new Error(`${out} is already there.`);
  const key = signingKey(values.key);
  const nativeVersion = (
    JSON.parse(readFileSync(join(app, "native-version.json"), "utf8")) as { version: number }
  ).version;
  const source = readFileSync(join(app, "../../packages/api/src/version.ts"), "utf8");
  const version = /NOVOGENT_VERSION = "([^"]+)"/.exec(source)?.[1];
  if (!version) throw new Error("packages/api/src/version.ts names no NOVOGENT_VERSION");

  const expo = join(app, "node_modules/.bin/expo");
  const env = { ...process.env, EXPO_NO_TELEMETRY: "1" };
  const told = spawnSync(expo, ["config", "--type", "public", "--json"], {
    cwd: app,
    encoding: "utf8",
    env,
  });
  if (told.status !== 0) throw new Error(`expo config failed (${told.status}): ${told.stderr}`);
  const config = JSON.parse(told.stdout) as object;

  const exported = mkdtempSync(join(tmpdir(), "novogent-phone-"));
  try {
    const wanted = SYSTEMS.flatMap((system) => ["--platform", system]);
    const { status } = spawnSync(expo, ["export", ...wanted, "--output-dir", exported], {
      cwd: app,
      stdio: "inherit",
      env,
    });
    if (status !== 0) throw new Error(`expo export failed (${status})`);
    const { fileMetadata } = JSON.parse(
      readFileSync(join(exported, "metadata.json"), "utf8"),
    ) as Exported;
    const createdAt = new Date();
    const folder = join(out, String(nativeVersion));
    mkdirSync(folder, { recursive: true });
    mkdirSync(join(out, "assets"));
    for (const system of SYSTEMS) {
      const signed = signedCode(
        fileMetadata[system],
        (path) => readFileSync(join(exported, path)),
        { nativeVersion, version, createdAt, config },
        key,
      );
      writeFileSync(join(folder, `${system}.json`), signed.manifest);
      writeFileSync(join(folder, `${system}.sig`), signed.signature);
      for (const [name, content] of signed.files)
        writeFileSync(join(out, "assets", name), gzipSync(content));
    }
    console.log(`phone code ${version} for native version ${nativeVersion}: ${out}`);
  } finally {
    rmSync(exported, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`phone code: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

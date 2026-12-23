import { execFile } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";

import { repository } from "./paths.ts";

const run = promisify(execFile);
const app = resolve(repository, "apps/native");
const signer = resolve(repository, ".cache/native-signer");

/** The throwaway certificate a tested build checks code against; one lasts, so builds do too. */
export async function testCertificate(): Promise<string> {
  const certificate = join(signer, "certificate/certificate.pem");
  if (!existsSync(certificate)) {
    mkdirSync(signer, { recursive: true, mode: 0o700 });
    const into = ["--key-output-directory", join(signer, "key")];
    const beside = ["--certificate-output-directory", join(signer, "certificate")];
    const named = ["--certificate-common-name", "Novogent test"];
    const lasting = ["--certificate-validity-duration-years", "10"];
    const make = ["codesigning:generate", ...into, ...beside, ...lasting, ...named];
    await run(join(app, "node_modules/.bin/expo-updates"), make, { cwd: app });
  }
  return certificate;
}

/** Compiles and signs newer code whose mark is `mark`, a file of native/code. */
async function compile(mark: string, out: string): Promise<void> {
  const args = [
    "scripts/phone-code.mts",
    "--key",
    join(signer, "key/private-key.pem"),
    "--out",
    out,
  ];
  await run(process.execPath, args, {
    cwd: app,
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      NOVOGENT_PHONE_CERTIFICATE: await testCertificate(),
      NOVOGENT_PHONE_MARK: mark,
      EXPO_OVERRIDE_METRO_CONFIG: resolve(repository, "tooling/e2e/native/code/metro.config.cjs"),
    },
  });
}

/** Copies the code in `from` and changes each file `pick` names. */
function spoil(from: string, to: string, pick: RegExp, change: (old: Buffer) => Buffer | string) {
  cpSync(from, to, { recursive: true });
  for (const file of readdirSync(to, { recursive: true, encoding: "utf8" }))
    if (pick.test(file)) writeFileSync(join(to, file), change(readFileSync(join(to, file))));
}

export interface Offers {
  /** The folder the server hands out, for NOVOGENT_PHONE_DIR. */
  readonly folder: string;
  readonly url: string;
  /** Offers the code named `name`: none, unsigned, altered, replaced, changed or crashing. */
  offer(name: string): boolean;
  close(): void;
}

/** Makes every kind of code the update spec offers under `dir`, and lets the spec choose one. */
export async function codeOffers(dir: string): Promise<Offers> {
  const all = join(dir, "code");
  const folder = join(dir, "phone");
  mkdirSync(join(all, "none"), { recursive: true });
  await compile("changed.js", join(all, "changed"));
  // Later, so the app takes it for newer than the changed code.
  await compile("crashing.js", join(all, "crashing"));
  spoil(join(all, "changed"), join(all, "unsigned"), /\.sig$/, () => 'keyid="novogent"');
  spoil(join(all, "changed"), join(all, "altered"), /\d\/(?:ios|android)\.json$/, (old) =>
    old.toString().replace(/"createdAt":"\d+/, '"createdAt":"2999'),
  );
  spoil(join(all, "changed"), join(all, "replaced"), /^assets\//, () => gzipSync("other code"));

  const offer = (name: string): boolean => {
    if (!readdirSync(all).includes(name)) return false;
    symlinkSync(join(all, name), `${folder}.next`);
    renameSync(`${folder}.next`, folder);
    return true;
  };
  offer("none");
  const listener = createServer((request, response) => {
    response.writeHead(offer((request.url ?? "").slice(1)) ? 200 : 404).end();
  });
  await new Promise<void>((listening) => listener.listen(0, "127.0.0.1", listening));
  return {
    folder,
    url: `http://localhost:${(listener.address() as AddressInfo).port}`,
    offer,
    close: () => void listener.close(),
  };
}

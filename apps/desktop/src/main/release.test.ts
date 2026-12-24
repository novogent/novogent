import assert from "node:assert/strict";
import { test } from "node:test";

import {
  decideRelease,
  macSignatureArgs,
  missingFiles,
  macUpdateChannel,
  releaseFiles,
} from "../../scripts/release-plan.ts";

const linux = ["latest-linux.yml", "Novogent-0.0.2.AppImage", "novogent-desktop_0.0.2_amd64.deb"];

test("a release goes out only above the channel's latest, or adds a system the release lacks", () => {
  assert.deepEqual(
    decideRelease({ version: "0.0.2", latest: null, existing: null, files: linux }),
    {
      kind: "create",
    },
  );
  assert.deepEqual(
    decideRelease({ version: "0.0.2", latest: "v0.0.1", existing: null, files: linux }).kind,
    "create",
  );
  const same = decideRelease({ version: "0.0.2", latest: "v0.0.2", existing: null, files: linux });
  assert.equal(same.kind, "refuse");
  const mac = { tag: "v0.0.2", draft: false, assets: ["latest-mac.yml", "Novogent-0.0.2.dmg"] };
  assert.equal(
    decideRelease({ version: "0.0.2", latest: "v0.0.2", existing: mac, files: linux }).kind,
    "add",
  );
  const again = decideRelease({
    version: "0.0.2",
    latest: "v0.0.2",
    existing: { tag: "v0.0.2", draft: false, assets: linux },
    files: linux,
  });
  assert.ok(again.kind === "refuse" && again.reason.includes("latest-linux.yml"));
  const draft = {
    tag: "v0.0.2",
    draft: true,
    assets: ["novogent-0.0.2.tgz", "novogent-release.json"],
  };
  assert.equal(
    decideRelease({ version: "0.0.2", latest: "v0.0.1", existing: draft, files: linux }).kind,
    "finish",
  );
  assert.equal(
    decideRelease({ version: "0.0.2", latest: "v0.0.3", existing: draft, files: linux }).kind,
    "refuse",
    "a draft does not bring an older version back",
  );
});

test("a macOS build with no certificate to sign it is signed ad hoc, never left unsigned", () => {
  const adHoc = ["--config.mac.identity=-", "--config.mac.hardenedRuntime=false"];
  const none = "     0 valid identities found\n";
  assert.deepEqual(macSignatureArgs({ env: {}, identities: none }), adHoc);
  assert.deepEqual(macSignatureArgs({ env: { CSC_LINK: " " }, identities: none }), adHoc);
  const keychain = `  1) ${"B2CF6BD5".repeat(5)} "Apple Development: Someone (TEAM123456)"\n`;
  assert.deepEqual(
    macSignatureArgs({ env: { CSC_IDENTITY_AUTO_DISCOVERY: "false" }, identities: keychain }),
    adHoc,
  );
  assert.deepEqual(macSignatureArgs({ env: {}, identities: keychain }), []);
  const revoked = keychain.replace(/"$/m, '" (CSSMERR_TP_CERT_REVOKED)');
  assert.notEqual(revoked, keychain);
  assert.deepEqual(macSignatureArgs({ env: {}, identities: revoked }), adHoc);
  const valid = "0A1B2C3D".repeat(5);
  assert.deepEqual(
    macSignatureArgs({
      env: {},
      identities: `${revoked}  2) ${valid} "Apple Development: Other (TEAM654321)"\n`,
    }),
    [`--config.mac.identity=${valid}`],
    "electron-builder would take the revoked one, which is listed first",
  );
  assert.deepEqual(
    macSignatureArgs({ env: { CSC_LINK: "certificate.p12" }, identities: none }),
    [],
  );
});

test("each macOS architecture has its own update channel", () => {
  assert.equal(macUpdateChannel("arm64"), "latest-arm64");
  assert.equal(macUpdateChannel("x64"), "latest-x64");
  assert.deepEqual(
    releaseFiles([
      "latest-arm64-mac.yml",
      "latest-x64-mac.yml",
      "Novogent-0.0.2-arm64.dmg",
      "Novogent-0.0.2.dmg",
      "Novogent-0.0.2-arm64-mac.zip",
      "Novogent-0.0.2-mac.zip",
    ]),
    [
      "Novogent-0.0.2-arm64-mac.zip",
      "Novogent-0.0.2-arm64.dmg",
      "Novogent-0.0.2-mac.zip",
      "Novogent-0.0.2.dmg",
      "latest-arm64-mac.yml",
      "latest-x64-mac.yml",
    ],
  );
});

test("the update files, installers and block maps go to the channel, the builder's notes do not", () => {
  assert.deepEqual(
    releaseFiles([
      "builder-debug.yml",
      "builder-effective-config.yaml",
      "latest-linux.yml",
      "linux-unpacked",
      "Novogent-0.0.2.AppImage",
      "Novogent-0.0.2.AppImage.blockmap",
      "novogent-desktop_0.0.2_amd64.deb",
    ]),
    [
      "Novogent-0.0.2.AppImage",
      "Novogent-0.0.2.AppImage.blockmap",
      "latest-linux.yml",
      "novogent-desktop_0.0.2_amd64.deb",
    ],
  );
  assert.deepEqual(
    releaseFiles([
      "latest-mac.yml",
      "Novogent-0.0.2.dmg",
      "Novogent-0.0.2.dmg.blockmap",
      "Novogent-0.0.2-mac.zip",
      "Novogent-0.0.2-mac.zip.blockmap",
      "latest.yml",
      "Novogent Setup 0.0.2.exe",
      "Novogent Setup 0.0.2.exe.blockmap",
      "mac-universal",
      "win-unpacked",
    ]),
    [
      "Novogent Setup 0.0.2.exe",
      "Novogent Setup 0.0.2.exe.blockmap",
      "Novogent-0.0.2-mac.zip",
      "Novogent-0.0.2-mac.zip.blockmap",
      "Novogent-0.0.2.dmg",
      "Novogent-0.0.2.dmg.blockmap",
      "latest-mac.yml",
      "latest.yml",
    ],
  );
});

test("an update file that names a file under another name is found before the release", () => {
  const update = "version: 1.0.0\nfiles:\n  - url: Novogent-Setup-1.0.0.exe\n    sha512: x\n";
  assert.deepEqual(missingFiles(update, ["Novogent-Setup-1.0.0.exe"]), []);
  assert.deepEqual(missingFiles(update, ["Novogent Setup 1.0.0.exe"]), [
    "Novogent-Setup-1.0.0.exe",
  ]);
});

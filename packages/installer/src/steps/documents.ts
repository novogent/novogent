import { createHash } from "node:crypto";
import { createWriteStream, existsSync, readdirSync } from "node:fs";
import { mkdir, mkdtemp, rename, rm, statfs } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

import { layoutOf, serviceHome } from "../layout";
import { run, which } from "../run";

// LibreOffice draws slides and Word files for the app (ADR-022). A computer that has it is used as
// it is; elsewhere an owner has Novogent bring a pinned build of its own, which needs no
// administrator and touches nothing outside the installation's folder.

const VERSION = "26.8.3.1";
// The project's archive keeps every build; the download mirrors drop one once the next is out.
const ARCHIVE = `https://downloadarchive.documentfoundation.org/libreoffice/old/${VERSION}`;

interface Build {
  file: string;
  bytes: number;
  sha256: string;
}

const BUILDS: Readonly<Record<string, Build>> = {
  "darwin-arm64": {
    file: `mac/aarch64/LibreOffice_${VERSION}_MacOS_aarch64.dmg`,
    bytes: 300_731_117,
    sha256: "66524a2350123ab7dfd48c76be86f3e8e371fb2e2acb606cd0e734e9aa455454",
  },
  "darwin-x64": {
    file: `mac/x86_64/LibreOffice_${VERSION}_MacOS_x86-64.dmg`,
    bytes: 309_964_250,
    sha256: "b9d0061af6f447c2aa3a866a11a77d66e56fe1b7cbd7020442ade7a92a3a6f6b",
  },
  "linux-x64": {
    file: `deb/x86_64/LibreOffice_${VERSION}_Linux_x86-64_deb.tar.gz`,
    bytes: 221_377_373,
    sha256: "e7cd3538e85818ff9dd9bb65386769fde927011242aace5a144989f4000dcabf",
  },
  "linux-arm64": {
    file: `deb/aarch64/LibreOffice_${VERSION}_Linux_aarch64_deb.tar.gz`,
    bytes: 209_602_603,
    sha256: "378a0766e4a815a5a96fb7473f346d072e23e3cc28606bdc8cd6f834cfaa14db",
  },
  "win32-x64": {
    file: `win/x86_64/LibreOffice_${VERSION}_Win_x86-64.msi`,
    bytes: 376_311_808,
    sha256: "0e6918c273eabbdbbd800ee0dacbbf130a14c13c2e4cec861b06dd59e015bf94",
  },
  "win32-arm64": {
    file: `win/aarch64/LibreOffice_${VERSION}_Win_aarch64.msi`,
    bytes: 362_065_920,
    sha256: "8ee2ef81ca4103d3eeb06ca9f4ef0b5cbb83357d21d14a449f767bfb29183158",
  },
};

/** The download, its unpacked copy and the files of the unpacking stand on the disk together. */
const SPACE_BYTES = 3_000_000_000;
const DOWNLOAD_MS = 60 * 60_000;
const UNPACK_MS = 15 * 60_000;

/** Where the program lies in an unpacked build, by system. */
const PROGRAMS = [
  "LibreOffice.app/Contents/MacOS/soffice",
  "program/soffice",
  "program/soffice.com",
  "LibreOffice/program/soffice.com",
];

const inside = (folder: string): string | null =>
  PROGRAMS.map((path) => join(folder, path)).find((path) => existsSync(path)) ?? null;

/** The workspaces of one installation share its copy. */
const ownFolder = (home: string) => join(serviceHome(home), "office");

function standardPlaces(): string[] {
  if (process.platform === "darwin") return ["/Applications", join(homedir(), "Applications")];
  if (process.platform === "win32")
    return [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"]].flatMap((folder) =>
      folder ? [join(folder, "LibreOffice")] : [],
    );
  const versions = existsSync("/opt")
    ? readdirSync("/opt").filter((name) => name.startsWith("libreoffice"))
    : [];
  return ["/usr/lib/libreoffice", ...versions.map((name) => join("/opt", name))];
}

/**
 * The LibreOffice program to run: the installation's own copy, one on PATH, or one where its own
 * installer puts it. Null when this computer has none.
 */
export function findOffice(home?: string): string | null {
  const own = home ? inside(ownFolder(home)) : null;
  if (own) return own;
  const named = which("soffice") ?? which("libreoffice");
  if (named) return named;
  for (const folder of standardPlaces()) {
    const found = inside(folder);
    if (found) return found;
  }
  return null;
}

/**
 * The bytes a set-up of the installation at `home` downloads, or null where there is no build
 * Novogent can unpack. A container's folder holds only its data: its programs come with its image.
 */
export function officeDownload(home: string): number | null {
  if (!existsSync(layoutOf(serviceHome(home)).state)) return null;
  const build = BUILDS[`${process.platform}-${process.arch}`];
  if (!build || (process.platform === "linux" && !which("dpkg-deb"))) return null;
  return build.bytes;
}

export type OfficeStep = "download" | "unpack";

export class OfficeError extends Error {
  override name = "OfficeError";
  constructor(
    readonly problem: "space" | "download" | "unpack",
    message: string,
  ) {
    super(message);
  }
}

/** The body's pieces; a reader is the one way both the platform's and Node's types agree on. */
async function* piecesOf(response: Response): AsyncGenerator<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) return;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    yield value;
  }
}

async function download(
  build: Build,
  target: string,
  tell: (fraction: number) => void,
): Promise<void> {
  const address = `${ARCHIVE}/${build.file}`;
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(DOWNLOAD_MS) });
    if (!response.ok) throw new Error(`answered ${response.status}`);
    const hash = createHash("sha256");
    let received = 0;
    const count = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        received += chunk.length;
        hash.update(chunk);
        tell(received / build.bytes);
        done(received > build.bytes ? new Error("is larger than it should be") : null, chunk);
      },
    });
    await pipeline(Readable.from(piecesOf(response)), count, createWriteStream(target));
    if (hash.digest("hex") !== build.sha256) throw new Error("is not the pinned build");
  } catch (error) {
    throw new OfficeError(
      "download",
      `${address}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/** Runs a system tool of the unpacking, and fails with what it said. */
async function tool(command: string, args: readonly string[], verbatim = false): Promise<void> {
  const result = await run(command, args, { timeoutMs: UNPACK_MS, verbatim });
  if (!result.ok)
    throw new OfficeError("unpack", `${command}: ${result.stderr.trim() || result.stdout.trim()}`);
}

/** Unpacks the downloaded build into `target` without administrator rights. */
async function unpack(file: string, work: string, target: string): Promise<void> {
  if (process.platform === "darwin") {
    const mount = join(work, "mount");
    await mkdir(mount);
    await tool("hdiutil", [
      "attach",
      file,
      "-nobrowse",
      "-readonly",
      "-noautoopen",
      "-mountpoint",
      mount,
    ]);
    try {
      await tool("ditto", [join(mount, "LibreOffice.app"), join(target, "LibreOffice.app")]);
    } finally {
      await run("hdiutil", ["detach", mount, "-force"]);
    }
    return;
  }
  if (process.platform === "win32") {
    // An administrative install only lays the files out: it registers nothing and asks for nobody.
    // It wants the quotes around a property's value, not around the whole argument as Node sets them
    // for a path with a space in it.
    await tool("msiexec", ["/a", `"${file}"`, "/qn", `TARGETDIR="${target}"`], true);
    return;
  }
  const packages = join(work, "packages");
  const root = join(work, "root");
  await Promise.all([mkdir(packages), mkdir(root)]);
  await tool("tar", ["-xzf", file, "-C", packages, "--strip-components=1"]);
  const folder = join(packages, "DEBS");
  for (const name of readdirSync(folder).filter((each) => each.endsWith(".deb")))
    await tool("dpkg-deb", ["-x", join(folder, name), root]);
  const placed = readdirSync(join(root, "opt")).find((name) => name.startsWith("libreoffice"));
  if (!placed) throw new OfficeError("unpack", "the packages hold no program");
  await rm(target, { recursive: true, force: true });
  await rename(join(root, "opt", placed), target);
}

/**
 * Brings the pinned LibreOffice into the installation's folder and returns its program. The copy
 * takes its place only once it is whole, so an interrupted set-up leaves none.
 */
export async function installOffice(
  home: string,
  tell: (step: OfficeStep, fraction: number | null) => void,
): Promise<string> {
  const build = BUILDS[`${process.platform}-${process.arch}`];
  if (!build) throw new OfficeError("unpack", "no build for this computer");
  const folder = ownFolder(home);
  const parent = dirname(folder);
  await mkdir(parent, { recursive: true, mode: 0o700 });
  const disk = await statfs(parent);
  if (disk.bavail * disk.bsize < SPACE_BYTES)
    throw new OfficeError("space", "less than 3 GB is free");
  // What a set-up left that was cut off halfway.
  for (const name of readdirSync(parent).filter((each) => each.startsWith(".office-")))
    await rm(join(parent, name), { recursive: true, force: true });
  const work = await mkdtemp(join(parent, ".office-"));
  try {
    tell("download", 0);
    const file = join(work, build.file.slice(build.file.lastIndexOf("/") + 1));
    await download(build, file, (fraction) => tell("download", fraction));
    tell("unpack", null);
    const fresh = join(work, "fresh");
    await mkdir(fresh);
    await unpack(file, work, fresh);
    if (!inside(fresh)) throw new OfficeError("unpack", "the build holds no program");
    await rm(folder, { recursive: true, force: true });
    await rename(fresh, folder);
  } catch (error) {
    if (error instanceof OfficeError) throw error;
    throw new OfficeError("unpack", error instanceof Error ? error.message : String(error));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
  const program = inside(folder);
  if (!program) throw new OfficeError("unpack", "the build holds no program");
  return program;
}

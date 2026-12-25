import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { SLIDES_MAX } from "../schemas/file-kinds";

// Office files are drawn by LibreOffice as a PDF. The file may come from anywhere, so the program
// runs on its own for each file, with an empty profile that forbids macros and outside content, no
// way out to the network by its settings, and a time limit. That is the program's own promise, not a
// wall of the operating system.

const LIMIT_MS = 120_000;
const KEPT_MS = 24 * 60 * 60_000;
const KEPT_BYTES = 500 * 1024 * 1024;
/** How long a file that could not be drawn is not tried again. */
const FAILED_MS = 10 * 60_000;

/** The kinds drawn, by ending, with the filter that writes each as a PDF. */
const FILTERS: Readonly<Record<string, string>> = {
  pptx: "impress_pdf_Export",
  ppt: "impress_pdf_Export",
  odp: "impress_pdf_Export",
  docx: "writer_pdf_Export",
};
export const draws = (extension: string): boolean => extension in FILTERS;

const setting = (path: string, name: string, value: string | number | boolean) =>
  `<item oor:path="${path}"><prop oor:name="${name}" oor:op="fuse"><value>${value}</value></prop></item>`;
const SCRIPTING = "/org.openoffice.Office.Common/Security/Scripting";
const INTERNET = "/org.openoffice.Inet/Settings";
const PROFILE = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
  setting(SCRIPTING, "MacroSecurityLevel", 3),
  setting(SCRIPTING, "DisableMacrosExecution", true),
  setting(SCRIPTING, "DisableActiveContent", true),
  setting(SCRIPTING, "BlockUntrustedRefererLinks", true),
  setting(INTERNET, "ooInetProxyType", 2),
  setting(INTERNET, "ooInetHTTPProxyName", "127.0.0.1"),
  setting(INTERNET, "ooInetHTTPProxyPort", 9),
  "</oor:items>",
].join("");

/** A port nothing answers on: whatever still asks for the network is refused at once. */
const NOWHERE = "http://127.0.0.1:9";

function programEnv(home: string): NodeJS.ProcessEnv {
  const { PATH, SystemRoot, SYSTEMROOT, WINDIR, COMSPEC } = process.env;
  return {
    PATH,
    SystemRoot,
    SYSTEMROOT,
    WINDIR,
    COMSPEC,
    HOME: home,
    USERPROFILE: home,
    TMPDIR: home,
    TEMP: home,
    TMP: home,
    LANG: "C.UTF-8",
    http_proxy: NOWHERE,
    https_proxy: NOWHERE,
    HTTP_PROXY: NOWHERE,
    HTTPS_PROXY: NOWHERE,
    ...(process.platform === "linux" ? { SAL_USE_VCLPLUGIN: "svp" } : {}),
  };
}

/** Runs the program to its end, or kills it with everything it started when its time is up. */
function runProgram(program: string, args: readonly string[], home: string): Promise<boolean> {
  return new Promise((done) => {
    const windows = process.platform === "win32";
    const child = spawn(program, args, {
      cwd: home,
      env: programEnv(home),
      stdio: "ignore",
      windowsHide: true,
      // A group of its own on Unix, since the launcher starts the program as another process.
      detached: !windows,
    });
    const timer = setTimeout(() => {
      if (child.pid === undefined) return;
      if (windows) spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
      else
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          // It ended by itself just now.
        }
    }, LIMIT_MS);
    const end = (ok: boolean) => {
      clearTimeout(timer);
      done(ok);
    };
    child.once("error", () => end(false));
    child.once("close", (code) => end(code === 0));
  });
}

/** Draws `bytes` as a PDF into `target`; false when the program could not. */
async function convert(
  program: string,
  bytes: Uint8Array,
  extension: string,
  target: string,
): Promise<boolean> {
  const filter = FILTERS[extension];
  if (!filter) return false;
  const work = await mkdtemp(join(tmpdir(), "novogent-office-"));
  try {
    const profile = join(work, "profile");
    await mkdir(join(profile, "user"), { recursive: true });
    await writeFile(join(profile, "user", "registrymodifications.xcu"), PROFILE);
    const file = join(work, `document.${extension}`);
    await writeFile(file, bytes, { mode: 0o600 });
    const range = JSON.stringify({ PageRange: { type: "string", value: `1-${SLIDES_MAX}` } });
    const drawn = await runProgram(
      program,
      [
        `-env:UserInstallation=${pathToFileURL(profile).href}`,
        "--headless",
        "--norestore",
        "--nolockcheck",
        "--nodefault",
        "--convert-to",
        filter === "impress_pdf_Export" ? `pdf:${filter}:${range}` : `pdf:${filter}`,
        "--outdir",
        join(work, "out"),
        file,
      ],
      work,
    );
    const pdf = join(work, "out", "document.pdf");
    // The program ends with 0 for a file it could not read, too.
    const size = drawn
      ? await stat(pdf).then(
          (info) => info.size,
          () => 0,
        )
      : 0;
    if (size === 0) return false;
    await writeFile(`${target}.part`, await readFile(pdf), { mode: 0o600 });
    await rename(`${target}.part`, target);
    return true;
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}

interface Kept {
  at: number;
  /** Null for a file that could not be drawn. */
  size: number | null;
}

/** Drawn files by the content they were drawn from, so another version is another entry. */
const kept = new Map<string, Kept>();
const running = new Map<string, Promise<boolean>>();
let last: Promise<unknown> = Promise.resolve();
let folder: string | null = null;

const PREFIX = "novogent-drawn-";

/** This process's own folder for drawn files. It goes with the process, or at the next start. */
function drawnFolder(): string {
  if (folder) return folder;
  for (const name of readdirSync(tmpdir())) {
    const pid = Number(new RegExp(`^${PREFIX}(\\d+)-`).exec(name)?.[1]);
    if (!pid || pid === process.pid) continue;
    try {
      process.kill(pid, 0);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ESRCH")
        rmSync(join(tmpdir(), name), { recursive: true, force: true });
    }
  }
  const made = mkdtempSync(join(tmpdir(), `${PREFIX}${process.pid}-`));
  process.once("exit", () => rmSync(made, { recursive: true, force: true }));
  folder = made;
  return made;
}

/** Drops what is too old, then the oldest until the rest fits. */
function tidy(): void {
  const now = Date.now();
  let total = [...kept.values()].reduce((sum, { size }) => sum + (size ?? 0), 0);
  for (const [key, { at, size }] of [...kept].toSorted((a, b) => a[1].at - b[1].at)) {
    if (now - at < (size === null ? FAILED_MS : KEPT_MS) && total <= KEPT_BYTES) continue;
    kept.delete(key);
    total -= size ?? 0;
    if (folder) rmSync(join(folder, `${key}.pdf`), { force: true });
  }
}
let sweep: NodeJS.Timeout | null = null;

const keyOf = (bytes: Uint8Array, extension: string) =>
  createHash("sha256").update(extension).update("\0").update(bytes).digest("hex");

/**
 * The file as a PDF, or null when it cannot be drawn. The same content is drawn once and kept for a
 * day at most; files are drawn one after another, as each takes much of the computer.
 */
export async function drawPdf(
  program: string,
  bytes: Uint8Array,
  extension: string,
): Promise<Buffer<ArrayBuffer> | null> {
  tidy();
  const key = keyOf(bytes, extension);
  const target = join(drawnFolder(), `${key}.pdf`);
  const held = kept.get(key);
  if (held?.size === null) return null;
  if (held) {
    const pdf = await readFile(target).catch(() => null);
    if (pdf) return pdf;
    kept.delete(key);
  }
  let drawing = running.get(key);
  if (!drawing) {
    const started = last.then(() => convert(program, bytes, extension, target)).catch(() => false);
    drawing = started.then(async (drawn) => {
      const size = drawn ? (await stat(target)).size : null;
      kept.set(key, { at: Date.now(), size });
      sweep ??= setInterval(tidy, 60 * 60_000).unref();
      return drawn;
    });
    last = started;
    running.set(key, drawing);
    void drawing.catch(() => undefined).finally(() => running.delete(key));
  }
  return (await drawing) ? readFile(target).catch(() => null) : null;
}

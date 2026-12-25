import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";

import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import { hermesProcessEnv, type HermesInstall } from "./install";

// Hermes writes a Markdown report as a Word file (`/api/fs/export-report`) with the Python
// environment its own document skills share. Building that environment downloads packages, so it
// happens only when somebody asks for it.

const run = promisify(execFile);
const BUILD_MS = 10 * 60_000;
const EXPORT_MS = 150_000;

const preflightSchema = z.object({
  formats: z.object({ docx: z.object({ available: z.boolean() }) }),
});

/** Whether Hermes can write a Word file into `folder`, which it checks without changing anything. */
export async function writesWord(
  api: Pick<HermesApi, "request">,
  folder: string,
): Promise<boolean> {
  const { formats } = await api.request("GET", "/api/fs/export-report/preflight", {
    query: { path: resolve(folder, "report.md") },
    schema: preflightSchema,
  });
  return formats.docx.available;
}

const exportedSchema = z.object({
  ok: z.literal(true),
  out_dir: z.string().min(1),
  /** Hermes opens the file again and compares its links, tables and pictures with the text. */
  outputs: z.object({ docx: z.object({ path: z.string().min(1), verified: z.literal(true) }) }),
});

/** Hermes would not write the text: a picture or a link in it that it cannot carry over. */
export class ReportRefused extends Error {
  override name = "ReportRefused";
}

/**
 * Writes Markdown as a Word file in a new folder inside `folder`, where its pictures lie, and
 * returns the file's place. Refused text leaves nothing behind.
 */
export async function writeWord(
  api: Pick<HermesApi, "request">,
  folder: string,
  text: string,
): Promise<string> {
  try {
    const { out_dir, outputs } = await api.request("POST", "/api/fs/export-report", {
      body: { path: resolve(folder, "report.md"), content: text, formats: ["docx"] },
      schema: exportedSchema,
      timeoutMs: EXPORT_MS,
    });
    return resolve(out_dir, outputs.docx.path);
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 422)
      throw new ReportRefused(error.reason);
    throw error;
  }
}

/**
 * The Python that Hermes's document skills run on, made current first: the command its skills give
 * a Bot. Only its answer's last line is the interpreter's path.
 */
export async function documentsPython(install: HermesInstall): Promise<string> {
  const { stdout } = await run(
    install.bin,
    ["pm", "environment", "documents", "--extra", "documents", "--extra", "documents-pdf"],
    { env: hermesProcessEnv(install), timeout: BUILD_MS, maxBuffer: 1 << 20, windowsHide: true },
  );
  const python = stdout.trim().split("\n").at(-1)?.trim();
  if (!python) throw new Error("Hermes named no Python for documents");
  return python;
}

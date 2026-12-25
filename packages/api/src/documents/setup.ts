import { documents, type HermesHub } from "@novogent/hermes";
import {
  findOffice,
  installOffice,
  OfficeError,
  officeDownload,
} from "@novogent/installer/documents";
import { tmpdir } from "node:os";

import type { Context } from "../context";
import type { DocumentsState, SetupProblem, SetupStep } from "../schemas/documents";
import { drawPdf } from "./office";
import { exportWord } from "./save";

// What writes and draws documents on this server: Hermes's Python environment for Word files, and
// LibreOffice for drawing. Both are large, so only an owner's press brings them, never the opening
// of a file.

type Where = Pick<Context, "installation" | "hermes">;

/** One at a time for the whole server: the program and the environment serve every workspace. */
let setup: DocumentsState["setup"] = { state: "idle" };
/** Homes whose Hermes wrote Word files when it was last asked; each question starts a program. */
const asked = new WeakMap<HermesHub, number>();
const ASKED_MS = 10 * 60_000;

async function word(hub: HermesHub): Promise<boolean> {
  if (Date.now() - (asked.get(hub) ?? 0) < ASKED_MS) return true;
  const writes = await documents.writesWord(hub.api, hub.api.filesRoot ?? tmpdir());
  if (writes) asked.set(hub, Date.now());
  return writes;
}

/** Asks Hermes anew after a file was not written: what wrote Word files may be gone since. */
export async function stillWritesWord(hub: HermesHub): Promise<boolean> {
  asked.delete(hub);
  return word(hub).catch(() => false);
}

export async function documentsState(context: Where): Promise<DocumentsState> {
  const hub = await context.hermes();
  return {
    word: await word(hub).catch(() => false),
    drawing: findOffice(context.installation) !== null,
    setup,
    download: context.installation ? officeDownload(context.installation) : null,
  };
}

async function runSetup(context: Where): Promise<void> {
  const at = (step: SetupStep, done: number | null = null) => {
    setup = { state: "running", step, done };
  };
  let problem: SetupProblem = "documents";
  try {
    const hub = await context.hermes();
    let program = findOffice(context.installation);
    if (!program && context.installation && officeDownload(context.installation) !== null)
      program = await installOffice(context.installation, (step, fraction) =>
        at(step, fraction === null ? null : Math.min(1, fraction)),
      );
    at("documents");
    await documents.documentsPython(hub.install);
    problem = "try";
    at("try");
    asked.delete(hub);
    const { bytes } = await exportWord(hub.api, { name: "Novogent", text: "# Novogent\n\nOK\n" });
    if (program && !(await drawPdf(program, bytes, "docx")))
      throw new Error("LibreOffice drew nothing");
    setup = { state: "idle" };
  } catch (error) {
    // @allow-console
    console.error("Setting documents up failed:", error instanceof Error ? error.message : error);
    setup = { state: "failed", problem: error instanceof OfficeError ? error.problem : problem };
  }
}

/** Brings what is missing, unless a set-up already runs; `documentsState` tells how it goes. */
export function setUpDocuments(context: Where): void {
  if (setup.state === "running") return;
  setup = { state: "running", step: "documents", done: null };
  void runSetup(context);
}

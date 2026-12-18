#!/usr/bin/env node
/**
 * PostToolUse(Edit|Write|MultiEdit|NotebookEdit): append the written path to
 * this session's ledger, which `stop-drift.mjs` and the generate rule of the
 * git guard read to tell this session's changes from other contributors' edits
 * in the shared checkout. Bookkeeping only: it never blocks, and a failed
 * append is swallowed.
 */
import { isEntryPoint, pass, readPayload, repositoryRoot } from "./hook-io.mjs";
import { recordWrite } from "./session-start.mjs";
import { toRepositoryRelative } from "./write-guard.mjs";

/** The repository-relative path a tool call wrote, or undefined outside the repository. */
export const writtenPath = (payload, root) => {
  const input = payload?.tool_input ?? {};
  const path = toRepositoryRelative(input.file_path ?? input.notebook_path, payload?.cwd, root);
  return path && !path.startsWith("../") ? path : undefined;
};

const main = async () => {
  const payload = await readPayload();
  const root = repositoryRoot();
  const path = writtenPath(payload, root);
  if (path && payload?.session_id) {
    try {
      recordWrite(root, payload.session_id, path);
    } catch {
      // A missing entry only lets stop-drift skip one declaration; never fail the edit.
    }
  }
  pass();
};

if (isEntryPoint(import.meta.url)) await main();

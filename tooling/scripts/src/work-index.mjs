import { execFileSync } from "node:child_process";
import { fail, MAX_RECORD_BYTES, parseRecord, validateGraph } from "./work-schema.mjs";
import { repositoryRoot } from "./work-store.mjs";

export const checkIndex = (root = repositoryRoot) => {
  const git = (args, options = {}) =>
    execFileSync("git", args, {
      cwd: root,
      maxBuffer: MAX_STORE_BYTES + MAX_INDEX_BYTES,
      ...options,
    });
  const list = () =>
    git(["ls-files", "--stage", "-z", "--", "docs/work/tasks", "docs/work/plans"], {
      encoding: "utf8",
      maxBuffer: MAX_INDEX_BYTES,
    });
  const snapshot = list();
  const entries = [];
  for (const line of snapshot.split("\0").filter(Boolean)) {
    const match = /^(\d+) ([a-f0-9]+) ([0-3])\t(.+)$/.exec(line);
    if (!match) fail("INVALID_INDEX", "Cannot parse the Git index entry.");
    const [, mode, oid, stage, path] = match;
    if (stage !== "0")
      fail("UNMERGED_RECORD", `${path}: resolve the index conflict before committing.`);
    if (!["100644", "100755"].includes(mode))
      fail("UNSAFE_FILE", `${path}: staged records must be regular files.`);
    if (/^docs\/work\/(tasks|plans)\/\.gitkeep$/.test(path)) continue;
    const record = /^docs\/work\/(tasks|plans)\/[^/]+\.md$/.exec(path);
    if (!record)
      fail("UNEXPECTED_ENTRY", `${path}: staged work must contain only flat Markdown records.`);
    entries.push({ path, oid, kind: record[1] === "tasks" ? "task" : "plan" });
  }
  if (entries.length > 10000)
    fail("STORE_TOO_LARGE", "The staged work store exceeds 10,000 records.");
  if (!entries.length) {
    if (list() !== snapshot)
      fail("CONCURRENT_EDIT", "The Git index changed during validation; retry.");
    return { valid: true, records: 0, scope: "index" };
  }
  const input = `${entries.map((entry) => entry.oid).join("\n")}\n`;
  const sizes = git(["cat-file", "--batch-check"], {
    input,
    encoding: "utf8",
    maxBuffer: MAX_INDEX_BYTES,
  })
    .trim()
    .split("\n");
  if (sizes.length !== entries.length)
    fail("INVALID_INDEX", "Git returned an incomplete staged-object inventory.");
  let total = 0;
  const lengths = sizes.map((line, index) => {
    const match = /^([a-f0-9]+) blob (\d+)$/.exec(line);
    if (!match || match[1] !== entries[index].oid)
      fail("INVALID_INDEX", "The index contains a missing or non-blob object.");
    const size = Number(match[2]);
    if (!Number.isSafeInteger(size) || size > MAX_RECORD_BYTES)
      fail("RECORD_TOO_LARGE", `${entries[index].path}: staged record exceeds 1 MiB.`);
    total += size;
    if (total > MAX_STORE_BYTES) fail("STORE_TOO_LARGE", "Staged work records exceed 64 MiB.");
    return size;
  });
  const batch = git(["cat-file", "--batch"], { input });
  let offset = 0;
  const records = entries.map((entry, index) => {
    const end = batch.indexOf(10, offset);
    const expected = `${entry.oid} blob ${lengths[index]}`;
    if (end === -1 || batch.subarray(offset, end).toString("ascii") !== expected)
      fail("INVALID_INDEX", "Git returned an unexpected staged-object header.");
    const start = end + 1;
    offset = start + lengths[index] + 1;
    if (batch[offset - 1] !== 10) fail("INVALID_INDEX", "Git returned a truncated staged object.");
    let source;
    try {
      source = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: true,
      }).decode(batch.subarray(start, offset - 1));
    } catch {
      fail("INVALID_UTF8", `${entry.path}: staged record is not UTF-8.`);
    }
    return parseRecord(entry.path, entry.kind, source);
  });
  if (offset !== batch.length) fail("INVALID_INDEX", "Git returned extra staged-object data.");
  validateGraph(records);
  if (list() !== snapshot)
    fail("CONCURRENT_EDIT", "The Git index changed during validation; retry.");
  return { valid: true, records: records.length, scope: "index" };
};

const MAX_STORE_BYTES = 64 * 1024 * 1024;
const MAX_INDEX_BYTES = 4 * 1024 * 1024;

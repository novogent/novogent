import { createHash, randomUUID } from "node:crypto";
import {
  closeSync,
  constants,
  fsyncSync,
  fstatSync,
  linkSync,
  lstatSync,
  openSync,
  readdirSync,
  readSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { hostname } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { fail, MAX_RECORD_BYTES, parseRecord, validateGraph } from "./work-schema.mjs";

export const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const digest = (source) => createHash("sha256").update(source).digest("hex");

export const openStore = (root = repositoryRoot) => {
  if (!["darwin", "linux"].includes(process.platform))
    fail(
      "UNSUPPORTED_PLATFORM",
      "Work storage currently supports local macOS and Linux filesystems.",
    );
  const repository = realpathSync(root);
  const work = join(repository, "docs/work");
  const directories = { task: join(work, "tasks"), plan: join(work, "plans") };
  for (const directory of [work, ...Object.values(directories)]) assertDirectory(directory);
  return {
    repository,
    work,
    directories,
    lockPath: join(work, ".create-record.lock"),
  };
};

export const readBoundedFile = (path, maxBytes = MAX_RECORD_BYTES) => {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1)
      fail("UNSAFE_FILE", `${path}: expected a regular file with one link.`);
    if (stat.size > maxBytes) fail("RECORD_TOO_LARGE", `${path}: exceeds ${maxBytes} bytes.`);
    const buffer = Buffer.alloc(stat.size + 1);
    let bytes = 0;
    while (bytes < buffer.length) {
      const count = readSync(fd, buffer, bytes, buffer.length - bytes, null);
      if (!count) break;
      bytes += count;
    }
    const after = fstatSync(fd);
    if (
      bytes !== stat.size ||
      after.size !== stat.size ||
      after.mtimeMs !== stat.mtimeMs ||
      after.ctimeMs !== stat.ctimeMs
    )
      fail("CONCURRENT_EDIT", `${path}: changed while reading; retry.`);
    try {
      return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
        buffer.subarray(0, bytes),
      );
    } catch {
      fail("INVALID_UTF8", `${path}: expected UTF-8 text.`);
    }
  } finally {
    closeSync(fd);
  }
};

export const scanStore = (store) => {
  const entries = readRawStore(store);
  const records = entries.map(({ path, kind, source }) => ({
    ...parseRecord(path, kind, source),
    hash: digest(source),
  }));
  validateGraph(records);
  return records;
};

export const readStore = (root) => {
  const store = openStore(root);
  assertUnlocked(store);
  const records = scanStore(store);
  assertSnapshot(store, records);
  assertUnlocked(store);
  return records;
};

export const withWorkLock = (root, operation) => {
  const store = openStore(root);
  let fd;
  try {
    fd = openSync(store.lockPath, "wx", 0o600);
  } catch (error) {
    if (error.code === "EEXIST") locked(store);
    throw error;
  }
  const stat = fstatSync(fd);
  const lock = {
    token: randomUUID(),
    pid: process.pid,
    host: hostname(),
    startedAt: new Date().toISOString(),
  };
  const lockSource = `${JSON.stringify(lock)}\n`;
  let initialized = false;
  const assertOwnership = () => {
    const current = lstatSync(store.lockPath);
    if (
      !current.isFile() ||
      current.ino !== stat.ino ||
      current.dev !== stat.dev ||
      current.nlink !== 1 ||
      readBoundedFile(store.lockPath, 4096) !== lockSource
    )
      fail(
        "LOCK_CHANGED",
        "The work lock changed; stop all writers and inspect storage before retrying.",
      );
  };
  try {
    writeFileSync(fd, lockSource);
    initialized = true;
    fsyncSync(fd);
    return operation(store, assertOwnership);
  } finally {
    closeSync(fd);
    const current = lstatSync(store.lockPath, { throwIfNoEntry: false });
    if (
      current?.isFile() &&
      current.ino === stat.ino &&
      current.dev === stat.dev &&
      (!initialized || readBoundedFile(store.lockPath, 4096) === lockSource)
    )
      unlinkSync(store.lockPath);
  }
};

export const assertSnapshot = (store, records) => {
  const current = readRawStore(store);
  const sources = new Map(records.map((record) => [record.path, record.source]));
  if (
    current.length !== sources.size ||
    current.some((entry) => sources.get(entry.path) !== entry.source)
  )
    fail("CONCURRENT_EDIT", "Work records changed during the operation; reread and retry.");
};

export const publishRecord = (store, path, source, { create, verify }) => {
  const target = join(store.repository, path);
  const directory = dirname(target);
  if (!Object.values(store.directories).includes(directory))
    fail("UNSAFE_PATH", "Record writes must target a task or plan directory.");
  const temporary = join(store.work, `.work-write-${randomUUID()}.tmp`);
  const fd = openSync(temporary, "wx", 0o600);
  let closed = false;
  let published = false;
  try {
    writeFileSync(fd, source);
    fsyncSync(fd);
    closeSync(fd);
    closed = true;
    verify();
    if (create) linkSync(temporary, target);
    else renameSync(temporary, target);
    published = true;
    if (create) unlinkSync(temporary);
    syncDirectory(directory);
    syncDirectory(store.work);
  } catch (error) {
    if (published)
      fail(
        "PUBLICATION_UNCERTAIN",
        `${path}: file was published but final durability confirmation failed (${error.code ?? error.message}). Reread it before retrying.`,
      );
    throw error;
  } finally {
    if (!closed) closeSync(fd);
    if (lstatSync(temporary, { throwIfNoEntry: false })) unlinkSync(temporary);
  }
};

export const inspectLock = (root) => {
  const store = openStore(root);
  const lock = lstatSync(store.lockPath, { throwIfNoEntry: false });
  return {
    held: Boolean(lock),
    details: lock ? readBoundedFile(store.lockPath, 4096) : null,
    temporaryFiles: readdirSync(store.work)
      .filter((name) => /^\.work-write-.*\.tmp$/.test(name))
      .sort(),
  };
};

const readRawStore = (store) => {
  const entries = [];
  let bytes = 0;
  assertDirectory(store.work);
  for (const [kind, directory] of Object.entries(store.directories)) {
    assertDirectory(directory);
    for (const filename of readdirSync(directory).sort()) {
      if (filename === ".gitkeep") continue;
      const absolute = join(directory, filename);
      const path = relative(store.repository, absolute).split(sep).join("/");
      if (!filename.endsWith(".md"))
        fail("UNEXPECTED_ENTRY", `${path}: only flat Markdown records and .gitkeep are allowed.`);
      const source = readBoundedFile(absolute);
      bytes += Buffer.byteLength(source);
      if (entries.length >= 10000 || bytes > 64 * 1024 * 1024)
        fail(
          "STORE_TOO_LARGE",
          "Work storage exceeds 10,000 records or 64 MiB; partitioning requires a contract change.",
        );
      entries.push({ path, kind, source });
    }
  }
  return entries;
};

const assertDirectory = (directory) => {
  if (!lstatSync(directory).isDirectory() || realpathSync(directory) !== directory)
    fail("UNSAFE_DIRECTORY", `${directory} must be a real directory in the repository.`);
};
const assertUnlocked = (store) => {
  if (lstatSync(store.lockPath, { throwIfNoEntry: false })) locked(store);
};
const locked = (store) =>
  fail(
    "WORK_LOCKED",
    `Work creation is locked by another operation. Inspect ${store.lockPath} with pnpm work lock; never steal a live lock.`,
  );
const syncDirectory = (directory) => {
  const fd = openSync(directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
};

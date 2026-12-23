import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  candidateIds,
  configFolders,
  copiesRoot,
  copyKey,
  dataFolders,
  downloadMarker,
  expandExec,
  fetchCopy,
  isSameFile,
  localCandidate,
  localName,
  openFile,
  openFileRequestSchema,
  parseDesktopEntry,
  parseGlobs,
  parseMimeApps,
  parseMimeCache,
  parseSubclasses,
  opensAsDocument,
  rawFileUrl,
  splitExec,
  staleCopies,
  typeByName,
  withParents,
  type OpenFileHost,
} from "./open-file.ts";

const request = (over: Record<string, unknown> = {}) => ({
  path: "reports/2026/plan.pdf",
  size: 12,
  at: 1_700_000_000_000,
  serverPath: null,
  how: "open",
  ...over,
});

test("a request names a file inside the working folder and one of three ways to open it", () => {
  assert.equal(openFileRequestSchema.safeParse(request()).success, true);
  for (const path of [
    "",
    "/etc/passwd",
    "a/../../b",
    "..",
    "a\\b",
    "a\0b",
    "a//b",
    "a".repeat(4097),
  ]) {
    assert.equal(openFileRequestSchema.safeParse(request({ path })).success, false, path);
  }
  assert.equal(openFileRequestSchema.safeParse(request({ size: -1 })).success, false);
  assert.equal(openFileRequestSchema.safeParse(request({ size: 1.5 })).success, false);
  assert.equal(openFileRequestSchema.safeParse(request({ how: "run" })).success, false);
  assert.equal(openFileRequestSchema.safeParse(request({ at: null })).success, true);
});

test("only documents, pictures, sound and video open with the system's default app", () => {
  const programs =
    "setup.EXE a.sh run.command x.desktop a.tar.py a.lnk help.chm console.msc add.xll";
  const carriers =
    "site.webloc disk.iso profile.mobileconfig macro.docm page.html drawing.svg a.zip";
  const unknown = ["a.exe. ", "README", ".pdf", "plan.pdf.unknown"];
  for (const name of [...programs.split(" "), ...carriers.split(" "), ...unknown])
    assert.equal(opensAsDocument(name), false, name);
  for (const name of ["plan.PDF", "notes.md", "exe.txt", "photo.jpeg", "a.docx", "talk.mp4"])
    assert.equal(opensAsDocument(name), true, name);
});

test("the copy's name is safe on every file system and keeps its extension", () => {
  assert.equal(localName("reports/2026/plan.pdf"), "plan.pdf");
  assert.equal(localName('a/b<c>:"d|?*\u0001.txt. '), "bcd.txt");
  assert.equal(localName("a/..."), "file");
  assert.equal(localName("CON.txt"), "_CON.txt");
  const long = localName(`${"ş".repeat(300)}.docx`);
  assert.ok(Buffer.byteLength(long) < 200);
  assert.ok(long.endsWith(".docx"));
  assert.equal(localName("a/b.ex:e"), "b.exe", "the cleaned name is checked again before opening");
  assert.equal(localName("a/plan\u202efdp.exe"), "planfdp.exe", "no reversed text");
});

test("a copy is keyed by workspace address, path, size and last change", () => {
  const key = copyKey("https://n.example.com", { path: "a.txt", size: 1, at: 2 });
  assert.match(key, /^[0-9a-f]{16}$/);
  assert.equal(copyKey("https://n.example.com", { path: "a.txt", size: 1, at: 2 }), key);
  assert.notEqual(copyKey("https://n.example.com", { path: "a.txt", size: 1, at: 3 }), key);
  assert.notEqual(copyKey("https://n.example.com", { path: "a.txt", size: 2, at: 2 }), key);
  assert.equal(
    rawFileUrl("https://n.example.com", "a b/ç&x.txt"),
    "https://n.example.com/files/raw?path=a%20b%2F%C3%A7%26x.txt",
  );
});

test("the real file is used only when it is the one the server listed", () => {
  const listed = { size: 10, at: 5_000 };
  assert.equal(isSameFile({ file: true, size: 10, mtimeMs: 6_500 }, listed), true);
  assert.equal(isSameFile({ file: true, size: 10, mtimeMs: 7_500 }, listed), false);
  assert.equal(isSameFile({ file: true, size: 11, mtimeMs: 5_000 }, listed), false);
  assert.equal(isSameFile({ file: false, size: 10, mtimeMs: 5_000 }, listed), false);
  assert.equal(isSameFile(null, listed), false);
  assert.equal(isSameFile({ file: true, size: 10, mtimeMs: 1 }, { size: 10, at: null }), true);

  assert.equal(localCandidate("/srv/work/a.txt", "linux"), "/srv/work/a.txt");
  assert.equal(localCandidate("work/a.txt", "linux"), null);
  assert.equal(localCandidate("C:\\work\\a.txt", "linux"), null);
  assert.equal(localCandidate("C:\\work\\a.txt", "win32"), "C:\\work\\a.txt");
  assert.equal(localCandidate("\\\\host\\share\\a.txt", "win32"), null, "never a network path");
  assert.equal(localCandidate("/srv/work/a.txt", "win32"), null);
  assert.equal(localCandidate(null, "linux"), null);
});

test("copies older than a day are removed, and nothing else in the folder", () => {
  const day = 24 * 60 * 60 * 1000;
  const now = 10 * day;
  assert.deepEqual(
    staleCopies(
      [
        { name: "0123456789abcdef", mtimeMs: now - day - 1 },
        { name: "fedcba9876543210", mtimeMs: now - 1000 },
        { name: "someone-elses", mtimeMs: 0 },
      ],
      now,
    ),
    ["0123456789abcdef"],
  );
});

test("an Exec line becomes a command with the file as one argument", () => {
  const file = "/tmp/my file $(x).txt";
  assert.deepEqual(expandExec("gedit %U", file), { command: "gedit", args: [file] });
  assert.deepEqual(
    expandExec('"/opt/My App/run" --name "a \\"b\\" \\$c" %i %c %k --open=%f %%', file),
    {
      command: "/opt/My App/run",
      args: ["--name", 'a "b" $c', `--open=${file}`, "%"],
    },
  );
  assert.deepEqual(expandExec("flatpak run --file-forwarding org.x.App @@ %F @@", file), {
    command: "flatpak",
    args: ["run", "--file-forwarding", "org.x.App", "@@", file, "@@"],
  });
  assert.equal(expandExec("settings-panel", file), null, "a program that takes no file");
  assert.equal(expandExec('broken "quote %f', file), null);
  assert.deepEqual(splitExec('a  "" b'), ["a", "", "b"]);
});

test("a .desktop file gives the program's name in the person's language and its command", () => {
  const entry = [
    "# comment",
    "[Desktop Entry]",
    "Type=Application",
    "Name=Text Editor",
    "Name[tr]=Metin Düzenleyici",
    "Name[de]=Texteditor",
    "Exec=gnome-text-editor %U",
    "",
    "[Desktop Action new-window]",
    "Name=New Window",
    "Exec=gnome-text-editor --new-window",
  ].join("\n");
  assert.deepEqual(parseDesktopEntry(entry, "tr"), {
    name: "Metin Düzenleyici",
    exec: "gnome-text-editor %U",
  });
  assert.equal(parseDesktopEntry(entry, "en")?.name, "Text Editor");
  assert.equal(
    parseDesktopEntry(
      `${entry}\n`.replace("Type=Application", "Type=Application\nHidden=true"),
      "en",
    ),
    null,
  );
  assert.equal(parseDesktopEntry("[Desktop Entry]\nType=Link\nName=x\nURL=y", "en"), null);
  assert.equal(parseDesktopEntry("[Desktop Entry]\nType=Application\nName=x", "en"), null);
});

test("programs come in order: defaults, added, registered, parents last, removals honoured", () => {
  const user = parseMimeApps(
    [
      "[Default Applications]",
      "text/markdown=mark.desktop;",
      "[Added Associations]",
      "text/markdown=added.desktop;mark.desktop;",
      "[Removed Associations]",
      "text/markdown=gone.desktop;",
    ].join("\n"),
  );
  const cache = parseMimeCache(
    "[MIME Cache]\ntext/markdown=gone.desktop;typist.desktop;\ntext/plain=editor.desktop;typist.desktop;\n",
  );
  const globs = parseGlobs(
    "# header\n50:text/markdown:*.md\n50:application/gzip:*.gz\n80:application/x-compressed-tar:*.tar.gz\n50:text/x-readme:readme*\n",
  );
  assert.equal(typeByName("Notes.MD", globs), "text/markdown");
  assert.equal(typeByName("a.tar.gz", globs), "application/x-compressed-tar");
  assert.equal(typeByName("README", globs), null);
  const types = withParents(
    "text/markdown",
    parseSubclasses("text/markdown text/plain\ntext/plain application/octet-stream\n"),
  );
  assert.deepEqual(types, ["text/markdown", "text/plain", "application/octet-stream"]);
  assert.deepEqual(candidateIds(types, [{ apps: user }, { cache }]), [
    "mark.desktop",
    "added.desktop",
    "typist.desktop",
    "editor.desktop",
  ]);
});

test("programs are looked for in the XDG folders, the person's own first", () => {
  assert.deepEqual(dataFolders({}, "/home/ada"), [
    "/home/ada/.local/share",
    "/usr/local/share",
    "/usr/share",
    "/home/ada/.local/share/flatpak/exports/share",
    "/var/lib/flatpak/exports/share",
    "/var/lib/snapd/desktop",
  ]);
  assert.deepEqual(
    dataFolders({ XDG_DATA_HOME: "/d", XDG_DATA_DIRS: "/a:/b:relative:/a" }, "/home/ada").slice(
      0,
      3,
    ),
    ["/d", "/a", "/b"],
  );
  assert.deepEqual(configFolders({}, "/home/ada"), ["/home/ada/.config", "/etc/xdg"]);
});

test("a remote file is read once into a read-only copy, and a refused one leaves nothing", async () => {
  const temp = mkdtempSync(join(tmpdir(), "novogent-open-file-"));
  const root = copiesRoot(temp);
  const asked: { url: string; credentials: unknown }[] = [];
  const serve = (status: number) => (url: string, init: RequestInit) => {
    asked.push({ url, credentials: init.credentials });
    return Promise.resolve(new Response(status === 200 ? "hello, world" : "no", { status }));
  };
  const mark = () => Promise.resolve(true);
  try {
    const listed = { path: "reports/plan.pdf", size: 12, at: 1 };
    const copy = await fetchCopy(root, listed, "https://n.example.com", serve(200), mark);
    assert.equal(copy, join(root, copyKey("https://n.example.com", listed), "plan.pdf"));
    assert.equal(readFileSync(copy ?? "", "utf8"), "hello, world");
    if (process.platform !== "win32") assert.equal(statSync(copy ?? "").mode & 0o777, 0o444);
    assert.deepEqual(asked, [
      { url: "https://n.example.com/files/raw?path=reports%2Fplan.pdf", credentials: "include" },
    ]);
    assert.equal(await fetchCopy(root, listed, "https://n.example.com", serve(500), mark), copy);
    assert.equal(asked.length, 1, "the complete copy is used again");
    const elsewhere = await fetchCopy(root, listed, "https://other.example.com", serve(401), mark);
    assert.equal(elsewhere, null);
    assert.equal(asked.length, 2, "a different workspace must authorize its own copy");

    const refused = { path: "reports/secret.pdf", size: 3, at: 1 };
    assert.equal(await fetchCopy(root, refused, "https://n.example.com", serve(401), mark), null);
    assert.equal(existsSync(join(root, copyKey("https://n.example.com", refused))), false);
    assert.deepEqual(readdirSync(root), [copyKey("https://n.example.com", listed)]);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test("a copy carries the system's download mark, and only a document is kept without one", async () => {
  const temp = mkdtempSync(join(tmpdir(), "novogent-open-file-"));
  const root = copiesRoot(temp);
  const copyOf = (path: string, mark: (file: string) => Promise<boolean>) =>
    fetchCopy(
      root,
      { path, size: 5, at: 1 },
      "https://n.example.com",
      () => Promise.resolve(new Response("hello")),
      mark,
    );
  try {
    const unmarked = () => Promise.resolve(false);
    assert.equal(await copyOf("tools/setup.exe", unmarked), null);
    assert.deepEqual(readdirSync(root), []);
    assert.ok(await copyOf("plan.pdf", unmarked));

    const copy = await copyOf("tools/setup.pkg", downloadMarker(process.platform));
    assert.ok(copy);
    if (process.platform === "darwin") {
      const mark = execFileSync("/usr/bin/xattr", ["-p", "com.apple.quarantine", copy], {
        encoding: "utf8",
      });
      assert.match(mark, /^0081;[0-9a-f]+;Novogent;/);
    }
    if (process.platform === "win32")
      assert.match(readFileSync(`${copy}:Zone.Identifier`, "utf8"), /ZoneId=3/);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test("a file of this computer opens by what a link leads to, never by the link's name", async () => {
  if (process.platform === "win32") return;
  const workspace = realpathSync(mkdtempSync(join(tmpdir(), "novogent-open-file-")));
  const opened: string[] = [];
  const host = {
    platform: process.platform,
    env: {},
    server: "http://localhost:5731",
    workspace,
    temp: workspace,
    language: "en",
    t: (key: string) => key,
    shell: { openPath: async (file: string) => (opened.push(file), "") },
  } as unknown as OpenFileHost;
  const here = (name: string) =>
    openFile(request({ path: name, size: 2, at: null, serverPath: join(workspace, name) }), host);
  try {
    writeFileSync(join(workspace, "run.command"), "ls");
    writeFileSync(join(workspace, "real.pdf"), "ok");
    symlinkSync(join(workspace, "run.command"), join(workspace, "plan.pdf"));
    assert.deepEqual(await here("plan.pdf"), { ok: false, problem: "unsafe" });
    assert.deepEqual(await here("real.pdf"), { ok: true, where: "in-place" });
    assert.deepEqual(opened, [join(workspace, "real.pdf")]);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test("opening refuses a bad request and a program before anything is read or started", async () => {
  const calls: string[] = [];
  const never = () => {
    throw new Error("not reached");
  };
  const host: OpenFileHost = {
    platform: process.platform,
    env: {},
    server: "https://n.example.com",
    temp: join(tmpdir(), "novogent-open-file-unused"),
    language: "en",
    t: (key) => key,
    fetch: (url) => {
      calls.push(url);
      return Promise.resolve(new Response("x", { status: 200 }));
    },
    // The window is only handed to dialogs and menus, which these cases never reach.
    window: null as never,
    shell: { openPath: never, showItemInFolder: never },
    dialog: { showOpenDialog: never },
    menu: { buildFromTemplate: never },
  };
  assert.deepEqual(await openFile(request({ path: "../x.pdf" }), host), {
    ok: false,
    problem: "failed",
  });
  assert.deepEqual(await openFile(request({ path: "tools/setup.exe" }), host), {
    ok: false,
    problem: "unsafe",
  });
  assert.deepEqual(await openFile(request({ path: "a/b.ex:e" }), host), {
    ok: false,
    problem: "unsafe",
  });
  assert.deepEqual(calls, []);
  assert.equal(existsSync(host.temp), false);
});

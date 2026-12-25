import { ImageRefused, readImage } from "./files.ts";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

import {
  DeliverableRefused,
  findDeliverables,
  previewShows,
  readAttachment,
  readDeliverable,
  readPreview,
  readRecording,
  replaceDeliverable,
} from "./deliverables.ts";

let base = "";
let home = "";
let workspace = "";
const owner = (profile = "default") => ({ profile, workspace });
const install = () => ({ bin: "hermes", agentDir: "/opt/hermes", home });

before(async () => {
  base = await mkdtemp(join(tmpdir(), "novogent-deliverables-"));
  home = join(base, "hermes");
  workspace = join(base, "workspace");
  await mkdir(join(home, "cache", "scratch"), { recursive: true });
  await mkdir(join(home, "profiles", "ada", "cache", "documents"), { recursive: true });
  await mkdir(join(workspace, "reports"), { recursive: true });
  await writeFile(join(home, "cache", "scratch", "q3.png"), "png");
  await writeFile(join(home, "profiles", "ada", "cache", "documents", "notes.pdf"), "pdf");
  await writeFile(join(workspace, "reports", "sales.csv"), "a,b\n1,2\n");
  await writeFile(join(workspace, ".env"), "SECRET=1");
  await writeFile(join(home, "auth.json"), "{}");
  await mkdir(join(home, "profiles", "ada", "attachments"), { recursive: true });
  await writeFile(join(home, "profiles", "ada", "attachments", "voice-note-1.webm"), "webm");
  await writeFile(join(home, "profiles", "ada", "attachments", "notes.txt"), "notes");
  await writeFile(join(base, "outside.pdf"), "pdf");
  await writeFile(join(base, "outside.ogg"), "ogg");
  await symlink(join(base, "outside.pdf"), join(workspace, "linked.pdf"));
});

after(() => rm(base, { recursive: true, force: true }));

test("a handed-over file takes earlier content, and a path outside the folders takes none", async () => {
  const folder = join(workspace, "again");
  await mkdir(folder);
  const path = join(folder, "offer.md");
  await writeFile(path, "second");
  await replaceDeliverable(install(), owner(), path, Buffer.from("first"));
  assert.equal(await readFile(path, "utf8"), "first");
  assert.deepEqual(await readdir(folder), ["offer.md"], "no draft stays behind");
  for (const other of [join(base, "outside.pdf"), join(folder, "never-there.md")])
    await assert.rejects(
      replaceDeliverable(install(), owner(), other, Buffer.from("x")),
      DeliverableRefused,
    );
  assert.equal(await readFile(join(base, "outside.pdf"), "utf8"), "pdf");
});

test("a MEDIA line and a bare path hand files over and leave the reply's words", async () => {
  const chart = join(home, "cache", "scratch", "q3.png");
  const sheet = join(workspace, "reports", "sales.csv");
  const found = await findDeliverables(
    install(),
    owner(),
    `Here is the chart.\n\nMEDIA:${chart}\n\nThe numbers are in ${sheet}.`,
  );
  assert.deepEqual(
    found.files.map((file) => [file.name, file.kind, file.size]),
    [
      ["q3.png", "image", 3],
      ["sales.csv", "file", 8],
    ],
  );
  assert.equal(found.text, "Here is the chart.\n\nThe numbers are in .");
});

test("a path that is a whole piece of inline code hands its file over and keeps its name", async () => {
  const sheet = join(workspace, "reports", "sales.csv");
  const found = await findDeliverables(install(), owner(), `The sheet is ready: \`${sheet}\`.`);
  assert.deepEqual(
    found.files.map((file) => file.name),
    ["sales.csv"],
  );
  assert.equal(found.text, "The sheet is ready: `sales.csv`.");
});

test("a path in code, a missing file and a file outside the served folders stay as words", async () => {
  const text = [
    "Run `cat " + join(workspace, "reports", "sales.csv") + "` to see it.",
    "```",
    "MEDIA:" + join(home, "cache", "scratch", "q3.png"),
    "```",
    "MEDIA:" + join(workspace, "missing.pdf"),
    "MEDIA:" + join(base, "outside.pdf"),
    "MEDIA:" + join(workspace, "linked.pdf"),
    "MEDIA:" + join(home, "auth.json"),
  ].join("\n");
  const found = await findDeliverables(install(), owner(), text);
  assert.deepEqual(found.files, []);
  assert.equal(found.text, text);
  assert.deepEqual(
    found.unserved,
    [
      join(workspace, "missing.pdf"),
      join(base, "outside.pdf"),
      join(workspace, "linked.pdf"),
      join(home, "auth.json"),
    ],
    "every MEDIA line that handed nothing over, and no path in code",
  );
});

test("a profile hands over a file from its own cache once", async () => {
  const notes = join(home, "profiles", "ada", "cache", "documents", "notes.pdf");
  assert.deepEqual((await findDeliverables(install(), owner(), `MEDIA:${notes}`)).files, []);
  await assert.rejects(readDeliverable(install(), owner(), notes), DeliverableRefused);
  const found = await findDeliverables(
    install(),
    owner("ada"),
    `**MEDIA:${notes}**\nAlso at ${notes}`,
  );
  assert.deepEqual(
    found.files.map((file) => file.name),
    ["notes.pdf"],
  );
});

test("a download reads only what could be handed over", async () => {
  const sheet = await readDeliverable(install(), owner(), join(workspace, "reports", "sales.csv"));
  assert.equal(sheet.name, "sales.csv");
  assert.equal(new TextDecoder().decode(sheet.bytes), "a,b\n1,2\n");
  for (const path of [
    join(workspace, ".env"),
    join(home, "auth.json"),
    join(workspace, "linked.pdf"),
    join(base, "outside.pdf"),
    "relative/sales.csv",
  ])
    await assert.rejects(readDeliverable(install(), owner(), path), DeliverableRefused, path);
});

test("a recording plays from a person's attachments or what a Bot handed over, and nothing else", async () => {
  const note = await readRecording(
    install(),
    owner("ada"),
    join(home, "profiles", "ada", "attachments", "voice-note-1.webm"),
  );
  assert.equal(note.type, "audio/webm");
  assert.equal(new TextDecoder().decode(note.bytes), "webm");
  for (const path of [
    join(home, "profiles", "ada", "attachments", "notes.txt"),
    join(home, "profiles", "ada", "cache", "documents", "notes.pdf"),
    join(base, "outside.ogg"),
  ])
    await assert.rejects(readRecording(install(), owner("ada"), path), DeliverableRefused, path);
  await assert.rejects(
    readDeliverable(
      install(),
      owner("ada"),
      join(home, "profiles", "ada", "attachments", "notes.txt"),
    ),
    DeliverableRefused,
    "a person's attachments are not a Bot's files",
  );
});

test("a person's attachment reads from where Hermes staged it, and nothing else", async () => {
  const notes = await readAttachment(
    install(),
    owner("ada"),
    join(home, "profiles", "ada", "attachments", "notes.txt"),
  );
  assert.equal(new TextDecoder().decode(notes.bytes), "notes");
  await mkdir(join(workspace, ".hermes", "attachments"), { recursive: true });
  await writeFile(join(workspace, ".hermes", "attachments", "brief.md"), "# Brief");
  const brief = await readAttachment(
    install(),
    owner(),
    join(workspace, ".hermes", "attachments", "brief.md"),
  );
  assert.equal(brief.name, "brief.md", "staged in the working folder for a profile that says so");
  const kept = await readAttachment(install(), owner("ada"), ".hermes/attachments/brief.md");
  assert.equal(new TextDecoder().decode(kept.bytes), "# Brief", "named from the working folder");
  for (const path of [
    join(home, "profiles", "ada", "cache", "documents", "notes.pdf"),
    join(workspace, "reports", "sales.csv"),
    join(home, "auth.json"),
    join(base, "outside.pdf"),
    "../outside.pdf",
  ])
    await assert.rejects(readAttachment(install(), owner("ada"), path), DeliverableRefused, path);
});

test("a preview line draws a page from the working folder and is never handed over as a file", async () => {
  await writeFile(join(workspace, "reports", "chart.html"), "<p>Sales</p>");
  const page = join(workspace, "reports", "chart.html");
  const line = `::preview{file="${page}"}`;
  const found = await findDeliverables(install(), owner(), `The chart:\n${line}`);
  assert.deepEqual(found.files, []);
  assert.ok(found.text.includes(line), "the preview line stays in the reply");
  assert.deepEqual(await readPreview(install(), owner(), "reports/chart.html"), {
    kind: "page",
    name: "chart.html",
    text: "<p>Sales</p>",
  });
  const sheet = await readPreview(install(), owner(), "reports/sales.csv");
  assert.equal(sheet.kind === "file" && sheet.file.name, "sales.csv");
});

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const address = (type: string, bytes: Buffer) => `data:${type};base64,${bytes.toString("base64")}`;

test("media and attachments stay with their profile after resolving paths and cache links", async () => {
  const dir = join(home, "profiles", "ada");
  const images = join(dir, "images");
  await mkdir(images);
  const own = join(images, "test.png");
  await writeFile(own, PNG);
  assert.equal((await readImage(install(), owner("ada"), own)).mime, "image/png");
  await assert.rejects(readImage(install(), owner(), own), ImageRefused);
  const staged = join(dir, "attachments", "notes.txt");
  await assert.rejects(readAttachment(install(), owner(), staged), DeliverableRefused);
  await assert.rejects(
    readRecording(install(), owner(), join(dir, "attachments", "voice-note-1.webm")),
    DeliverableRefused,
  );
  await symlink(images, join(home, "images"));
  await assert.rejects(
    readImage(install(), owner(), join(home, "images", "test.png")),
    ImageRefused,
  );
  const hidden = join(workspace, ".env.png");
  await writeFile(hidden, PNG);
  await symlink(hidden, join(workspace, "alias.png"));
  await assert.rejects(readImage(install(), owner(), "alias.png"), ImageRefused);
  const alternate = join(workspace, "renamed.jpg");
  await writeFile(alternate, PNG);
  await assert.rejects(readImage(install(), owner(), alternate), ImageRefused);
  const data = join(workspace, "private.sqlite");
  await writeFile(data, "data");
  const link = join(workspace, "visible.pdf");
  await symlink(data, link);
  await assert.rejects(readDeliverable(install(), owner(), link), DeliverableRefused);
  await assert.rejects(readPreview(install(), owner(), link), DeliverableRefused);
  assert.deepEqual((await findDeliverables(install(), owner(), `MEDIA:${link}`)).files, []);
});

test("a page comes with the pictures it names from the served folders, and only those", async () => {
  const shop = join(workspace, "shop");
  await mkdir(join(shop, "img"), { recursive: true });
  await writeFile(join(shop, "img", "01.png"), PNG);
  await writeFile(join(shop, "img", "02.jpg"), JPEG);
  await writeFile(join(shop, "img", "fake.png"), "not a picture");
  await writeFile(join(base, "outside.png"), PNG);
  await symlink(join(base, "outside.png"), join(shop, "img", "linked.png"));
  const untouched = [
    `<img src="https://example.com/a.png"><img src="data:image/gif;base64,R0lG">`,
    `<img src="img/fake.png"><img src="img/linked.png"><img src="../../outside.png">`,
    `<img src="img/none.png"><img src="${join(base, "outside.png")}"><a href="img/01.png">`,
  ];
  const page = [
    `<img src="img/01.png">`,
    `<img src='img/01.png?v=2' srcset="img/01.png 1x, img/02.jpg 2x">`,
    `<div style="background:url( 'img/02.jpg' )"></div><i style="background:url(img/01.png)"></i>`,
    `<img src=img/02.jpg><img src="${join(shop, "img", "01.png")}">`,
    ...untouched,
  ];
  await writeFile(join(shop, "index.html"), page.join("\n"));
  const [png, jpeg] = [address("image/png", PNG), address("image/jpeg", JPEG)];
  const preview = await readPreview(install(), owner(), "shop/index.html");
  assert.equal(
    preview.kind === "page" && preview.text,
    [
      `<img src="${png}">`,
      `<img src='${png}' srcset="${png} 1x, ${jpeg} 2x">`,
      `<div style="background:url( '${jpeg}' )"></div><i style="background:url(${png})"></i>`,
      `<img src=${jpeg}><img src="${png}">`,
      ...untouched,
    ].join("\n"),
  );
});

test("a preview outside the served folders, or through a link out of them, is refused", async () => {
  for (const path of [join(base, "outside.pdf"), "../outside.pdf", "linked.pdf", ".env"]) {
    await assert.rejects(readPreview(install(), owner(), path), DeliverableRefused);
    assert.equal(await previewShows(install(), owner(), path), false);
  }
  assert.equal(await previewShows(install(), owner(), "reports/sales.csv"), true);
});

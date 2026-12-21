import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { pictureAddress } from "../shared/channels.ts";
import { insideFolder } from "./companies.ts";
import { answerPicture } from "./pictures.ts";

const folder = mkdtempSync(join(tmpdir(), "novogent-pictures-"));
after(() => rmSync(folder, { recursive: true, force: true }));

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const shot = join(folder, "shot.png");
writeFileSync(shot, PNG);
mkdirSync(join(folder, "album.png"));

const SERVER = "https://company.example";
const here = { server: SERVER, local: true, allows: (path: string) => insideFolder(folder, path) };
/** A request for `path` from `initiatorOrigin`; null for one the browser started itself. */
const ask = (path: string, initiatorOrigin: string | null = SERVER) => ({
  url: pictureAddress(path),
  ...(initiatorOrigin === null ? {} : { initiatorOrigin }),
});

test("this computer's company page gets a picture on this computer, typed by its name", async () => {
  const answer = await answerPicture(ask(shot), here);
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get("content-type"), "image/png");
  assert.equal(answer.headers.get("cache-control"), "no-store");
  assert.deepEqual(new Uint8Array(await answer.arrayBuffer()), PNG);
});

test("a company on another computer, another origin or the browser itself gets nothing", async () => {
  assert.equal((await answerPicture(ask(shot), { ...here, local: false })).status, 404);
  assert.equal((await answerPicture(ask(shot), null)).status, 404);
  assert.equal(
    (
      await answerPicture(ask(shot), {
        ...here,
        allows: (path) => insideFolder(join(folder, "album.png"), path),
      })
    ).status,
    404,
  );
  // A sign-in page in the company's session is another origin.
  assert.equal((await answerPicture(ask(shot, "https://accounts.example"), here)).status, 404);
  assert.equal((await answerPicture(ask(shot, null), here)).status, 404);
});

test("only a picture file is read: not by a relative path, another name, a folder or no file", async () => {
  assert.equal((await answerPicture(ask("shot.png"), here)).status, 404);
  assert.equal((await answerPicture(ask(join(folder, "notes.txt")), here)).status, 404);
  assert.equal((await answerPicture(ask(folder), here)).status, 404);
  assert.equal((await answerPicture(ask(join(folder, "album.png")), here)).status, 404);
  assert.equal((await answerPicture(ask(join(folder, "gone.png")), here)).status, 404);
  assert.equal((await answerPicture(ask(`${shot}\0.png`), here)).status, 404);
  assert.equal(
    (await answerPicture({ url: "novogent-picture://other/", initiatorOrigin: SERVER }, here))
      .status,
    404,
  );
});

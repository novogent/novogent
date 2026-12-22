import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { withPictures } from "./page-pictures";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MB = 1024 * 1024;

/** A working folder with a page's own folder in it, and a reader that serves the whole of it. */
async function folders(t: TestContext) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "novogent-pictures-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  const shop = join(root, "shop");
  await mkdir(join(shop, "img"), { recursive: true });
  const place = (path: string) => realpath(path).catch(() => null);
  return { root, shop, place };
}

test("a page gets the pictures of its own folder and no other the reader could serve", async (t) => {
  const { root, shop, place } = await folders(t);
  await mkdir(join(root, "shop-private"));
  await writeFile(join(shop, "img", "own.png"), PNG);
  await writeFile(join(root, "passport.png"), PNG);
  await writeFile(join(root, "shop-private", "passport.png"), PNG);
  const outside = [
    `<img src="../passport.png"><img src="img/../../passport.png">`,
    `<img src="${join(root, "passport.png")}">`,
    `<i style="background:url(../shop-private/passport.png)"></i>`,
  ].join("");
  const own = `data:image/png;base64,${PNG.toString("base64")}`;
  assert.equal(
    await withPictures(
      `<img src="img/own.png"><img src="${join(shop, "img", "own.png")}">${outside}`,
      shop,
      place,
    ),
    `<img src="${own}"><img src="${own}">${outside}`,
  );
});

test("a picture shown again counts again, and a page of unclosed addresses is read once", async (t) => {
  const { shop, place } = await folders(t);
  await writeFile(join(shop, "a.png"), Buffer.concat([PNG, Buffer.alloc(3 * MB)]));
  const page = await withPictures(
    `<img src="a.png">`.repeat(400) + `<i style="background:url(a.png)"></i>`.repeat(400),
    shop,
    place,
  );
  assert.equal(page.match(/data:image\/png/g)?.length, 3);
  assert.equal(page.match(/a\.png/g)?.length, 797);

  const started = performance.now();
  await withPictures("url(".repeat(250_000), shop, place);
  assert.ok(performance.now() - started < 2000);
});

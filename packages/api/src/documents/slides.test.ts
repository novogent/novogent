import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { strToU8, zipSync } from "fflate";

import { missingPictures, slideWords } from "./office-zip";
import { drawSlides } from "./slides";

const RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const relation = (id: string, kind: string, target: string, mode = "") =>
  `<Relationship Id="${id}" Type="${RELATIONS}/${kind}" Target="${target}"${mode}/>`;

/** A deck whose second slide in the file is the first one shown, and names a picture it lacks. */
const deck = (words: string) =>
  zipSync({
    "ppt/presentation.xml": strToU8(
      '<p:presentation><p:sldIdLst><p:sldId id="257" r:id="rId2"/><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>',
    ),
    "ppt/_rels/presentation.xml.rels": strToU8(
      `<Relationships>${relation("rId1", "slide", "slides/slide1.xml")}${relation("rId2", "slide", "slides/slide2.xml")}</Relationships>`,
    ),
    "ppt/slides/slide1.xml": strToU8(
      "<a:p><a:r><a:t>Kapan&#305;&#351; &amp; sorular</a:t></a:r></a:p>",
    ),
    "ppt/slides/slide2.xml": strToU8(
      `<a:p><a:r><a:t>${words}</a:t></a:r><a:r><a:t> plan</a:t></a:r></a:p><a:p></a:p>`,
    ),
    "ppt/slides/_rels/slide2.xml.rels": strToU8(
      `<Relationships>${relation("rId1", "image", "../media/image1.png")}</Relationships>`,
    ),
  });

/** An installation whose LibreOffice writes a PDF, or ends without one as it does for a bad file. */
async function installation(draws: boolean): Promise<string> {
  const home = await mkdtemp(join(tmpdir(), "novogent-slides-"));
  await mkdir(join(home, "office", "program"), { recursive: true });
  await writeFile(
    join(home, "office", "program", "soffice"),
    [
      "#!/bin/sh",
      'while [ $# -gt 0 ]; do [ "$1" = "--outdir" ] && out="$2"; shift; done',
      draws ? 'mkdir -p "$out" && printf "%%PDF-1.7" > "$out/document.pdf"' : "exit 0",
      "",
    ].join("\n"),
    { mode: 0o755 },
  );
  return home;
}

const onUnix = { skip: process.platform === "win32" };

test("slides are drawn as a PDF by the installation's program", onUnix, async (t) => {
  const home = await installation(true);
  t.after(() => rm(home, { recursive: true, force: true }));

  const view = await drawSlides(home, "bots/ada/plan.pptx", deck("Launch"));

  assert.equal(view.state, "ready");
  assert.equal(view.state === "ready" && (await view.pdf.text()), "%PDF-1.7");
});

test(
  "slides the program cannot draw show their words in the order they are shown",
  onUnix,
  async (t) => {
    const home = await installation(false);
    t.after(() => rm(home, { recursive: true, force: true }));

    assert.deepEqual(await drawSlides(home, "plan.pptx", deck("Budget")), {
      state: "words",
      reason: "failed",
      slides: [["Budget plan"], ["Kapanış & sorular"]],
    });
    assert.deepEqual(await drawSlides(home, "broken.pptx", strToU8("not a deck")), {
      state: "words",
      reason: "failed",
      slides: null,
    });
  },
);

test("a slide named again and again is read once, and no deck is read without end", () => {
  const again = zipSync({
    "ppt/presentation.xml": strToU8('<p:sldId id="256" r:id="rId1"/>'.repeat(100)),
    "ppt/_rels/presentation.xml.rels": strToU8(
      `<Relationships>${relation("rId1", "slide", "slides/slide1.xml")}</Relationships>`,
    ),
    "ppt/slides/slide1.xml": strToU8("<a:t>x</a:t></a:p>".repeat(50_000)),
  });
  assert.deepEqual(
    slideWords(again, 100)?.map((lines) => lines.length),
    [20_000],
  );
});

test("a picture a slide names and the file lacks is found on the slide a reader sees", () => {
  assert.deepEqual(missingPictures(deck("Launch")), [{ page: 1, target: "ppt/media/image1.png" }]);
});

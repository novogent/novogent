import { createHash, randomFillSync } from "node:crypto";
import { closeSync, createReadStream, openSync, realpathSync, writeSync } from "node:fs";
import { crc32 } from "node:zlib";

import { expect, type Page } from "@playwright/test";

/** The real working folder of the smoke stack's server (`NOVOGENT_WORKSPACE`). */
export function workingFolder(): string {
  const folder = process.env.E2E_WORKSPACE;
  if (!folder) throw new Error("No smoke workspace. Run specs through `pnpm smoke`.");
  return realpathSync(folder);
}

const BLOCK = 8 * 1024 * 1024;

/** Writes `bytes` of random data to `path`; resolves to its sha256, to compare an upload with. */
export function writeRandomFile(path: string, bytes: number): string {
  const hash = createHash("sha256");
  const block = Buffer.allocUnsafe(BLOCK);
  const fd = openSync(path, "w");
  try {
    for (let written = 0; written < bytes; written += BLOCK) {
      const part = block.subarray(0, Math.min(BLOCK, bytes - written));
      randomFillSync(part);
      hash.update(part);
      writeSync(fd, part);
    }
  } finally {
    closeSync(fd);
  }
  return hash.digest("hex");
}

export async function sha256Of(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

/** A small valid PDF of `count` pages, each saying "Page N" in large type. */
export function pdfWithPages(count: number): Buffer {
  const bodies: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${Array.from({ length: count }, (_, page) => `${4 + page * 2} 0 R`).join(" ")}] /Count ${count} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (let page = 0; page < count; page += 1) {
    const stream = `BT /F1 64 Tf 72 640 Td (Page ${page + 1}) Tj ET`;
    bodies.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + page * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  }
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  bodies.forEach((body, index) => {
    offsets.push(out.length);
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

/** A CSV of a header and `rows` rows of six columns. */
export function csvWithRows(rows: number): string {
  const lines = ["id,name,city,amount,date,note"];
  for (let row = 1; row <= rows; row += 1)
    lines.push(
      `${row},Customer ${row},City ${row % 97},${(row * 7.31).toFixed(2)},2026-11-${String((row % 28) + 1).padStart(2, "0")},Row ${row}`,
    );
  return `${lines.join("\n")}\n`;
}

/** A zip archive of `entries`, stored without compression: the container of .xlsx and .docx. */
function zipOf(entries: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(entries)) {
    const data = Buffer.from(text, "utf8");
    const file = Buffer.from(name, "utf8");
    const crc = crc32(data);
    // Version 2.0, no flags, stored, 1980-01-01 00:00.
    const fields = (header: Buffer, at: number) => {
      header.writeUInt16LE(0, at);
      header.writeUInt16LE(0, at + 2);
      header.writeUInt16LE(0, at + 4);
      header.writeUInt16LE(33, at + 6);
      header.writeUInt32LE(crc, at + 8);
      header.writeUInt32LE(data.length, at + 12);
      header.writeUInt32LE(data.length, at + 16);
      header.writeUInt16LE(file.length, at + 20);
    };
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    fields(local, 6);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    fields(central, 8);
    central.writeUInt32LE(offset, 42);
    locals.push(local, file, data);
    centrals.push(central, file);
    offset += local.length + file.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const RELATIONSHIPS = "http://schemas.openxmlformats.org/package/2006/relationships";
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const SPREADSHEET = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const DOCUMENT = "application/vnd.openxmlformats-officedocument";

const escapeXml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A workbook (.xlsx) with one sheet per entry of `sheets`, each a table of strings and numbers. */
export function xlsxWithSheets(sheets: Record<string, (string | number)[][]>): Buffer {
  const names = Object.keys(sheets);
  // A cell names its address (A1, B1, …); up to 26 columns.
  const cell = (value: string | number, column: number, row: number) => {
    const at = `${String.fromCharCode(65 + column)}${row + 1}`;
    return typeof value === "number"
      ? `<c r="${at}"><v>${value}</v></c>`
      : `<c r="${at}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
  };
  const files: Record<string, string> = {
    "[Content_Types].xml":
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="${DOCUMENT}.spreadsheetml.sheet.main+xml"/>` +
      names
        .map(
          (_, at) =>
            `<Override PartName="/xl/worksheets/sheet${at + 1}.xml" ContentType="${DOCUMENT}.spreadsheetml.worksheet+xml"/>`,
        )
        .join("") +
      `</Types>`,
    "_rels/.rels":
      `${XML}<Relationships xmlns="${RELATIONSHIPS}">` +
      `<Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml":
      `${XML}<workbook xmlns="${SPREADSHEET}" xmlns:r="${OFFICE}"><sheets>` +
      names
        .map(
          (name, at) =>
            `<sheet name="${escapeXml(name)}" sheetId="${at + 1}" r:id="rId${at + 1}"/>`,
        )
        .join("") +
      `</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels":
      `${XML}<Relationships xmlns="${RELATIONSHIPS}">` +
      names
        .map(
          (_, at) =>
            `<Relationship Id="rId${at + 1}" Type="${OFFICE}/worksheet" Target="worksheets/sheet${at + 1}.xml"/>`,
        )
        .join("") +
      `</Relationships>`,
  };
  names.forEach((name, at) => {
    const rows = sheets[name] ?? [];
    files[`xl/worksheets/sheet${at + 1}.xml`] =
      `${XML}<worksheet xmlns="${SPREADSHEET}"><sheetData>` +
      rows
        .map(
          (row, index) =>
            `<row r="${index + 1}">${row.map((value, column) => cell(value, column, index)).join("")}</row>`,
        )
        .join("") +
      `</sheetData></worksheet>`;
  });
  return zipOf(files);
}

/** A Word document (.docx) of one paragraph per entry of `paragraphs`. */
export function docxWithParagraphs(paragraphs: string[]): Buffer {
  return zipOf({
    "[Content_Types].xml":
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/word/document.xml" ContentType="${DOCUMENT}.wordprocessingml.document.main+xml"/>` +
      `</Types>`,
    "_rels/.rels":
      `${XML}<Relationships xmlns="${RELATIONSHIPS}">` +
      `<Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/document.xml":
      `${XML}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>` +
      paragraphs.map((text) => `<w:p><w:r><w:t>${escapeXml(text)}</w:t></w:r></w:p>`).join("") +
      `</w:body></w:document>`,
  });
}

/** Slides (.pptx) with their words and no layouts: enough to read, not for a program that draws. */
export function pptxWithSlides(slides: string[][]): Buffer {
  const files: Record<string, string> = {
    "ppt/presentation.xml":
      `${XML}<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="${OFFICE}"><p:sldIdLst>` +
      slides.map((_, at) => `<p:sldId id="${256 + at}" r:id="rId${at + 1}"/>`).join("") +
      `</p:sldIdLst></p:presentation>`,
    "ppt/_rels/presentation.xml.rels":
      `${XML}<Relationships xmlns="${RELATIONSHIPS}">` +
      slides
        .map(
          (_, at) =>
            `<Relationship Id="rId${at + 1}" Type="${OFFICE}/slide" Target="slides/slide${at + 1}.xml"/>`,
        )
        .join("") +
      `</Relationships>`,
  };
  slides.forEach((lines, at) => {
    files[`ppt/slides/slide${at + 1}.xml`] =
      `${XML}<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
      lines.map((line) => `<a:p><a:r><a:t>${escapeXml(line)}</a:t></a:r></a:p>`).join("") +
      `</p:sld>`;
  });
  return zipOf(files);
}

const CHUNK = /\/rpc\/files\/upload\/chunk/;

/**
 * Uploads `file` through the open files page while its connection fails twice: the third chunk's
 * request is cut before it reaches the server, and at the twelfth the page goes offline for a few
 * seconds. Resolves once the upload says it is done.
 */
export async function uploadThroughDrops(page: Page, file: string, name: string): Promise<void> {
  let chunks = 0;
  let offline = false;
  await page.route(CHUNK, async (route) => {
    chunks += 1;
    if (chunks === 3) return route.abort("connectionreset");
    if (chunks === 12) {
      offline = true;
      await page.context().setOffline(true);
      return route.abort("internetdisconnected");
    }
    return route.continue();
  });
  try {
    await page.locator("[data-upload-input]").setInputFiles(file);
    const row = page.locator(`[data-upload="${name}"]`);
    await expect(row).toBeVisible();
    await expect.poll(() => offline, { timeout: 120_000 }).toBe(true);
    await expect(row).toHaveAttribute("data-state", "waiting", { timeout: 30_000 });
    await page.waitForTimeout(2_500);
    await page.context().setOffline(false);
    await expect(row).toHaveAttribute("data-state", "done", { timeout: 240_000 });
    expect(
      chunks,
      "every chunk, and the two that failed, reached the page's network",
    ).toBeGreaterThan(39);
  } finally {
    await page.context().setOffline(false);
    await page.unroute(CHUNK);
  }
}

import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { rolldown } from "rolldown";

// What a PDF, an Excel and a Word file are read with inside the phone's closed frame, on a system
// without a reader of its own: the packages the web app reads them with, at the same versions, and
// the parts of packages/core both apps show them by. A frame has no server to load any of it from.

const web = fileURLToPath(new URL("../../../apps/web/package.json", import.meta.url));
const core = fileURLToPath(new URL("../../core/src/files/reader-page.ts", import.meta.url));
const generated = new URL("../generated/", import.meta.url);
await mkdir(generated, { recursive: true });

/** One script that sets `NgFile`, packed: the frame unpacks it itself. */
async function packed(source: string): Promise<string> {
  const entry = "file-reader";
  const bundle = await rolldown({
    input: entry,
    platform: "browser",
    logLevel: "warn",
    // The PDF reader names its own address only to find a file beside it, and a frame has none.
    transform: { define: { "import.meta.url": '""' } },
    plugins: [
      {
        name: entry,
        async resolveId(id, importer) {
          if (id === entry) return id;
          // The entry's packages are the web app's, found from there.
          if (importer === entry) return this.resolve(id, web, { skipSelf: true });
          return null;
        },
        load: (id) => (id === entry ? source : null),
      },
    ],
  });
  const { output } = await bundle.generate({
    format: "iife",
    name: "NgFile",
    codeSplitting: false,
    minify: true,
  });
  await bundle.close();
  return gzipSync(output[0].code, { level: 9 }).toString("base64");
}

const write = (name: string, parts: Record<string, string>) =>
  writeFile(
    new URL(name, generated),
    Object.entries(parts)
      .map(([key, value]) => `export const ${key} = "${value}";\n`)
      .join(""),
  );

// The build for older browsers: a phone's web view can be years behind.
const pdf = "pdfjs-dist/legacy/build";
await write("file-pdf.js", {
  READER_CODE: await packed(`export { getDocument, GlobalWorkerOptions } from "${pdf}/pdf.mjs";`),
  WORKER_CODE: await packed(`import "${pdf}/pdf.worker.mjs";`),
});
await write("file-xlsx.js", {
  READER_CODE: await packed(
    `export { default as readWorkbook } from "read-excel-file/browser"; export { cellText } from ${JSON.stringify(core)};`,
  ),
});
await write("file-docx.js", {
  READER_CODE: await packed(
    `export { default as word } from "mammoth"; export { wordPage } from ${JSON.stringify(core)};`,
  ),
});

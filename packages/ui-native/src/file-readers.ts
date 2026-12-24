// What a closed frame reads a PDF, an Excel or a Word file with, where the phone has no reader of
// its own. Each is large, so it loads when the first such file opens.

export type ReadFile = "pdf" | "xlsx" | "docx";

/** The reader's script, which sets `NgFile`, and the PDF reader's worker, both packed. */
export async function loadFileReader(kind: ReadFile): Promise<{ code: string; worker: string }> {
  if (kind === "pdf") {
    const { READER_CODE, WORKER_CODE } = await import("#file-pdf");
    return { code: READER_CODE, worker: WORKER_CODE };
  }
  const { READER_CODE } = await (kind === "xlsx" ? import("#file-xlsx") : import("#file-docx"));
  return { code: READER_CODE, worker: "" };
}

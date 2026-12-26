import { folder, type HermesHub } from "@novogent/hermes";

import type { Access } from "../access/access";
import { archiveInputSchema } from "../schemas/files";
import { folderClosed, folderFailed, plain } from "./folder-reply";

/** Where the server gives picked entries of the working folder as one zip; it takes a POST. */
export const FOLDER_ARCHIVE_ROUTE = "/files/raw/archive";

/**
 * Streams the entries a person picked as one zip while Hermes's side writes it, to whoever may
 * browse the folder. The client counts first (`files.measure`) and names the saved file itself.
 */
export async function serveFolderArchive(
  request: Request,
  deps: { access: Access | null; hermes: () => Promise<HermesHub> },
): Promise<Response> {
  const closed = folderClosed(deps.access);
  if (closed) return closed;
  const input = archiveInputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return plain(400, "Not entries of the working folder.");
  try {
    const hub = await deps.hermes();
    const zip = await folder.openArchive(hub.api, input.data.paths, request.signal);
    return new Response(zip.body, {
      headers: {
        "content-type": "application/zip",
        "content-disposition": "attachment",
        "x-content-type-options": "nosniff",
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    return folderFailed(error);
  }
}

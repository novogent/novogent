import type { CarriedFile } from "@novogent/core";
import { File as StoredFile } from "expo-file-system";

import { saveBlob } from "@/components/files/shared";
import { outgoingFile, removeTemporary } from "@/lib/temporary-files";
import { LocalFile } from "@/lib/upload";

// Only text reaches a web view, so a file crosses to a company app's page and back as base64. On
// this side it stands in the cache folder, where uploads take it from.

/** Puts a file the page sent on the phone, under `name`. Whoever uses it removes it. */
export async function receiveFile(
  name: string,
  { type, data }: Pick<CarriedFile, "type" | "data">,
): Promise<LocalFile> {
  const file = outgoingFile(name);
  await file.write(data, { encoding: "base64" });
  return new LocalFile(file.uri, name, type, 0, file.size);
}

/** Reads a file for the page and leaves nothing of it on the phone. */
export async function carryFile(blob: Blob): Promise<CarriedFile> {
  const name = blob instanceof File ? blob.name : "file";
  const file = blob instanceof LocalFile ? new StoredFile(blob.uri) : outgoingFile(name);
  try {
    if (!(blob instanceof LocalFile)) await saveBlob(async () => blob)(file);
    return { name, type: blob.type, data: await file.base64() };
  } finally {
    removeTemporary(file.uri);
  }
}

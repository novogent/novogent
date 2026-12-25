import { type ArchiveProgress, useArchives } from "@novogent/core/queries";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { holdPage } from "@/lib/page-hold";
import { saveFile } from "@/lib/save-file";
import { SERVER_URL } from "@/lib/server-url";

const TOAST = {
  working: toast.loading,
  done: toast.success,
  failed: toast.error,
} as const;

function say(id: string, { state, text, action }: ArchiveProgress): void {
  TOAST[state](text, {
    id,
    action: action ? { label: action.label, onClick: action.onPress } : undefined,
  });
}

/** Reads the zip as it is written, so the person sees it grow, then hands it over as a file. */
async function save(
  paths: readonly string[],
  name: string,
  onBytes: (bytes: number) => void,
): Promise<void> {
  const response = await fetch(`${SERVER_URL}/files/raw/archive`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ paths }),
  });
  if (!response.ok || !response.body) throw new Error("no archive");
  const reader = response.body.getReader();
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    pieces.push(value);
    bytes += value.byteLength;
    onBytes(bytes);
  }
  saveFile(new Blob(pieces, { type: "application/zip" }), name);
}

/** A folder or picked entries as one zip, and a zip unpacked beside itself, told in one toast each. */
export function useFileArchives() {
  const navigate = useNavigate();
  return useArchives({
    save,
    say,
    hold: holdPage,
    open: (path) => void navigate({ to: "/files", search: { path } }),
  });
}

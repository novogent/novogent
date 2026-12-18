/** Hands the browser a file to save under `name`, as a download. */
export function saveFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Revoked a moment later: some browsers start reading the address only after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

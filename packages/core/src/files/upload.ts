import type { AppRouterClient } from "@novogent/api/routers/index";
import type { FolderEntry } from "@novogent/api/schemas/files";

/** Pauses after a dropped connection, one per attempt in a row; past the last the upload fails. */
const RETRY_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 15_000, 15_000, 15_000];

/** Where the server stands, when a refusal says so (the upload's offset moved on without us). */
function standingOffset(error: unknown): number | null {
  if (typeof error !== "object" || !error || !("code" in error)) return null;
  if (error.code !== "PRECONDITION_FAILED" || !("data" in error)) return null;
  const data = error.data;
  if (typeof data !== "object" || !data || !("offset" in data)) return null;
  return typeof data.offset === "number" ? data.offset : null;
}

/** A refusal the server gave on purpose (a name taken, a folder gone), which another try repeats. */
function refusedOnPurpose(error: unknown): boolean {
  if (typeof error !== "object" || !error || !("status" in error)) return false;
  const status = error.status;
  return typeof status === "number" && status >= 400 && status < 500 && status !== 408;
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      resolve();
    };
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
}

export interface UploadOptions {
  client: AppRouterClient;
  file: Blob;
  /** The folder it lands in, inside the working folder. */
  parent: string;
  name: string;
  /** The most one call carries (`UPLOAD_CHUNK_BYTES`). */
  chunkBytes: number;
  signal: AbortSignal;
  /** Bytes the server holds, after each chunk and after a resume. */
  onProgress?: (sent: number) => void;
  /** The connection dropped and the upload waits to go on (`true`), or goes on again (`false`). */
  onWaiting?: (waiting: boolean) => void;
  retryMs?: readonly number[];
  /** Hears the upload's id once every byte is there, before it is asked to land. */
  onFinishing?: (id: string) => void;
  /** An earlier try that was asked to land and never answered: the file may be there already. */
  unanswered?: string;
}

/**
 * Uploads a file into the working folder in chunks. After a dropped connection it asks the server
 * where the upload stands and goes on from there, pausing longer each time; a cancel through
 * `signal` drops what the server holds. Resolves to the file's entry in its folder.
 */
export async function uploadFile(options: UploadOptions): Promise<FolderEntry> {
  const { client, file, signal } = options;
  const retryMs = options.retryMs ?? RETRY_MS;
  let failures = 0;

  /** Runs `step` until it answers, waiting out dropped connections; refusals end the upload. */
  const steadily = async <T>(step: () => Promise<T>): Promise<T> => {
    for (;;) {
      try {
        const answer = await step();
        if (failures > 0) options.onWaiting?.(false);
        failures = 0;
        return answer;
      } catch (error) {
        if (signal.aborted || refusedOnPurpose(error)) throw error;
        const wait = retryMs[failures];
        if (wait === undefined) throw error;
        if (failures === 0) options.onWaiting?.(true);
        failures += 1;
        await pause(wait, signal);
      }
    }
  };

  const { unanswered } = options;
  if (unanswered) {
    const landed = await steadily(() =>
      client.files.upload.finish({ id: unanswered }, { signal }),
    ).catch((error: unknown) => {
      if (refusedOnPurpose(error)) return null;
      throw error;
    });
    if (landed) return landed;
  }
  const started = await client.files.upload.start(
    { parent: options.parent, name: options.name, size: file.size },
    { signal },
  );
  const id = started.id;
  let offset = started.offset;

  try {
    while (offset < file.size) {
      signal.throwIfAborted();
      const at = offset;
      const end = Math.min(file.size, at + options.chunkBytes);
      const part = file.slice(at, end);
      // A slice that is a file already goes as it is: the phone's is one it reads from storage.
      const bytes = part instanceof File ? part : new File([part], "chunk");
      const progress = await steadily(async () => {
        try {
          return await client.files.upload.chunk({ id, offset: at, bytes }, { signal });
        } catch (error) {
          // A chunk cut off part way, or sent twice: the server says where to go on from.
          const standing = standingOffset(error);
          if (standing === null) throw error;
          return { id, path: started.path, size: file.size, offset: standing };
        }
      });
      offset = progress.offset;
      options.onProgress?.(offset);
    }
    signal.throwIfAborted();
    options.onFinishing?.(id);
    return await steadily(() => client.files.upload.finish({ id }, { signal }));
  } catch (error) {
    // A cancel, or an upload that cannot go on, leaves nothing behind on the server.
    void client.files.upload.cancel({ id }).catch(() => undefined);
    throw error;
  }
}

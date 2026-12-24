import type { AppRouterClient } from "@novogent/api/routers/index";
import type { FolderEntry } from "@novogent/api/schemas/files";

import { uploadFile } from "./upload.ts";

/** One file on its way to the working folder, as an upload list shows it. */
export interface UploadItem {
  key: string;
  name: string;
  parent: string;
  size: number;
  sent: number;
  /** `waiting`: the connection dropped and the upload goes on once it is back. */
  state: "queued" | "sending" | "waiting" | "done" | "failed" | "cancelled";
  /** Why it failed: a refusal the server gave, or the connection that never came back. */
  failure?: "too-large" | "not-allowed" | "gone" | "connection";
  entry?: FolderEntry;
}

export interface Uploads {
  /** Queues files for `parent`; they go one at a time, in order. */
  add: (files: readonly { file: Blob; name: string }[], parent: string) => void;
  cancel: (key: string) => void;
  /** Sends a failed or cancelled file again from the start. */
  retry: (key: string) => void;
  /** Takes finished, failed and cancelled files off the list. */
  clear: () => void;
  subscribe: (listener: () => void) => () => void;
  snapshot: () => readonly UploadItem[];
}

function failureOf(error: unknown): UploadItem["failure"] {
  const status =
    typeof error === "object" && error && "status" in error ? Number(error.status) : null;
  if (status === 413) return "too-large";
  if (status === 403 || status === 400) return "not-allowed";
  if (status === 404) return "gone";
  return "connection";
}

/**
 * The uploads of one client: a queue sent one file at a time, so an upload never takes more than
 * one of the browser's few connections to the server. `finished` hears each file that landed.
 */
export function createUploads(
  client: AppRouterClient,
  chunkBytes: number,
  finished?: (entry: FolderEntry, parent: string) => void,
): Uploads {
  let items: UploadItem[] = [];
  const blobs = new Map<string, Blob>();
  const controllers = new Map<string, AbortController>();
  /** The upload each file was last asked to land as, so a retry finds the one that did. */
  const finishing = new Map<string, string>();
  const listeners = new Set<() => void>();
  let running = false;
  let made = 0;

  const set = (key: string, change: Partial<UploadItem>) => {
    items = items.map((item) => (item.key === key ? { ...item, ...change } : item));
    for (const listener of listeners) listener();
  };

  const next = async () => {
    if (running) return;
    running = true;
    try {
      for (;;) {
        const item = items.find((each) => each.state === "queued");
        const file = item && blobs.get(item.key);
        if (!item || !file) return;
        const controller = new AbortController();
        controllers.set(item.key, controller);
        set(item.key, { state: "sending", sent: 0, failure: undefined });
        try {
          const entry = await uploadFile({
            client,
            file,
            parent: item.parent,
            name: item.name,
            chunkBytes,
            signal: controller.signal,
            unanswered: finishing.get(item.key),
            onFinishing: (id) => finishing.set(item.key, id),
            onProgress: (sent) => set(item.key, { sent }),
            onWaiting: (waiting) => set(item.key, { state: waiting ? "waiting" : "sending" }),
          });
          blobs.delete(item.key);
          finishing.delete(item.key);
          set(item.key, { state: "done", sent: item.size, entry });
          finished?.(entry, item.parent);
        } catch (error) {
          if (controller.signal.aborted) set(item.key, { state: "cancelled" });
          else set(item.key, { state: "failed", failure: failureOf(error) });
        } finally {
          controllers.delete(item.key);
        }
      }
    } finally {
      running = false;
    }
  };

  return {
    add(files, parent) {
      for (const { file, name } of files) {
        made += 1;
        const key = `upload-${made}`;
        blobs.set(key, file);
        items = [...items, { key, name, parent, size: file.size, sent: 0, state: "queued" }];
      }
      for (const listener of listeners) listener();
      void next();
    },
    cancel(key) {
      const item = items.find((each) => each.key === key);
      if (item?.state === "queued") set(key, { state: "cancelled" });
      controllers.get(key)?.abort();
    },
    retry(key) {
      const item = items.find((each) => each.key === key);
      if (!item || !blobs.has(key) || (item.state !== "failed" && item.state !== "cancelled"))
        return;
      set(key, { state: "queued", sent: 0, failure: undefined });
      void next();
    },
    clear() {
      items = items.filter((item) => {
        const over = item.state === "done" || item.state === "failed" || item.state === "cancelled";
        if (over) {
          blobs.delete(item.key);
          finishing.delete(item.key);
        }
        return !over;
      });
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot: () => items,
  };
}

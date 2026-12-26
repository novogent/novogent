import type { AppRouterClient } from "@novogent/api/routers/index";
import { UPLOAD_CHUNK_BYTES, UPLOAD_MAX_BYTES } from "@novogent/api/schemas/files";
import { createUploads, LONG_PASTE_CHARS, pastedTextName, type Uploads } from "@novogent/core";
import { useApi, useAttachedFiles } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import {
  type ClientLink,
  createORPCClient,
  createORPCErrorFromJson,
  isORPCErrorJson,
} from "@orpc/client";
import { StandardRPCJsonSerializer } from "@orpc/client/standard";
import { useQueryClient } from "@tanstack/react-query";
import { getImageAsync, hasImageAsync } from "expo-clipboard";
import { getDocumentAsync } from "expo-document-picker";
import { File as StoredFile, FileMode, UploadType } from "expo-file-system";
import {
  type ImagePickerAsset,
  type ImagePickerOptions,
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
  UIImagePickerPreferredAssetRepresentationMode,
} from "expo-image-picker";
import { useMemo, useState, useSyncExternalStore } from "react";
import { z } from "zod";

import { type Session, useSession } from "./session";
import { outgoingFile, removeTemporary } from "./temporary-files";

/**
 * A file on this phone, or a part of one, as shared code passes files around. React Native cannot
 * hold bytes in a `File` without copying them through its bridge, so this one keeps the address and
 * its bytes go from storage to the server.
 */
export class LocalFile extends File {
  /** Hears how many bytes went, as an upload of this file goes on. */
  onProgress?: (sent: number) => void;
  /** Ends an upload of this file. */
  signal?: AbortSignal;

  constructor(
    readonly uri: string,
    name: string,
    type: string,
    readonly begin: number,
    readonly end: number,
  ) {
    super([], name, { type });
  }

  override get size(): number {
    return this.end - this.begin;
  }

  override slice(start = 0, end = this.size): LocalFile {
    const inside = (at: number) => Math.min(this.size, Math.max(0, at < 0 ? this.size + at : at));
    const from = inside(start);
    return new LocalFile(
      this.uri,
      this.name,
      this.type,
      this.begin + from,
      this.begin + Math.max(from, inside(end)),
    );
  }

  override async arrayBuffer(): Promise<ArrayBuffer> {
    const handle = new StoredFile(this.uri).open(FileMode.ReadOnly);
    try {
      handle.offset = this.begin;
      const bytes = await handle.readBytes(this.size);
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    } finally {
      handle.close();
    }
  }
}

const localFile = (file: StoredFile, name: string, type: string) =>
  new LocalFile(file.uri, name, type, 0, file.size);

/** Whether a call carries a file of this phone, which the client's own requests cannot send. */
const carriesFile = (input: unknown) =>
  typeof input === "object" &&
  input !== null &&
  Object.values(input).some((value) => value instanceof LocalFile);

const serializer = new StandardRPCJsonSerializer();
type Serialized = ReturnType<StandardRPCJsonSerializer["serialize"]>;
const answerSchema = z.object({
  json: z.unknown().optional(),
  meta: z.custom<Serialized[1]>(Array.isArray).default([]),
});

/**
 * Sends one call with the file its input holds as the multipart body the server reads, from storage
 * and in a transfer the system carries on for a while when the app goes to the background.
 */
async function send(
  session: Pick<Session, "url" | "headers">,
  path: readonly string[],
  input: unknown,
  signal: AbortSignal | undefined,
): Promise<unknown> {
  const [json, meta, maps, blobs] = serializer.serialize(input);
  const [part] = blobs;
  if (blobs.length !== 1 || !(part instanceof LocalFile))
    throw new TypeError("an upload from this phone carries one file of its storage");
  const headers = session.headers();
  // The sign-in is left out while the workspace's address is looked for, as when it is offline.
  if (!headers.cookie) throw new TypeError("Network request failed");
  const whole = new StoredFile(part.uri);
  const cut = part.size === whole.size ? null : outgoingFile("chunk");
  const stop = AbortSignal.any([signal, part.signal].filter((each) => each !== undefined));
  try {
    if (cut) await cut.write(new Uint8Array(await part.arrayBuffer()));
    const answer = await (cut ?? whole)
      .createUploadTask(session.url(`/rpc/${path.join("/")}`), {
        httpMethod: "POST",
        uploadType: UploadType.MULTIPART,
        fieldName: "0",
        mimeType: part.type || "application/octet-stream",
        parameters: { data: JSON.stringify({ json, meta, maps }) },
        headers,
        signal: stop,
        onProgress: ({ bytesSent }) => part.onProgress?.(Math.min(part.size, bytesSent)),
      })
      .uploadAsync();
    return read(answer);
  } finally {
    if (cut) removeTemporary(cut.uri);
  }
}

function read({ status, body }: { status: number; body: string }): unknown {
  const failed = Object.assign(new Error("upload failed"), { status });
  let parsed: z.infer<typeof answerSchema>;
  try {
    parsed = answerSchema.parse(JSON.parse(body));
  } catch {
    throw failed;
  }
  const value = serializer.deserialize(parsed.json, parsed.meta);
  if (status >= 200 && status < 300) return value;
  throw isORPCErrorJson(value) ? createORPCErrorFromJson(value) : failed;
}

const clients = new WeakMap<AppRouterClient, AppRouterClient>();

/** The session's client whose uploads take a `LocalFile`; every other call goes as it did. */
function uploadClient(session: Session): AppRouterClient {
  const known = clients.get(session.client);
  if (known) return known;
  const link: ClientLink<Record<never, never>> = {
    call: (path, input, options) => {
      if (carriesFile(input)) return send(session, path, input, options.signal);
      const call = path.reduce<unknown>(
        (step, key) => Reflect.get(Object(step), key),
        session.client,
      ) as (input: unknown, options: unknown) => Promise<unknown>;
      return call(input, options);
    },
  };
  const client: AppRouterClient = createORPCClient(link);
  clients.set(session.client, client);
  return client;
}

/** The workspace's client for whatever sends a file picked on this phone. */
export const useUploadClient = (): AppRouterClient => uploadClient(useSession());

/** Moves what a picker left in its own folder to one that is emptied, under its own name. */
async function taken(uri: string, name: string, type: string): Promise<LocalFile> {
  const file = outgoingFile(name);
  await new StoredFile(uri).move(file);
  return localFile(new StoredFile(file.uri), name, type);
}

const fromAsset = (asset: ImagePickerAsset) =>
  taken(
    asset.uri,
    asset.fileName ?? asset.uri.slice(asset.uri.lastIndexOf("/") + 1),
    asset.mimeType ?? (asset.type === "video" ? "video/mp4" : "image/jpeg"),
  );

const PICTURES: ImagePickerOptions = {
  mediaTypes: ["images", "videos"],
  quality: 1,
  // Pictures come as JPEG rather than HEIC, which many models and computers cannot read.
  preferredAssetRepresentationMode: UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

/** The places a file comes from on a phone. Each hands what was picked to `add`. */
export interface FileSources {
  library: () => Promise<void>;
  camera: () => Promise<void>;
  documents: () => Promise<void>;
  /** Takes the picture on the clipboard, or says that it holds none. */
  pastePicture: () => Promise<void>;
  /** Takes a long pasted text as a text file; false for one that belongs in the message box. */
  pasteText: (text: string) => Promise<boolean>;
}

export function useFileSources(add: (files: LocalFile[]) => void): FileSources {
  const { t } = useTranslation();
  const { tell } = useApi();
  const told = async (work: () => Promise<LocalFile[]>) => {
    try {
      const files = await work();
      if (files.length > 0) add(files);
      return files.length > 0;
    } catch {
      tell({ tone: "error", text: t("phone.files.notRead") });
      return false;
    }
  };
  return {
    library: async () => {
      await told(async () => {
        const { assets } = await launchImageLibraryAsync({
          ...PICTURES,
          allowsMultipleSelection: true,
          orderedSelection: true,
        });
        return Promise.all((assets ?? []).map(fromAsset));
      });
    },
    camera: async () => {
      if (!(await requestCameraPermissionsAsync()).granted) {
        tell({ tone: "error", text: t("phone.files.noCamera") });
        return;
      }
      await told(async () => {
        const { assets } = await launchCameraAsync(PICTURES);
        return Promise.all((assets ?? []).map(fromAsset));
      });
    },
    documents: async () => {
      await told(async () => {
        const { assets } = await getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
        return Promise.all(
          (assets ?? []).map(({ uri, name, mimeType }) => taken(uri, name, mimeType ?? "")),
        );
      });
    },
    pastePicture: async () => {
      await told(async () => {
        const picture = (await hasImageAsync()) ? await getImageAsync({ format: "png" }) : null;
        if (!picture) {
          tell({ tone: "error", text: t("phone.files.noPicture") });
          return [];
        }
        const file = outgoingFile("image.png");
        await file.write(picture.data.slice(picture.data.indexOf(",") + 1), { encoding: "base64" });
        return [localFile(file, "image.png", "image/png")];
      });
    },
    pasteText: async (text) => {
      if (text.length <= LONG_PASTE_CHARS) return false;
      return told(async () => {
        const name = pastedTextName(new Date());
        const file = outgoingFile(name);
        await file.write(text);
        return [localFile(file, name, "text/plain")];
      });
    },
  };
}

/** How a file in the message box stands on its way to the server. */
export interface Transfer {
  /** From 0 to 1. */
  share: number;
  failed: boolean;
}

interface Going {
  stop: AbortController;
  again: () => void;
}

/**
 * The files of a message to a Bot, from picking to the staged file the message names. One that did
 * not arrive stays with `failed` set and goes again through `retry`, and `remove` ends one on its
 * way.
 */
export function useAttachments({ botId, topic = null }: { botId: string; topic?: string | null }) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const client = useUploadClient();
  const [transfers, setTransfers] = useState<ReadonlyMap<LocalFile, Transfer>>(new Map());
  const [going] = useState(() => new WeakMap<LocalFile, Going>());
  const stands = (file: LocalFile, transfer: Transfer) =>
    setTransfers((all) => new Map(all).set(file, transfer));

  const attached = useAttachedFiles<LocalFile>({
    // It settles only once the file arrived, so a failed one stays in the box for another try.
    upload: (file) =>
      new Promise((resolve) => {
        const start = () => {
          const stop = new AbortController();
          going.set(file, { stop, again: start });
          file.signal = stop.signal;
          file.onProgress = (sent) =>
            stands(file, { share: file.size ? sent / file.size : 1, failed: false });
          stands(file, { share: 0, failed: false });
          client.bots.upload({ botId, topic, file }).then(
            (upload) => {
              // A picture's file is its preview, which stays with the sent message.
              if (upload.kind !== "image") removeTemporary(file.uri);
              resolve(upload);
            },
            () => {
              if (stop.signal.aborted) return;
              stands(file, { share: 0, failed: true });
              tell({
                tone: "error",
                text: t("chat.composer.uploadFailed", { name: file.name }),
              });
            },
          );
        };
        start();
      }),
    preview: uriOf,
    release: removeTemporary,
  });

  const sources = useFileSources(attached.add);
  const fileOf = (key: string) => attached.files.find((each) => each.key === key)?.file;
  return {
    files: attached.files.map((each) => ({
      ...each,
      transfer: transfers.get(each.file) ?? { share: 0, failed: false },
    })),
    add: attached.add,
    sources,
    retry: (key: string) => {
      const file = fileOf(key);
      if (file) going.get(file)?.again();
    },
    remove: (key: string) => {
      const file = fileOf(key);
      if (file) {
        going.get(file)?.stop.abort();
        removeTemporary(file.uri);
      }
      attached.remove(key);
    },
    /** The staged files as their message goes; null, with a notice, while one has not arrived. */
    take: () => {
      const failed = attached.files.find(({ file }) => transfers.get(file)?.failed);
      if (!failed) return attached.take();
      tell({ tone: "error", text: t("chat.composer.uploadFailed", { name: failed.file.name }) });
      return null;
    },
  };
}

const uriOf = (file: LocalFile) => file.uri;

interface Store {
  uploads: Uploads;
  /** The phone's own copy of each file on the list, by the upload's key. */
  copies: Map<string, string>;
}

const stores = new WeakMap<AppRouterClient, Store>();

/** The uploads into the working folder, which go on while the person moves between pages. */
export function useUploads() {
  const session = useSession();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { uploads, copies } = useMemo<Store>(() => {
    const known = stores.get(session.client);
    if (known) return known;
    const made = createUploads(uploadClient(session), UPLOAD_CHUNK_BYTES, (_entry, parent) => {
      void queryClient.invalidateQueries({
        queryKey: orpc.files.list.queryKey({ input: { path: parent } }),
      });
    });
    const store: Store = { uploads: made, copies: new Map() };
    // What the phone kept of a file goes once the server has it, or once it leaves the list.
    made.subscribe(() => {
      const items = made.snapshot();
      for (const [key, uri] of store.copies) {
        const item = items.find((each) => each.key === key);
        if (item && item.state !== "done") continue;
        store.copies.delete(key);
        removeTemporary(uri);
      }
    });
    stores.set(session.client, store);
    return store;
  }, [session, orpc, queryClient]);
  const items = useSyncExternalStore(uploads.subscribe, uploads.snapshot, uploads.snapshot);
  return {
    items,
    uploads,
    /** Sends picked files to the folder `parent`; one over the upload cap is refused at once. */
    sendTo: (parent: string, files: readonly LocalFile[]) => {
      const fits = files.filter((file) => {
        if (file.size <= UPLOAD_MAX_BYTES) return true;
        removeTemporary(file.uri);
        tell({ tone: "error", text: t("files.uploads.tooBig", { name: file.name }) });
        return false;
      });
      for (const file of fits) {
        uploads.add([{ file, name: file.name }], parent);
        const item = uploads.snapshot().at(-1);
        if (item) copies.set(item.key, file.uri);
      }
    },
  };
}

import { createHmac, timingSafeEqual } from "node:crypto";
import { posix, win32 } from "node:path";

import { BOT_CHAT, holderOf, solePerson } from "@novogent/auth/conversations";
import { FULL_REACH, readReach } from "@novogent/auth/bot-reach";
import type { Database } from "@novogent/db";
import { fileVersion, handedFile } from "@novogent/db/schema/file-versions";
import { BotConnection } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, eq, isNotNull, max } from "drizzle-orm";

import type { Access } from "../access/access";
import { workspaceFrameKey } from "../apps/frame";
import { activeBinding, BindingError } from "../company/bindings";
import type { CompanySource } from "../company/installations";
import { requireRoom } from "../company/rooms";
import { sharedTopic } from "../company/shared";
import type { ChatEvent, HistoryItem, Upload } from "../schemas/chat";
import { isFolderPath } from "../schemas/folder-path";
import {
  fileRefWords,
  readFileRef,
  type FilePlace,
  type FileRef,
  type PreviewRef,
} from "../schemas/file-ref";

// Which files a person opens is decided here (ADR-029). A Bot's files lie in folders every
// conversation of it shares, and a path says nothing about whose it is. The conversation that named
// a file does, so every path leaves the server signed together with it, and each read asks again
// whether the reader is in that conversation and whether the Bot is still where it was.

interface Keyed {
  db: Database;
  frameKey?: Buffer;
}

/**
 * What an address was signed for: `named` by a conversation, to be read again, or `staged` by the
 * person for a message. Whoever holds one kind cannot pass it off as the other: a Bot names any path
 * it likes, and a staged one goes into a message as the reference Hermes reads.
 */
type SignedFor = "named" | "staged";

const macOf = (source: Keyed, words: string, use: SignedFor) => {
  const key = createHmac("sha256", workspaceFrameKey(source)).update(`novogent ${use} files`);
  return createHmac("sha256", key.digest()).update(words).digest("base64url").slice(0, 32);
};

export const chatPlace = (topic: string | null | undefined): FilePlace => `chat:${topic ?? ""}`;
export const groupPlace = (groupId: string): FilePlace => `group:${groupId}`;

const nameOf = (path: string) => posix.basename(win32.basename(path));

/** Signs the files one conversation with a Bot names. */
export class FileSeal {
  private constructor(
    private readonly source: Keyed,
    private readonly botId: string,
    private readonly binding: string,
    private readonly place: FilePlace,
  ) {}

  static async of(source: Keyed, botId: string, place: FilePlace): Promise<FileSeal> {
    const { bindingId } = await activeBinding(source.db, botId);
    return new FileSeal(source, botId, bindingId, place);
  }

  /** `at`: when the conversation last had the file in hand (ms). */
  path(path: string, at: number, name = nameOf(path), use: SignedFor = "named"): string {
    const { botId, binding, place } = this;
    const words = fileRefWords({ botId, binding, place, path, at, name });
    return `nf1.${macOf(this.source, words, use)}.${words}`;
  }

  upload(upload: Upload): Upload {
    const at = Date.now();
    const staged = (path: string) => this.path(path, at, upload.name, "staged");
    return upload.kind === "image"
      ? { ...upload, path: staged(upload.path), ref: upload.ref && staged(upload.ref) }
      : { ...upload, ref: staged(upload.ref) };
  }

  previews(previews: readonly PreviewRef[], at: number): PreviewRef[] {
    return previews.map(({ file, path }) => ({ file, path: this.path(path, at, nameOf(file)) }));
  }

  /**
   * A page of the conversation with its files signed. A file a later step works on again counts as
   * in hand until then, so a page the Bot improves stays open where it was first shown. Only a
   * reader who `browses` the working folder is told where in it a file lies.
   */
  history(items: readonly HistoryItem[], browses: boolean): HistoryItem[] {
    const steps = items.flatMap((item) =>
      item.kind === "step" && item.at !== null
        ? [{ at: item.at * 1000, words: JSON.stringify([item.args, item.changes]) }]
        : [],
    );
    const held = (path: string, at: number) => {
      const name = JSON.stringify(nameOf(path)).slice(1, -1);
      return steps.reduce(
        (last, step) => (step.words.includes(name) ? Math.max(last, step.at) : last),
        at,
      );
    };
    return items.map((item): HistoryItem => {
      if (item.kind === "compaction") return item;
      const at = (item.at ?? 0) * 1000;
      if (item.kind === "step")
        return item.image ? { ...item, image: this.path(item.image, held(item.image, at)) } : item;
      return {
        ...item,
        ...(item.attachments
          ? {
              attachments: item.attachments.map((file) => ({
                ...file,
                path: this.path(file.path, at, file.name),
                ...(browses && isFolderPath(file.path) && file.path.includes("/")
                  ? { folderPath: file.path }
                  : {}),
              })),
            }
          : {}),
        ...(item.files
          ? {
              files: item.files.map(({ folderPath, ...file }) => ({
                ...file,
                path: this.path(file.path, held(file.name, at), file.name),
                ...(browses && folderPath ? { folderPath } : {}),
              })),
            }
          : {}),
        ...(item.previews
          ? {
              previews: item.previews.flatMap((each) => this.previews([each], held(each.file, at))),
            }
          : {}),
      };
    });
  }

  event(event: ChatEvent): ChatEvent {
    if (event.type === "step.end" && event.image)
      return { ...event, image: this.path(event.image, Date.now()) };
    if (event.type === "preview")
      return { ...event, path: this.path(event.path, Date.now(), nameOf(event.file)) };
    return event;
  }
}

type Reader = { access: Access } & Pick<CompanySource, "db" | "hermes"> & Pick<Keyed, "frameKey">;

function signedBy(source: Keyed, text: string, use: SignedFor): FileRef | null {
  const ref = readFileRef(text);
  if (!ref) return null;
  const [given, made] = [Buffer.from(ref.mac), Buffer.from(macOf(source, ref.signed, use))];
  return given.length === made.length && timingSafeEqual(given, made) ? ref : null;
}

export const noSuchFile = () => new ORPCError("NOT_FOUND", { message: "No such file." });

/** Whether the reader is in the conversation that named a file. */
export async function mayOpen(
  source: Reader,
  { botId, place }: Pick<FileRef, "botId" | "place">,
): Promise<boolean> {
  const { access, db } = source;
  const { person } = access;
  if (!person) return false;
  if (place === "work") return access.may(botId, "assign");
  const id = place.slice(place.indexOf(":") + 1);
  if (place.startsWith("group:"))
    return requireRoom(source, id).then(
      () => true,
      (error: unknown) => {
        if (error instanceof ORPCError && error.code === "NOT_FOUND") return false;
        throw error;
      },
    );
  if (id && (await sharedTopic(db, access, botId, id))) return true;
  return access.may(botId, "message") && (await holderOf(db, botId, id || BOT_CHAT)) === person.id;
}

/** When the conversation last went back to an earlier version of the file (ms), which wrote it anew. */
async function wentBackAt(db: Database, { botId, place, path }: FileRef): Promise<number> {
  if (!place.startsWith("chat:")) return 0;
  const [row] = await db
    .select({ at: max(fileVersion.at) })
    .from(fileVersion)
    .innerJoin(handedFile, eq(handedFile.id, fileVersion.fileId))
    .where(
      and(
        eq(handedFile.botId, botId),
        eq(handedFile.topic, place.slice("chat:".length)),
        eq(handedFile.path, path),
        isNotNull(fileVersion.fromAt),
      ),
    );
  return row?.at?.getTime() ?? 0;
}

/**
 * The file `text` addresses, when the reader may open the conversation that named it and the Bot is
 * still on the computer it was named on. Every refusal reads as a file that never was.
 */
export async function openFileRef(
  source: Reader,
  botId: string,
  text: string,
): Promise<{ path: string; name: string; before?: number; folder?: false }> {
  const ref = signedBy(source, text, "named");
  if (!ref || ref.botId !== botId || !(await mayOpen(source, ref))) throw noSuchFile();
  const binding = await activeBinding(source.db, botId).catch((error: unknown) => {
    if (error instanceof BindingError) return null;
    throw error;
  });
  if (binding?.bindingId !== ref.binding) throw noSuchFile();
  // Several people's work lands in the same folders, so a file changed since may be another's now.
  const alone = (await solePerson(source.db)) !== null;
  // A reply can name any file of the folder, so with the files off it hands over none of them.
  const { files } = ref.place === "work" ? FULL_REACH : await readReach(source.db, botId);
  return {
    path: ref.path,
    name: ref.name,
    ...(alone ? {} : { before: Math.max(ref.at, await wentBackAt(source.db, ref)) }),
    ...(files ? {} : { folder: false }),
  };
}

/** What a person staged for a message, as Hermes names it: only files given in this very chat. */
export function stagedPath(
  source: Keyed,
  chat: { botId: string; topic?: string | null },
  text: string,
): string {
  const ref = signedBy(source, text, "staged");
  if (!ref || ref.botId !== chat.botId || ref.place !== chatPlace(chat.topic))
    throw new ORPCError("BAD_REQUEST", { message: "Attach the file again." });
  return ref.path;
}

/**
 * Refuses words that would have Hermes read the working folder into a message: only whoever
 * may use it does, and a name typed there can be a file from anybody's conversation.
 */
export function refuseTypedFiles(access: Access, text: string): void {
  if (!access.allows("files") && BotConnection.words.namesFolderFiles(text))
    throw new ORPCError("FORBIDDEN", {
      message: "You may not use the working folder, so attach the file instead of naming it.",
    });
}

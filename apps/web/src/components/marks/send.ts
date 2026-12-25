import { readFileRef } from "@novogent/api/schemas/file-ref";
import {
  markedFileKey,
  parseSlash,
  type DraftQuote,
  type FileMark,
  type MarkSending,
} from "@novogent/core";
import { readMarkChanges } from "@novogent/core/queries";
import { useCallback, useEffect, useRef, useState } from "react";

import { readChatFile } from "@/components/chat/chat-file";
import { readFile } from "@/components/files/shared";
import { readColours } from "@/lib/token-colours";
import { client } from "@/utils/orpc";

/** A message waits this long for its marked files at most, then goes without what is still missing. */
const WAIT_MS = 8000;
/** The longer side of a numbered copy: enough to read, and small enough to go quickly. */
const COPY_SIDE = 1600;

interface NumberedMark {
  id: string;
  number: number;
  mark: FileMark;
}

/** The picture a mark stands in, as its own door gives it now. */
async function pictureOf({ file, name }: FileMark): Promise<HTMLImageElement> {
  if (file.kind === "app" || file.kind === "preview") throw new Error("A page is no picture.");
  const read =
    file.kind === "folder"
      ? await (await readFile(file.path)).blob()
      : await readChatFile(file.door, readFileRef(file.path)?.botId ?? "", file.path);
  const drawing = /\.svg$/i.test(name);
  const url = URL.createObjectURL(drawing ? new Blob([read], { type: "image/svg+xml" }) : read);
  try {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    return picture;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A copy of the picture with the comments' numbers drawn where they stand. */
async function numberedCopy(marks: readonly NumberedMark[], name: string): Promise<File | null> {
  const [first] = marks;
  if (!first) return null;
  const picture = await pictureOf(first.mark);
  const { naturalWidth, naturalHeight } = picture;
  if (!naturalWidth || !naturalHeight) return null;
  const scale = Math.min(1, COPY_SIDE / Math.max(naturalWidth, naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));
  const pen = canvas.getContext("2d");
  if (!pen) return null;
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const { ground, ink, edge } = readColours(document.body, (token) => ({
    ground: token("--ng-accent"),
    ink: token("--ng-accent-ink"),
    edge: token("--ng-elevated"),
  }));
  const radius = Math.max(12, Math.round(Math.max(canvas.width, canvas.height) / 60));
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.font = `600 ${Math.round(radius * 1.15)}px ${getComputedStyle(document.body).fontFamily}`;
  for (const { number, mark } of marks) {
    const { place } = mark;
    if (place.kind !== "point" && place.kind !== "box") continue;
    const x = place.x * canvas.width;
    const y = place.y * canvas.height;
    if (place.kind === "box") {
      const box = [x, y, place.w * canvas.width, place.h * canvas.height] as const;
      // Two lines, so the frame is seen on a light and on a dark picture.
      pen.lineWidth = radius / 2.5;
      pen.strokeStyle = edge;
      pen.strokeRect(...box);
      pen.lineWidth = radius / 5;
      pen.strokeStyle = ground;
      pen.strokeRect(...box);
    }
    const at = {
      x: Math.min(canvas.width - radius, Math.max(radius, x)),
      y: Math.min(canvas.height - radius, Math.max(radius, y)),
    };
    pen.beginPath();
    pen.arc(at.x, at.y, radius, 0, 2 * Math.PI);
    pen.fillStyle = ground;
    pen.fill();
    pen.lineWidth = Math.max(2, radius / 6);
    pen.strokeStyle = edge;
    pen.stroke();
    pen.fillStyle = ink;
    pen.fillText(String(number), at.x, at.y);
  }
  const drawn = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return drawn && new File([drawn], name, { type: "image/png" });
}

/** The commented pictures that are still the ones that were marked, each with its comments. */
function picturesOf(
  quotes: readonly DraftQuote[],
  known: ReadonlyMap<string, MarkSending>,
): NumberedMark[][] {
  const pictures = new Map<string, NumberedMark[]>();
  quotes.forEach(({ id, mark }, index) => {
    if (!mark || (mark.place.kind !== "point" && mark.place.kind !== "box")) return;
    if (known.get(id)?.change) return;
    const key = markedFileKey(mark.file);
    pictures.set(key, [...(pictures.get(key) ?? []), { id, number: index + 1, mark }]);
  });
  return [...pictures.values()];
}

const NOTHING = { sending: new Map<string, MarkSending>(), copies: [] };

/** What is known of the marked files as the message goes, by the comment's id; nothing without any. */
export type MarksSending = ReadonlyMap<string, MarkSending> | undefined;

/** Makes a copy one of the message's files, `beside` those it has; null when it cannot be one. */
type Stage<Staged> = (file: File, beside: readonly Staged[]) => Promise<Staged | null>;

/** What a message with comments takes along: what became of the files, and the numbered copies. */
async function prepare<Staged>(
  quotes: readonly DraftQuote[],
  files: readonly Staged[],
  limit: number,
  stage: Stage<Staged>,
): Promise<{ sending: Map<string, MarkSending>; copies: Staged[] }> {
  const sending = await readMarkChanges(client, quotes);
  const copies: Staged[] = [];
  const names = new Set<string>();
  for (const marks of picturesOf(quotes, sending)) {
    if (files.length + copies.length >= limit) break;
    const base = (marks[0]?.mark.name ?? "").replace(/\.[^.]*$/, "") || "picture";
    let name = `${base}-marked.png`;
    for (let twin = 2; names.has(name); twin++) name = `${base}-marked-${twin}.png`;
    names.add(name);
    try {
      const copy = await numberedCopy(marks, name);
      const staged = copy && (await stage(copy, [...files, ...copies]));
      if (!staged) continue;
      copies.push(staged);
      for (const { id } of marks) sending.set(id, { ...sending.get(id), copy: name });
    } catch {
      // The comment names the spot in words, so the message goes without its copy.
    }
  }
  return { sending, copies };
}

/**
 * Sends a message whose comments stand in files: it first looks whether those files changed and
 * draws the comments' numbers on a copy of each marked picture. A message without such comments
 * goes at once. `preparing` is true meanwhile, when nothing in the message may change.
 */
export function useMarkedSend<Staged, Rest extends unknown[], Sent>({
  chat,
  quotes,
  limit,
  stage,
  send,
}: {
  /** Names the open chat: a message begun in one never leaves in another. */
  chat: string;
  quotes: readonly DraftQuote[];
  /** How many files a message carries. */
  limit: number;
  stage: Stage<Staged>;
  send: (
    text: string,
    files: Staged[],
    sending: MarksSending,
    /** Whether numbered copies joined the files. */
    copied: boolean,
    ...rest: Rest
  ) => Sent;
}): {
  submit: (text: string, files: Staged[], ...rest: Rest) => Sent | Promise<Sent | null>;
  preparing: boolean;
} {
  const [preparing, setPreparing] = useState(false);
  // The message goes through the chat as it stands when it leaves, not when Send was pressed.
  const latest = useRef(send);
  useEffect(() => {
    latest.current = send;
  }, [send]);
  const open = useRef<string | null>(null);
  useEffect(() => {
    open.current = chat;
    setPreparing(false);
    return () => {
      open.current = null;
    };
  }, [chat]);
  const submit = useCallback(
    (text: string, files: Staged[], ...rest: Rest): Sent | Promise<Sent | null> => {
      if (!quotes.some(({ mark }) => mark))
        return latest.current(text, files, undefined, false, ...rest);
      setPreparing(true);
      const late = new Promise<typeof NOTHING>((resolve) =>
        setTimeout(() => resolve(NOTHING), WAIT_MS),
      );
      // A command takes no files, so a copy would turn it into a plain message.
      const room = parseSlash(text.trim()) ? 0 : limit;
      return Promise.race([prepare(quotes, files, room, stage), late])
        .catch(() => NOTHING)
        .then(({ sending, copies }) => {
          // Whoever left the chat meanwhile finds the message where they left it, unsent.
          if (open.current !== chat) return null;
          setPreparing(false);
          return latest.current(text, [...files, ...copies], sending, copies.length > 0, ...rest);
        });
    },
    [chat, quotes, limit, stage],
  );
  return { submit, preparing };
}

import type { BusyInput } from "@novogent/api/schemas/bots";
import { UNAVAILABLE_COMMANDS, type Command } from "@novogent/api/schemas/chat";
import { splitNoteQuote } from "@novogent/api/schemas/lookout";
import { useTranslation } from "@novogent/i18n";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  checkAttachments,
  isImageType,
  parseSlash,
  withQuotes,
  type BotChat,
  type DraftQuote,
  type MarkSending,
  type StagedFile,
  type TimelineEntry,
} from "../index.ts";
import { useApi } from "./api.ts";

/** How a message goes while a reply is written, or as a request the Bot does in the background. */
export type SendWay = BusyInput | "background";
/** A message that goes at a time of its writer's choosing (epoch ms). */
export interface SendAt {
  at: number;
}

type OwnMessage = Extract<TimelineEntry, { kind: "user" }>;

/** The commands that need words after them. */
const TAKES_TEXT = new Set(["goal", "btw", "background", "bg"]);
/** Every command the chat runs itself. */
const OWN = new Set([...TAKES_TEXT, "stop", "model"]);

/**
 * What the message box of a Bot's chat does: sends its words with what they quote, runs a slash
 * command, edits a stored or a queued message, takes one back or sends it now, and carries the
 * lookout note whose quote opens the message. What did not go out comes back into the box. `put`
 * writes into the box and gives it the focus; `onSent` runs as a message leaves.
 */
export function useChatCompose({
  chatKey,
  chat,
  draft,
  commands,
  manages,
  put,
  onSent,
  onModel,
  onModelRefused,
  onLater,
  onHold,
}: {
  /** Names the open chat, so what was begun in one is not finished in another. */
  chatKey: string;
  chat: BotChat;
  draft: {
    text: string;
    setText: (text: string) => void;
    quotes: DraftQuote[];
    setQuotes: (change: (quotes: DraftQuote[]) => DraftQuote[]) => void;
  };
  commands: Command[];
  manages: boolean;
  put: (text: string) => void;
  onSent: () => void;
  /** Opens the model sheet, searching for the words after /model. */
  onModel: (query: string) => void;
  /** Says that the person may not change the Bot's model. */
  onModelRefused: () => void;
  /** Keeps a message for its time; false when it was not kept, and it then comes back. */
  onLater?: (text: string, files: StagedFile[], at: number) => Promise<boolean>;
  /** Given while a stop holds the Bot: keeps a message until it may work, false as for `onLater`. */
  onHold?: (text: string, files: StagedFile[]) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const { text, setText, quotes, setQuotes } = draft;
  /** A stored message (`rowId`) or a queued one (`queued`, its pending id) being edited. */
  const [editing, setEditing] = useState<
    { rowId: number; before: string } | { queued: string; before: string } | null
  >(null);
  // The lookout note in the message box; it goes with the message while the box opens with its quote.
  const [carriedAt, setCarriedAt] = useState<{ chat: string; id: string } | null>(null);
  const carried = carriedAt?.chat === chatKey && splitNoteQuote(text) ? carriedAt.id : null;
  const now = useRef(text);
  const openChat = useRef(chatKey);
  useEffect(() => {
    now.current = text;
    openChat.current = chatKey;
  }, [text, chatKey]);

  const failed = useCallback((words: string) => tell({ tone: "error", text: words }), [tell]);

  const edit = useCallback(
    (entry: OwnMessage) => {
      if (entry.rowId === null) return;
      setEditing({ rowId: entry.rowId, before: now.current });
      put(entry.text);
    },
    [put],
  );
  const stopEditing = () => {
    setEditing(null);
    setText(editing?.before ?? "");
  };
  const leaveEdit = useCallback(() => setEditing(null), []);
  const { retry: again, withdraw, sendQueuedNow, pending } = chat;
  const retry = useCallback((id: string) => void again(id), [again]);
  const takeBack = useCallback(
    (id: string) => {
      withdraw(id).then(
        (words) => {
          if (words === null) tell({ text: t("chat.queueStarted") });
          else put(words);
        },
        () => failed(t("chat.takeBackFailed")),
      );
    },
    [withdraw, put, t, tell, failed],
  );
  const changeQueued = useCallback(
    (id: string, change: "edit" | "now") => {
      if (change === "edit") {
        const message = pending.find((each) => each.id === id);
        if (!message) return;
        setEditing({ queued: id, before: now.current });
        put(message.text);
        return;
      }
      sendQueuedNow(id).then(
        (taken) => {
          if (!taken) tell({ text: t("chat.queueStarted") });
        },
        () => failed(t("chat.queueChangeFailed")),
      );
    },
    [pending, sendQueuedNow, put, t, tell, failed],
  );

  const submitEdit = (words: string) => {
    if (!editing) return;
    const { before } = editing;
    setEditing(null);
    setText(before);
    const back = (said: string) => {
      failed(said);
      setEditing(editing);
      setText(words);
    };
    if ("queued" in editing) {
      chat.editQueued(editing.queued, words).then(
        (taken) => {
          if (taken) return;
          tell({ text: t("chat.editStarted") });
          setText(words);
        },
        () => back(t("chat.queueChangeFailed")),
      );
      return;
    }
    chat.resend(editing.rowId, words).catch(() => back(t("chat.composer.editFailed")));
  };

  /** `sending`: what is known of the marked files as the message goes, by the comment's id. */
  const submit = (
    written: string,
    files: StagedFile[],
    how?: SendWay | SendAt,
    sending?: ReadonlyMap<string, MarkSending>,
  ) => {
    const words = written.trim();
    if (editing) {
      submitEdit(words);
      return;
    }
    // What was quoted goes with the words, and comes back with them when they did not go out.
    const clear = () => {
      setText("");
      setQuotes(() => []);
    };
    const restore = () => {
      setText(words);
      setQuotes(() => quotes);
    };
    const background = (request: string, staged: StagedFile[] = []) => {
      clear();
      chat.background(withQuotes(quotes, request, sending), staged).catch(() => {
        failed(t("chat.backgroundFailed"));
        restore();
      });
    };
    if (how === "background") {
      background(words, files);
      return;
    }
    const keep = (kept: Promise<boolean> | undefined) => {
      clear();
      setCarriedAt(null);
      void kept?.then((done) => {
        if (done) return;
        // What was written since the files began to go up stays, under what came back.
        const since = openChat.current === chatKey ? now.current.trim() : "";
        setText(since ? `${words}\n\n${since}` : words);
        setQuotes((held) => [...quotes, ...held]);
      });
    };
    const slash = files.length === 0 ? parseSlash(words) : null;
    if (typeof how === "object") {
      const command =
        slash &&
        (OWN.has(slash.name) ||
          UNAVAILABLE_COMMANDS.has(slash.name) ||
          commands.some(({ name }) => name === slash.name));
      if (command) {
        tell({ text: t("chat.later.noCommands") });
        return;
      }
      keep(onLater?.(withQuotes(quotes, words, sending), files, how.at));
      return;
    }
    if (slash && (OWN.has(slash.name) || commands.some(({ name }) => name === slash.name))) {
      if (TAKES_TEXT.has(slash.name) && !slash.arg) {
        tell({ text: t("chat.commands.needsText", { name: slash.name }) });
        return;
      }
      if (slash.name === "model" && !manages) {
        onModelRefused();
        return;
      }
      const refused = () => failed(t("chat.commands.failed", { name: slash.name }));
      setText("");
      if (slash.name === "stop") void chat.stop();
      else if (slash.name === "model") onModel(slash.arg);
      else if (slash.name === "background" || slash.name === "bg") background(slash.arg);
      else if (slash.name === "btw") {
        clear();
        chat.aside(withQuotes(quotes, slash.arg, sending)).catch(() => {
          refused();
          restore();
        });
      } else {
        chat.command(slash.name, slash.arg).then(
          (result) => {
            if (result.action === "send") void chat.send(result.text);
            else if (result.action === "prefill") put(result.text);
          },
          () => {
            refused();
            setText(words);
          },
        );
      }
      return;
    }
    if (slash && UNAVAILABLE_COMMANDS.has(slash.name)) {
      tell({ text: t("chat.commands.unavailable", { name: slash.name }) });
      return;
    }
    if (onHold) {
      keep(onHold(withQuotes(quotes, words, sending), files));
      return;
    }
    clear();
    onSent();
    setCarriedAt(null);
    // A carried note is read from the start of the message, so the quotes come after it.
    const whole = carried
      ? [words, withQuotes(quotes, "", sending)].filter(Boolean).join("\n\n")
      : withQuotes(quotes, words, sending);
    void chat.send(whole, files, {
      ...(how ? { how } : {}),
      ...(carried ? { note: carried } : {}),
    });
  };

  return {
    submit,
    /** Whether a message is being edited, and the stored row it is. */
    editing: editing !== null,
    editingRow: editing && "rowId" in editing ? editing.rowId : null,
    edit,
    /** Ends the edit and brings back what the box held before it. */
    stopEditing,
    /** Ends the edit and leaves its words in the box, as a new message. */
    leaveEdit,
    retry,
    takeBack,
    changeQueued,
    /** Whether the message box opens with the lookout note's quote. */
    carrying: carried !== null,
    carry: (noteId: string) => setCarriedAt({ chat: chatKey, id: noteId }),
  };
}

/** A file in a message box, on its way to the server until `staged`. */
export interface AttachedFile<F> {
  key: string;
  file: F;
  /** The address of a picture's own preview on this device. */
  preview?: string;
  staged?: StagedFile;
}

/**
 * The files a message carries. Each goes up at once; one that cannot go, or did not arrive, leaves
 * the strip with a notice. `preview` gives a picture's address on this device, and `release` frees
 * it once its file is taken out. Both keep their identity.
 */
export function useAttachedFiles<F extends { name: string; size: number; type: string }>({
  upload,
  preview,
  release,
}: {
  upload: (file: F) => Promise<StagedFile["upload"]>;
  preview: (file: F) => string;
  release?: (preview: string) => void;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const [files, setFiles] = useState<AttachedFile<F>[]>([]);
  const counter = useRef(0);
  const filesRef = useRef(files);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  // A file still in the strip frees its preview as the box goes; one taken out frees its own.
  useEffect(
    () => () => {
      for (const file of filesRef.current) if (file.preview) release?.(file.preview);
    },
    [release],
  );

  const remove = (key: string) =>
    setFiles((all) => {
      const gone = all.find((each) => each.key === key);
      if (gone?.preview) release?.(gone.preview);
      return all.filter((each) => each.key !== key);
    });

  const add = (picked: F[]) => {
    const { accepted, refused } = checkAttachments(picked, files.length);
    for (const { file, problem } of refused)
      tell({
        tone: "error",
        text:
          problem === "tooMany"
            ? t("chat.composer.tooMany")
            : t(`chat.composer.${problem}`, { name: file.name }),
      });
    const added = accepted.map((file): AttachedFile<F> => {
      counter.current += 1;
      return {
        key: `${counter.current}-${file.name}`,
        file,
        ...(isImageType(file.type) ? { preview: preview(file) } : {}),
      };
    });
    setFiles((all) => [...all, ...added]);
    for (const item of added) {
      const staged = (up: StagedFile["upload"]): StagedFile => ({
        upload: up,
        file: item.file,
        local: {
          kind: up.kind,
          name: item.file.name,
          ...(item.preview ? { preview: item.preview } : {}),
        },
      });
      upload(item.file).then(
        (up) =>
          setFiles((all) =>
            all.map((each) => (each.key === item.key ? { ...each, staged: staged(up) } : each)),
          ),
        () => {
          tell({
            tone: "error",
            text: t("chat.composer.uploadFailed", { name: item.file.name }),
          });
          remove(item.key);
        },
      );
    }
  };

  /**
   * The staged files, taken out of the strip as their message goes; null while one is still on its
   * way, which a notice says. Their previews stay with the sent message.
   */
  const take = (): StagedFile[] | null => {
    if (files.some((file) => !file.staged)) {
      tell({ text: t("chat.composer.stillAdding") });
      return null;
    }
    setFiles([]);
    return files.flatMap((file) => (file.staged ? [file.staged] : []));
  };

  return { files, add, remove, take };
}

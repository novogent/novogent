import type { Upload } from "@novogent/api/schemas/chat";
import { useTranslation } from "@novogent/i18n";
import { useMemo, useRef, useState } from "react";

import {
  checkAttachments,
  goingFiles,
  MAX_ATTACHMENTS,
  MESSAGE_MAX,
  packTaken,
  type StagedFile,
  type TakenFile,
  type TakenMessage,
} from "../index.ts";
import { stagedInput } from "../react/use-bot-chat.ts";
import { useApi } from "./api.ts";
import { useRefreshTopics } from "./topics.ts";

/** How the copy stands with one Bot; `topic` is where it landed. */
export type TakenTo = { state: "sending" | "failed" } | { state: "done"; topic: string };

/**
 * Sends a copy of the chosen messages to other Bots, each into a new topic only the person reads.
 * What a failed try already made is used again, so a second press leaves no empty topic behind.
 */
export function useTakeMessages({
  messages,
  from,
  address,
  read,
}: {
  messages: readonly TakenMessage[];
  /** The line that says where the copy comes from, and the address after it. */
  from: string;
  address: string;
  /** Reads a file of a message the way this client opens it. */
  read: (file: TakenFile) => Promise<File>;
}) {
  const { t, i18n } = useTranslation();
  const { client } = useApi();
  const refreshTopics = useRefreshTopics();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState("");
  const [without, setWithout] = useState<ReadonlySet<string>>(new Set());
  const [sent, setSent] = useState<ReadonlyMap<string, TakenTo>>(new Map());
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const topics = useRef(new Map<string, string>());
  const uploads = useRef(new Map<string, Upload>());
  const contents = useRef(new Map<string, File>());

  const { text, fits } = useMemo(() => {
    return packTaken(goingFiles(messages, without, MAX_ATTACHMENTS).messages, {
      intro: [note.trim(), `${from} ${address}`].filter(Boolean).join("\n\n"),
      attached: t("chat.take.attached"),
      locale: i18n.language,
      max: MESSAGE_MAX,
    });
  }, [messages, without, note, from, address, t, i18n.language]);

  const { files, filesLeft } = useMemo(() => {
    const fitting = messages.slice(0, fits);
    const all = goingFiles(fitting, without, Number.POSITIVE_INFINITY).files;
    const going = goingFiles(fitting, without, MAX_ATTACHMENTS).files;
    return { files: going, filesLeft: all.length - going.length };
  }, [messages, fits, without]);

  const set = (botId: string, to: TakenTo) => setSent((now) => new Map(now).set(botId, to));

  /** The files' own contents, or null once one cannot go along, which is said. */
  const readAll = async (): Promise<{ file: TakenFile; content: File }[] | null> => {
    const out: { file: TakenFile; content: File }[] = [];
    for (const file of files) {
      const content = contents.current.get(file.key) ?? (await read(file).catch(() => null));
      const [refused] = content ? checkAttachments([content], 0).refused : [];
      if (!content || refused) {
        setProblem(
          refused && refused.problem !== "tooMany"
            ? t(`chat.composer.${refused.problem}`, { name: file.name })
            : t("chat.take.fileFailed", { name: file.name }),
        );
        return null;
      }
      contents.current.set(file.key, content);
      out.push({ file, content });
    }
    return out;
  };

  const sendTo = async (botId: string, given: { file: TakenFile; content: File }[]) => {
    set(botId, { state: "sending" });
    try {
      const topic = topics.current.get(botId) ?? (await client.topics.create({ botId })).id;
      topics.current.set(botId, topic);
      const staged: StagedFile[] = [];
      for (const { file, content } of given) {
        const key = `${botId} ${file.key}`;
        const upload =
          uploads.current.get(key) ?? (await client.bots.upload({ botId, topic, file: content }));
        uploads.current.set(key, upload);
        staged.push({ upload, local: { kind: "file", name: file.name } });
      }
      await client.bots.send({ botId, topic, text, ...stagedInput(staged) });
      set(botId, { state: "done", topic });
      void refreshTopics(botId);
    } catch {
      set(botId, { state: "failed" });
    }
  };

  const send = async () => {
    const waiting = [...picked].filter((id) => sent.get(id)?.state !== "done");
    if (busy || waiting.length === 0 || fits === 0) return;
    setBusy(true);
    setProblem(null);
    const given = await readAll();
    if (given) for (const botId of waiting) await sendTo(botId, given);
    setBusy(false);
  };

  return {
    picked,
    pick: (botId: string) =>
      setPicked((now) => {
        const next = new Set(now);
        if (!next.delete(botId)) next.add(botId);
        return next;
      }),
    note,
    setNote,
    /** How many of the messages one message holds, from the first. */
    fits,
    files,
    /** Files past what one message takes, which stay behind. */
    filesLeft,
    leaveOut: (key: string) => {
      setProblem(null);
      setWithout((now) => new Set(now).add(key));
    },
    problem,
    busy,
    sent,
    /** Every picked Bot has it. */
    done: picked.size > 0 && [...picked].every((id) => sent.get(id)?.state === "done"),
    send: () => void send(),
  };
}

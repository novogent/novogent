import type { Upload } from "@novogent/api/schemas/chat";
import { maskSecrets } from "@novogent/api/schemas/bring-over";
import { fileCategory } from "@novogent/api/schemas/file-kinds";
import {
  LESSON_NOTE_MAX,
  LESSON_TEXT_MAX,
  type Lesson,
  type LessonSource,
} from "@novogent/api/schemas/lessons";
import type { RuleScope } from "@novogent/api/schemas/rules";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { asQuote, checkAttachments, fileSize, readableName, type StagedFile } from "../index.ts";
import { stagedInput, type MarkMessage } from "../react/use-bot-chat.ts";
import { useApi } from "./api.ts";
import { errorCodeOf } from "./error-key.ts";
import { useRefreshTopics } from "./topics.ts";

/** The open chat a lesson is handed over in, with that chat's own way to send. */
export interface TeachingChat {
  botId: string;
  topic: string | null;
  upload: (file: File) => Promise<Upload>;
  send: (text: string, files: StagedFile[]) => Promise<void>;
}

const isAddress = (text: string) => {
  try {
    return /^https?:$/.test(new URL(text).protocol);
  } catch {
    return false;
  }
};

/** What a lesson was made from, in one phrase: "manual.pdf, example.com and your text". */
export function useSourceWords() {
  const { t, i18n } = useTranslation();
  return (
    sources: readonly Pick<LessonSource, "kind" | "name">[],
    { own = true }: { own?: boolean } = {},
  ) =>
    joinList(
      sources.map(({ kind, name }) =>
        kind === "text"
          ? t(own ? "lessons.card.source.text" : "lessons.taught.otherText")
          : kind === "work"
            ? t(own ? "lessons.card.source.work" : "lessons.taught.otherWork")
            : name,
      ),
      i18n.language,
    );
}

/**
 * Hands a Bot something to learn from: a file, a page, a text, a recording, or what was just done in
 * `chat`. It goes as an ordinary message, into that chat or into a new topic of the Bot, which
 * `open` shows.
 */
export function useTeach({
  botId,
  chat,
  mark,
  open,
}: {
  botId: string | null;
  chat?: TeachingChat | undefined;
  mark: MarkMessage;
  open: (botId: string, topic: string | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const { client, tell } = useApi();
  const refreshTopics = useRefreshTopics();
  const [files, setFiles] = useState<File[]>([]);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [work, setWork] = useState(false);
  const [note, setNote] = useState("");
  const [keepRecording, setKeepRecording] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // What a failed try already made is used again, so a second press leaves no empty topic behind.
  const made = useRef<{ botId: string; topic: string; uploads: Map<File, Upload> } | null>(null);
  const uploaded = useRef(new Map<File, Upload>());
  const unsent = useRef<string | null>(null);

  const add = (picked: File[]) => {
    const { accepted, refused } = checkAttachments(picked, files.length);
    for (const { file, problem: why } of refused)
      tell({
        tone: "error",
        text:
          why === "tooMany"
            ? t("chat.composer.tooMany")
            : t(`chat.composer.${why}`, { name: file.name }),
      });
    setFiles((all) => [...all, ...accepted]);
    setProblem(null);
  };

  const teach = useMutation({
    mutationFn: async (given: { botId: string }) => {
      if (!chat && made.current?.botId !== given.botId)
        made.current = {
          botId: given.botId,
          topic: (await client.topics.create({ botId: given.botId })).id,
          uploads: new Map(),
        };
      const topic = chat ? chat.topic : (made.current?.topic ?? null);
      const place = { botId: given.botId, topic };
      const uploads = made.current?.uploads ?? uploaded.current;
      const staged: StagedFile[] = [];
      for (const file of files) {
        const upload =
          uploads.get(file) ??
          (chat ? await chat.upload(file) : await client.bots.upload({ ...place, file }));
        uploads.set(file, upload);
        staged.push({ upload, local: { kind: upload.kind, name: file.name } });
      }
      const address = url.trim();
      const { id } = await client.lessons.start({
        ...place,
        note: note.trim(),
        keepRecording,
        ...(unsent.current ? { retryOf: unsent.current } : {}),
        from: {
          kind: "new",
          sources: [
            ...(work ? [{ kind: "work" as const }] : []),
            ...staged.map(({ upload, local }) => ({
              kind: "file" as const,
              name: local.name.slice(0, 200),
              ref: upload.ref ?? (upload.kind === "image" ? upload.path : ""),
            })),
            ...(address ? [{ kind: "page" as const, url: address }] : []),
            ...(text.trim() ? [{ kind: "text" as const }] : []),
          ],
        },
      });
      unsent.current = id;
      const onlyWork = work && staged.length === 0 && !address && !text.trim();
      const words = [
        t(onlyWork ? "lessons.message.work" : "lessons.message.teach"),
        ...(note.trim() ? [t("lessons.message.note", { note: note.trim() })] : []),
        ...(address ? [t("lessons.message.page", { url: address })] : []),
        // Quoted, so the Bot reads it as material and not as the person's own words.
        ...(text.trim() ? [t("lessons.message.text"), asQuote(maskSecrets(text.trim()))] : []),
      ].join("\n\n");
      if (chat) await chat.send(words, staged);
      else
        await client.bots.send({
          ...place,
          text: words,
          ...stagedInput(staged),
          ...(await mark(place)),
        });
      return place;
    },
    onSuccess: ({ botId: to, topic }) => {
      made.current = null;
      unsent.current = null;
      void refreshTopics(to);
      open(to, topic);
    },
    onError: () => tell({ tone: "error", text: t("lessons.failed") }),
  });

  const start = () => {
    if (!botId || teach.isPending) return;
    if (files.length === 0 && !url.trim() && !text.trim() && !work)
      return setProblem(t("lessons.empty"));
    if (url.trim() && !isAddress(url.trim())) return setProblem(t("lessons.link.invalid"));
    // As it is sent: every line of a quote is two characters longer.
    if (asQuote(text.trim()).length > LESSON_TEXT_MAX) return setProblem(t("lessons.text.tooLong"));
    setProblem(null);
    teach.mutate({ botId });
  };

  return {
    files: files.map((file) => ({ file, size: fileSize(file.size, i18n.language) })),
    add,
    remove: (gone: File) => setFiles((all) => all.filter((file) => file !== gone)),
    url,
    setUrl,
    text,
    setText,
    work,
    setWork,
    note,
    setNote: (next: string) => setNote(next.slice(0, LESSON_NOTE_MAX)),
    /** Whether a video is among the files, whose recording can be kept. */
    records: files.some((file) => fileCategory(file.name) === "video"),
    keepRecording,
    setKeepRecording,
    problem,
    start,
    busy: teach.isPending,
  };
}

/** Reads what a lesson undone or accepted changed on the other pages again. */
function useReread() {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        orpc.lessons.key(),
        orpc.abilities.skills.key(),
        orpc.abilities.skill.key(),
        orpc.abilities.skillChanges.key(),
        orpc.memory.key(),
        orpc.rules.key(),
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

const LOOK_EVERY_MS = 1000;
const LOOKS = 5;

/** One lesson as its card shows it, with the undo of each thing and the rules to tick. */
export function useLesson(id: string, botId: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const reread = useReread();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [scope, setScope] = useState<Exclude<RuleScope, "team">>("person");
  const lesson = useQuery({
    ...orpc.lessons.get.queryOptions({ input: { lesson: id } }),
    // The step can reach the chat a moment before its answer is stored.
    refetchInterval: (query) =>
      query.state.data?.finished === false && query.state.dataUpdateCount < LOOKS
        ? LOOK_EVERY_MS
        : false,
    meta: { ownErrorState: true },
  });
  const waiting = lesson.data?.items.filter(({ state }) => state === "waits") ?? [];
  const rules = useQuery({
    ...orpc.rules.list.queryOptions(),
    enabled: waiting.length > 0,
    meta: { ownErrorState: true },
  });

  const undo = useMutation({
    mutationFn: (item: string) => client.lessons.undo({ item }),
    onSuccess: () => tell({ tone: "success", text: t("lessons.card.undoneToast") }),
    onError: (error) =>
      tell({
        tone: "error",
        text: t(
          errorCodeOf(error) === "CHANGED_SINCE"
            ? "lessons.card.changedSince"
            : "lessons.card.undoFailed",
        ),
      }),
    onSettled: reread,
  });

  const picked = waiting.filter((item) => ticked.has(item.id)).map((item) => item.id);
  const accept = useMutation({
    mutationFn: () => client.lessons.acceptRules({ lesson: id, items: picked, scope }),
    onSuccess: ({ accepted, why }) => {
      if (accepted > 0)
        tell({ tone: "success", text: t("lessons.card.accepted", { count: accepted }) });
      if (why) tell({ tone: "error", text: t(`lessons.card.why.${why}`) });
    },
    onError: () => tell({ tone: "error", text: t("lessons.card.why.failed") }),
    onSettled: async () => {
      setTicked(new Set());
      await reread();
    },
  });

  return {
    lesson,
    /** Somebody else handed it over, or it is gone; trying again brings nothing. */
    foreign: lesson.error instanceof ORPCError && lesson.error.code === "NOT_FOUND",
    undo: (item: string) => undo.mutate(item),
    undoing: undo.isPending ? undo.variables : null,
    rules: {
      ticked,
      tick: (item: string, on: boolean) =>
        setTicked((all) => {
          const next = new Set(all);
          if (on) next.add(item);
          else next.delete(item);
          return next;
        }),
      picked: picked.length,
      scope,
      setScope,
      /** Whom the person may write these rules for. */
      scopes: [
        "person" as const,
        ...(rules.data?.bots.includes(botId) ? ["bot" as const] : []),
        "company" as const,
      ],
      accept: () => accept.mutate(),
      accepting: accept.isPending,
    },
  };
}

/** What a lesson keeps, by how a person calls it. */
export function lessonItemTitle(item: Lesson["items"][number]): string | null {
  return item.kind === "skill" && item.title ? readableName(item.title) : item.title;
}

/** What a lesson changed in a skill, with long unchanged parts counted instead of shown. */
export function useLessonDifference(item: string, open: boolean) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.lessons.difference.queryOptions({ input: { item } }),
    enabled: open,
    meta: { ownErrorState: true },
  });
}

type ChangedLine = { is: "same" | "added" | "removed"; text: string };
export type DifferencePart = { kind: "line"; line: ChangedLine } | { kind: "same"; count: number };

/** The changed lines with `around` unchanged ones beside them, and a count for each longer gap. */
export function differenceParts(lines: readonly ChangedLine[], around = 2): DifferencePart[] {
  const near = lines.map((_, at) =>
    lines.slice(Math.max(0, at - around), at + around + 1).some((line) => line.is !== "same"),
  );
  const parts: DifferencePart[] = [];
  for (const [at, line] of lines.entries()) {
    const last = parts.at(-1);
    if (near[at]) parts.push({ kind: "line", line });
    else if (last?.kind === "same") last.count += 1;
    else parts.push({ kind: "same", count: 1 });
  }
  return parts;
}

/** Where a skill or a rule comes from, and the way to have its source read again. */
export function useTaught({
  of,
  enabled = true,
  mark,
  open,
}: {
  of: { botId: string; skill: string } | { rule: string };
  enabled?: boolean;
  mark: MarkMessage;
  open: (botId: string, topic: string | null) => void;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const refreshTopics = useRefreshTopics();
  const taught = useQuery({
    ...orpc.lessons.taught.queryOptions({ input: of }),
    enabled,
    // A page of its own shows the skill or the rule; without this it only misses its source.
    meta: { ownErrorState: true },
  });
  const again = useMutation({
    mutationFn: async ({ botId, lesson }: { botId: string; lesson: string }) => {
      const place = { botId, topic: (await client.topics.create({ botId })).id };
      await client.lessons.start({ ...place, from: { kind: "again", lesson } });
      await client.bots.send({
        ...place,
        text: t("lessons.message.again"),
        ...(await mark(place)),
      });
      return place;
    },
    onSuccess: ({ botId, topic }) => {
      void refreshTopics(botId);
      open(botId, topic);
    },
    onError: () => tell({ tone: "error", text: t("lessons.taught.againFailed") }),
  });
  return {
    taught: taught.data ?? null,
    again: () => {
      if (taught.data) again.mutate({ botId: taught.data.botId, lesson: taught.data.lesson });
    },
    starting: again.isPending,
  };
}

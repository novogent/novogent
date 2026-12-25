import type { AppRouterClient } from "@novogent/api/routers/index";
import {
  BACKUP_UPLOAD_CHUNK_BYTES,
  type BackupStatus,
  type RestoreEnd,
  type RestoreEvent,
  type RestoreProblem,
  type RestoreSource,
  type RestoreStage,
} from "@novogent/api/schemas/backups";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { fileSize } from "../chat/attachments.ts";
import { useApi } from "./api.ts";
import { useBackupDate } from "./backups.ts";

// Restoring a backup from an app, through the server's stop and start.

/** How a restore the sheet asked for began: it started, or it was refused before anything changed. */
export type RestoreAnswer = "started" | RestoreProblem;
/** Why the page no longer follows a restore that stopped the server. */
type Away = "restarting" | "signIn" | "notBack";

/** The ends a restore reaches before it backs anything up or stops anything: the sheet shows them. */
const REFUSALS: ReadonlySet<RestoreProblem> = new Set([
  "notInstalled",
  "noService",
  "busy",
  "updating",
  "noFile",
  "fetch",
  "wrongKey",
  "notABackup",
  "otherVersion",
  "otherAccess",
]);

/** How long the page waits between its looks at a server the restore stopped. */
const RECONNECT_MS = 1_500;
/**
 * How often it looks, 15 minutes of looking: a large company's files take minutes to put back.
 * Looks are counted, not time, so a phone put away meanwhile still asks once it is back.
 */
const RETURN_TRIES = 600;

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), done()), { once: true });
  });

/**
 * Starts a restore, or follows the one running, through the server's stop and start: the stream
 * ends or breaks when the restore stops Novogent, and the page reads how it ended once the server
 * answers again. A restore that replaced the accounts signs the person out, which `away` says.
 */
function useRestoreRun() {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const [stage, setStage] = useState<RestoreStage | null>(null);
  const [away, setAway] = useState<Away | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(
    async (
      request: { source: RestoreSource; key: string } | null,
      settle: (answer: RestoreAnswer) => void,
    ) => {
      if (controller.current) return settle("busy");
      const own = new AbortController();
      controller.current = own;
      const signal = own.signal;
      setAway(null);
      const before =
        queryClient.getQueryData(orpc.backups.status.queryKey())?.restore?.last?.at ?? null;
      let started = request === null;
      let seen = false;
      const begin = () => {
        if (!started) settle("started");
        started = true;
      };
      const read = async (stream: AsyncIterable<RestoreEvent>): Promise<RestoreEnd | null> => {
        for await (const event of stream) {
          if (event.type === "ended") return event.end;
          seen = true;
          if (event.type === "started") begin();
          else {
            setStage(event.step);
            if (event.step !== "fetching" && event.step !== "opening") begin();
          }
        }
        return null;
      };

      let end: RestoreEnd | null = null;
      let refused: RestoreProblem | null = null;
      let left: Away | null = null;
      try {
        end = await read(
          request
            ? await client.backups.restore(request, { signal })
            : await client.backups.followRestore(undefined, { signal }),
        );
      } catch (error) {
        if (error instanceof ORPCError && error.code === "WRONG_KEY") refused = "wrongKey";
        // Nothing came back at all: the server never took the request.
        else if (!seen && !started) refused = "failed";
      }
      let tries = RETURN_TRIES;
      while (!end && !refused && !signal.aborted) {
        if (tries === 0) {
          left = "notBack";
          break;
        }
        tries -= 1;
        await pause(RECONNECT_MS, signal);
        try {
          const now = await client.backups.status(undefined, { signal });
          if (now.restore?.running) {
            setAway(null);
            end = await read(await client.backups.followRestore(undefined, { signal }));
          } else if (now.restore?.last && now.restore.last.at !== before) end = now.restore.last;
          else break;
        } catch (error) {
          if (error instanceof ORPCError && error.code === "UNAUTHORIZED") {
            left = "signIn";
            break;
          }
          // The server is down, which a restore that reached its stop does to it.
          begin();
          setAway("restarting");
        }
      }
      controller.current = null;
      if (signal.aborted) return;
      setStage(null);
      if (refused) settle(refused);
      else if (end?.outcome === "failed" && REFUSALS.has(end.problem) && !started)
        settle(end.problem);
      else if (!end && !left && !started) settle("failed");
      else begin();
      setAway(left);
      // A restore that touched the data changed what every page shows.
      const everything = end?.outcome === "done" || (end?.outcome === "failed" && end.changed);
      await queryClient.invalidateQueries(
        everything ? undefined : { queryKey: orpc.backups.status.key() },
      );
    },
    [client, orpc, queryClient],
  );

  const start = useCallback(
    (source: RestoreSource, key: string, onStarted?: () => void) =>
      new Promise<RestoreAnswer>((settle) => void run({ source, key }, settle)).then((answer) => {
        if (answer === "started") onStarted?.();
        return answer;
      }),
    [run],
  );
  const follow = useCallback(() => void run(null, () => {}), [run]);

  return { stage, away, start, follow };
}

/** Restoring as the backups page shows it: the one running, its end, and the sheet's `start`. */
export function useRestore(status: BackupStatus) {
  const restore = useRestoreRun();
  const state = status.restore;
  const running = state?.running ?? null;
  const { follow } = restore;
  // A restore a Bot or another screen started is followed here too.
  useEffect(() => {
    if (running) follow();
  }, [running, follow]);
  const stage = restore.stage ?? running;
  return {
    way: state?.way ?? null,
    stage,
    /** The stage of a restore this screen follows itself, for the sheet that asked for it. */
    asked: restore.stage,
    away: restore.away,
    start: restore.start,
    /** Looks once more at a server that had not come back. */
    again: follow,
    last: state?.last ?? null,
    /** The last end to tell of, once nothing runs. */
    ended: stage || restore.away ? null : (state?.last ?? null),
  };
}

/** How the last restore ended in words; null for a refusal, which the sheet showed. */
export function useRestoreEnd(end: RestoreEnd) {
  const { t } = useTranslation();
  const date = useBackupDate();
  if (end.outcome === "done")
    return {
      done: true,
      lines: [
        t("settings.backups.restore.done", { date: date(end.backupAt) }),
        t("settings.backups.restore.undo", { backup: end.undo }),
        ...(end.workspaceAside
          ? [t("settings.backups.restore.workspaceAside", { folder: end.workspaceAside })]
          : []),
        ...(end.memory === "failed" ? [t("settings.backups.restore.memoryFailed")] : []),
        ...(end.hermesNote ? [t("settings.backups.restore.hermesNote")] : []),
      ],
      /** A tool's own words, technical and English, folded away. */
      says: end.hermesNote,
    };
  if (REFUSALS.has(end.problem)) return null;
  return {
    done: false,
    lines: [
      t(`settings.backups.restore.problems.${end.problem}`),
      ...(end.backupProblem ? [t(`settings.backups.problems.${end.backupProblem}`)] : []),
      ...(end.changed && end.undo
        ? [t("settings.backups.restore.changedUndo", { backup: end.undo })]
        : []),
    ],
    says: end.detail,
  };
}

/** Sends a backup file to the server in chunks, in order; resolves to the id a restore takes. */
async function sendBackup(
  client: AppRouterClient,
  file: File,
  signal: AbortSignal,
  onProgress: (sent: number) => void,
): Promise<string> {
  let id: string | undefined;
  try {
    ({ id } = await client.backups.upload.start({ size: file.size }, { signal }));
    for (let offset = 0; offset < file.size;) {
      signal.throwIfAborted();
      const part = file.slice(offset, offset + BACKUP_UPLOAD_CHUNK_BYTES);
      // A slice that is a file already goes as it is: the phone's is one it reads from storage.
      const bytes = part instanceof File ? part : new File([part], "chunk");
      offset = (await client.backups.upload.chunk({ id, offset, bytes }, { signal })).offset;
      onProgress(offset);
    }
    await client.backups.upload.finish({ id }, { signal });
    return id;
  } catch (error) {
    if (id) void client.backups.upload.cancel({ id }).catch(() => {});
    throw error;
  }
}

const UPLOADED = "upload";

/**
 * The restore sheet's form: which backup, its recovery key, and what the server said no to. It has
 * to unmount as the sheet closes, which stops an upload on its way and drops one no restore took.
 */
export function useRestoreForm({
  client,
  onStart,
  hold,
}: {
  /** The workspace's client as it sends this app's files. */
  client: AppRouterClient;
  onStart: (source: RestoreSource, key: string) => Promise<RestoreAnswer>;
  /** Keeps the app from closing under an upload; the returned function lets it go. */
  hold?: () => () => void;
}) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const date = useBackupDate();
  const listed = useQuery({
    ...orpc.backups.restorable.queryOptions(),
    staleTime: 0,
    meta: { ownErrorState: true },
  });
  const [choice, setChoice] = useState<string | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<RestoreProblem | null>(null);
  const [uploaded, setUploaded] = useState<{ id: string; name: string } | null>(null);
  const [sending, setSending] = useState<{ name: string; sent: number; size: number } | null>(null);
  const [uploadFailed, setUploadFailed] = useState<"stopped" | "noRoom" | null>(null);
  const upload = useRef<AbortController | null>(null);
  const kept = useRef<{ id: string | null; started: boolean }>({ id: null, started: false });
  const drop = useRef((id: string) => void client.backups.upload.cancel({ id }).catch(() => {}));
  useEffect(
    () => () => {
      upload.current?.abort();
      const { id, started } = kept.current;
      if (id && !started) drop.current(id);
    },
    [],
  );

  const backups = listed.data?.backups ?? [];
  const options = [
    ...(uploaded
      ? [
          {
            value: UPLOADED,
            label: t("settings.backups.restore.sheet.uploaded", { name: uploaded.name }),
            disabled: false,
          },
        ]
      : []),
    ...backups.map((backup) => ({
      value: `${backup.place}:${backup.name}`,
      label: date(backup.at),
      disabled: backup.complete === false,
      detail: [
        ...(backup.complete === false ? [t("settings.backups.kept.incomplete")] : []),
        ...(backup.complete === null ? [t("settings.backups.restore.sheet.unverified")] : []),
        t(`settings.backups.restore.sheet.places.${backup.place}`),
        ...(backup.size === null ? [] : [fileSize(backup.size, i18n.language)]),
        ...(backup.beforeRestore ? [t("settings.backups.kept.beforeRestore")] : []),
      ].join(" · "),
    })),
  ];
  const picked = backups.find((backup) => `${backup.place}:${backup.name}` === choice);
  const source: RestoreSource | null =
    choice === UPLOADED && uploaded
      ? { place: "upload", id: uploaded.id }
      : picked && picked.complete !== false && listed.isSuccess && !listed.isFetching
        ? { place: picked.place, name: picked.name }
        : null;

  const send = async (file: File) => {
    const own = new AbortController();
    upload.current = own;
    setUploadFailed(null);
    setSending({ name: file.name, sent: 0, size: file.size });
    const release = hold?.();
    try {
      const id = await sendBackup(client, file, own.signal, (sent) =>
        setSending({ name: file.name, sent, size: file.size }),
      );
      kept.current.id = id;
      setUploaded({ id, name: file.name });
      setChoice(UPLOADED);
      setRefusal(null);
    } catch (error) {
      const noRoom = error instanceof ORPCError && error.code === "INSUFFICIENT_STORAGE";
      if (!own.signal.aborted) setUploadFailed(noRoom ? "noRoom" : "stopped");
    }
    release?.();
    if (upload.current === own) upload.current = null;
    if (!own.signal.aborted) setSending(null);
  };

  const submit = async () => {
    if (!source || !key.trim() || busy) return;
    setBusy(true);
    setRefusal(null);
    kept.current.started = true;
    const answer = await onStart(source, key);
    if (answer === "started") return;
    kept.current.started = false;
    setBusy(false);
    setRefusal(answer);
  };

  return {
    options,
    choice,
    choose: (value: string) => {
      setChoice(value);
      setRefusal(null);
    },
    /** What stands under the list: it could not be read, or nothing is in it. */
    listNote: listed.isError
      ? t("settings.backups.restore.sheet.loadFailed")
      : listed.isSuccess && options.length === 0
        ? t("settings.backups.restore.sheet.none")
        : undefined,
    incomplete:
      picked?.complete === false ||
      (!choice && backups.some((backup) => backup.complete === false)),
    /** The chosen file was not verified yet; the key does that before anything changes. */
    unverified: choice === UPLOADED || picked?.complete === null,
    unread: listed.data?.unread ?? [],
    key,
    setKey: (value: string) => {
      setKey(value);
      setRefusal(null);
    },
    keyProblem: refusal === "wrongKey" ? t("settings.backups.restore.problems.wrongKey") : null,
    problem:
      refusal && refusal !== "wrongKey" ? t(`settings.backups.restore.problems.${refusal}`) : null,
    busy,
    send: (file: File) => void send(file),
    /** The upload on its way, in words; null while none is. */
    uploading: sending
      ? t("settings.backups.restore.sheet.uploading", {
          name: sending.name,
          percent: new Intl.NumberFormat(i18n.language, { style: "percent" }).format(
            sending.size ? sending.sent / sending.size : 0,
          ),
        })
      : null,
    cancelUpload: () => {
      upload.current?.abort();
      setSending(null);
    },
    uploadProblem: uploadFailed
      ? t(
          uploadFailed === "noRoom"
            ? "settings.backups.restore.sheet.uploadNoRoom"
            : "settings.backups.restore.sheet.uploadFailed",
        )
      : null,
    canSubmit: source !== null && key.trim() !== "" && sending === null,
    submit: () => void submit(),
  };
}

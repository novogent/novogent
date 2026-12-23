import {
  BACKUP_UPLOAD_CHUNK_BYTES,
  type BackupStatus,
  type RestoreEnd,
  type RestoreEvent,
  type RestoreProblem,
  type RestoreSource,
  type RestoreStage,
} from "@novogent/api/schemas/backups";
import { dateFormat, fileSize } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field } from "@novogent/ui/components/field";
import { Select, type SelectOption } from "@novogent/ui/components/select";
import { Spinner } from "@novogent/ui/components/spinner";
import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, History, TriangleAlert, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ButtonRow, ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { Notice } from "@/components/states";
import { holdPage } from "@/lib/page-hold";
import { client, orpc } from "@/utils/orpc";

import { TextInput } from "./places";

/** How a restore the sheet asked for began: it started, or it was refused before anything changed. */
type Answer = "started" | RestoreProblem;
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
]);

/** How long the page waits between its looks at a server the restore stopped. */
const RECONNECT_MS = 1_500;
/** How long it keeps looking: a large company's files take minutes to put back. */
const RETURN_WAIT_MS = 15 * 60_000;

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
function useRestore() {
  const queryClient = useQueryClient();
  const [stage, setStage] = useState<RestoreStage | null>(null);
  const [away, setAway] = useState<Away | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(
    async (
      request: { source: RestoreSource; key: string } | null,
      settle: (answer: Answer) => void,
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
      const deadline = Date.now() + RETURN_WAIT_MS;
      while (!end && !refused && !signal.aborted) {
        if (Date.now() > deadline) {
          left = "notBack";
          break;
        }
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
    [queryClient],
  );

  const start = useCallback(
    (source: RestoreSource, key: string) =>
      new Promise<Answer>((settle) => void run({ source, key }, settle)),
    [run],
  );
  const follow = useCallback(() => void run(null, () => {}), [run]);

  return { stage, away, start, follow };
}

/** A backup's or a restore's time as the page writes it, in the person's language. */
export function useDate() {
  const { i18n } = useTranslation();
  return (iso: string) =>
    dateFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

/** What a tool said in its own words, folded away: it is technical and English. */
function Said({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <details className="mt-2 text-footnote">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium text-ink-2 select-none hover:text-ink">
        {t("settings.backups.restore.hermesSays")}
      </summary>
      <pre className="pb-1 font-mono text-caption break-words whitespace-pre-wrap text-ink-2">
        {text}
      </pre>
    </details>
  );
}

/** How the last restore ended, with the backup that undoes it. */
function LastRestore({ end }: { end: RestoreEnd }) {
  const { t } = useTranslation();
  const date = useDate();
  if (end.outcome === "done")
    return (
      <Notice id="backup-restore-done" role="status" icon={<Check />}>
        <p>{t("settings.backups.restore.done", { date: date(end.backupAt) })}</p>
        <p className="mt-1 text-ink-2">
          {t("settings.backups.restore.undo", { backup: end.undo })}
        </p>
        {end.workspaceAside ? (
          <p className="mt-1 text-ink-2">
            {t("settings.backups.restore.workspaceAside", { folder: end.workspaceAside })}
          </p>
        ) : null}
        {end.memory === "failed" ? (
          <p className="mt-1">{t("settings.backups.restore.memoryFailed")}</p>
        ) : null}
        {end.hermesNote ? (
          <>
            <p className="mt-1 text-ink-2">{t("settings.backups.restore.hermesNote")}</p>
            <Said text={end.hermesNote} />
          </>
        ) : null}
      </Notice>
    );
  if (REFUSALS.has(end.problem)) return null;
  return (
    <Notice id="backup-restore-failed" tone="danger" icon={<CircleAlert />}>
      <p>{t(`settings.backups.restore.problems.${end.problem}`)}</p>
      {end.backupProblem ? (
        <p className="mt-1">{t(`settings.backups.problems.${end.backupProblem}`)}</p>
      ) : null}
      {end.changed && end.undo ? (
        <p className="mt-1">{t("settings.backups.restore.changedUndo", { backup: end.undo })}</p>
      ) : null}
      {end.detail ? <Said text={end.detail} /> : null}
    </Notice>
  );
}

/**
 * Restoring a backup from the app: the owner picks one the installation lists or uploads a file,
 * gives the recovery key, and follows the restore through Novogent's stop and start. Where no
 * service starts the server again, it says how to restore on the server's computer instead.
 */
export function Restore({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const date = useDate();
  const restore = useRestore();
  const [open, setOpen] = useState(false);
  const state = status.restore;
  const running = state?.running ?? null;
  const { follow } = restore;
  // A restore a Bot or another page started is followed here too.
  useEffect(() => {
    if (running) follow();
  }, [running, follow]);

  if (!state) return null;
  const stage = restore.stage ?? running;
  const last = state.last;

  return (
    <>
      <ListGroup
        title={t("settings.backups.restore.title")}
        footer={
          <>
            {t("settings.backups.restore.footer")}
            <span className="mt-1 block">{t("settings.backups.restore.pairing")}</span>
          </>
        }
      >
        {stage ? (
          <Row
            id="backup-restore-running"
            icon={<Spinner />}
            title={<span role="status">{t(`settings.backups.restore.stages.${stage}`)}</span>}
            wrap
          />
        ) : state.way === "noService" ? (
          <NoteRow title={t("settings.backups.restore.noService.title")}>
            <span id="backup-restore-no-service">
              {t("settings.backups.restore.noService.body")}
            </span>
          </NoteRow>
        ) : (
          <ButtonRow
            id="backup-restore"
            icon={
              <Tile>
                <History />
              </Tile>
            }
            title={t("settings.backups.restore.start")}
            subtitle={t("settings.backups.restore.startHint")}
            chevron
            onClick={() => setOpen(true)}
          />
        )}
        {last?.outcome === "done" ? (
          <Row title={t("settings.backups.restore.last")} detail={date(last.at)} />
        ) : null}
      </ListGroup>
      {restore.away === "restarting" ? (
        <Notice role="status">{t("settings.backups.restore.restarting")}</Notice>
      ) : restore.away === "signIn" ? (
        <Notice
          id="backup-restore-sign-in"
          tone="warning"
          icon={<TriangleAlert />}
          action={
            <Button size="sm" onClick={() => window.location.reload()}>
              {t("settings.backups.restore.signInAction")}
            </Button>
          }
        >
          {t("settings.backups.restore.signIn")}
        </Notice>
      ) : restore.away === "notBack" ? (
        <Notice tone="danger" icon={<CircleAlert />}>
          {t("settings.backups.restore.notBack")}
        </Notice>
      ) : null}
      {last && !stage && !restore.away ? <LastRestore end={last} /> : null}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t("settings.backups.restore.sheet.title")}
        description={t("settings.backups.restore.sheet.description")}
      >
        <RestoreForm
          stage={restore.stage}
          onStart={async (source, key) => {
            const answer = await restore.start(source, key);
            if (answer === "started") setOpen(false);
            return answer;
          }}
        />
      </Sheet>
    </>
  );
}

/** Sends a backup file to the server in chunks, in order; resolves to the id a restore takes. */
async function sendBackup(
  file: File,
  signal: AbortSignal,
  onProgress: (sent: number) => void,
): Promise<string> {
  const release = holdPage();
  let id: string | undefined;
  try {
    ({ id } = await client.backups.upload.start({ size: file.size }, { signal }));
    for (let offset = 0; offset < file.size;) {
      const bytes = new File([file.slice(offset, offset + BACKUP_UPLOAD_CHUNK_BYTES)], "chunk");
      offset = (await client.backups.upload.chunk({ id, offset, bytes }, { signal })).offset;
      onProgress(offset);
    }
    await client.backups.upload.finish({ id }, { signal });
    return id;
  } catch (error) {
    if (id) void client.backups.upload.cancel({ id }).catch(() => {});
    throw error;
  } finally {
    release();
  }
}

const UPLOADED = "upload";

/** The sheet's form: which backup, its recovery key, and what the restore replaces. */
function RestoreForm({
  stage,
  onStart,
}: {
  stage: RestoreStage | null;
  onStart: (source: RestoreSource, key: string) => Promise<Answer>;
}) {
  const { t, i18n } = useTranslation();
  const date = useDate();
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
  const picker = useRef<HTMLInputElement>(null);
  const upload = useRef<AbortController | null>(null);
  const kept = useRef<{ id: string | null; started: boolean }>({ id: null, started: false });
  // Leaving the sheet stops an upload on its way and drops one no restore took.
  useEffect(
    () => () => {
      upload.current?.abort();
      const { id, started } = kept.current;
      if (id && !started) void client.backups.upload.cancel({ id }).catch(() => {});
    },
    [],
  );

  const backups = listed.data?.backups ?? [];
  const options: SelectOption<string>[] = [
    ...(uploaded
      ? [
          {
            value: UPLOADED,
            label: t("settings.backups.restore.sheet.uploaded", { name: uploaded.name }),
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
    try {
      const id = await sendBackup(file, own.signal, (sent) =>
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
    upload.current = null;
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

  const percent = sending
    ? new Intl.NumberFormat(i18n.language, { style: "percent" }).format(
        sending.size ? sending.sent / sending.size : 0,
      )
    : "";

  return (
    <form
      id="backup-restore-form"
      className="space-y-5 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="space-y-2">
        <Field
          label={t("settings.backups.restore.sheet.backup")}
          hint={
            listed.isError
              ? t("settings.backups.restore.sheet.loadFailed")
              : listed.isSuccess && options.length === 0
                ? t("settings.backups.restore.sheet.none")
                : undefined
          }
        >
          {({ id, describedBy }) => (
            <Select
              id={id}
              data-action="restore-backup"
              options={options}
              value={choice}
              onValueChange={(value) => {
                setChoice(value);
                setRefusal(null);
              }}
              placeholder={t("settings.backups.restore.sheet.choose")}
              disabled={busy || options.length === 0}
              aria-describedby={describedBy}
            />
          )}
        </Field>
        {picked?.complete === false ||
        (!choice && backups.some((backup) => backup.complete === false)) ? (
          <p className="text-footnote text-pretty text-ink-2">
            {t("settings.backups.restore.sheet.incomplete")}
          </p>
        ) : null}
        {choice === UPLOADED || picked?.complete === null ? (
          <Notice role="status">{t("settings.backups.restore.sheet.checkOnOpen")}</Notice>
        ) : null}
        {listed.data?.unread.map((place) => (
          <p key={place} className="text-footnote text-pretty text-ink-2">
            {t(`settings.backups.restore.sheet.unread.${place}`)}
          </p>
        ))}
        <input
          ref={picker}
          type="file"
          accept=".age"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void send(file);
          }}
        />
        {sending ? (
          <div className="flex items-center gap-3">
            <p role="status" className="min-w-0 flex-1 text-footnote text-pretty text-ink-2">
              {t("settings.backups.restore.sheet.uploading", { name: sending.name, percent })}
            </p>
            <Button
              size="sm"
              variant="quiet"
              onClick={() => {
                upload.current?.abort();
                setSending(null);
              }}
            >
              {t("settings.backups.restore.sheet.cancelUpload")}
            </Button>
          </div>
        ) : (
          <Button
            id="backup-restore-upload"
            icon={<Upload aria-hidden />}
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            {t("settings.backups.restore.sheet.upload")}
          </Button>
        )}
        {uploadFailed ? (
          <p role="alert" className="text-footnote text-danger">
            {t(
              uploadFailed === "noRoom"
                ? "settings.backups.restore.sheet.uploadNoRoom"
                : "settings.backups.restore.sheet.uploadFailed",
            )}
          </p>
        ) : null}
      </div>
      <TextInput
        label={t("settings.backups.restore.sheet.key")}
        hint={t("settings.backups.restore.sheet.keyHint")}
        error={refusal === "wrongKey" ? t("settings.backups.restore.problems.wrongKey") : null}
        name="recovery-key"
        type="password"
        value={key}
        disabled={busy}
        onChange={(event) => {
          setKey(event.target.value);
          setRefusal(null);
        }}
      />
      <Notice tone="warning" icon={<TriangleAlert />}>
        <p>{t("settings.backups.restore.sheet.warning")}</p>
        <p className="mt-1">{t("settings.backups.restore.pairing")}</p>
      </Notice>
      {refusal && refusal !== "wrongKey" ? (
        <Notice tone="danger" icon={<CircleAlert />}>
          {t(`settings.backups.restore.problems.${refusal}`)}
        </Notice>
      ) : null}
      {busy && stage ? (
        <p role="status" className="text-footnote text-ink-2">
          {t(`settings.backups.restore.stages.${stage}`)}
        </p>
      ) : null}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="w-full"
        busy={busy}
        disabled={!source || !key.trim() || sending !== null}
      >
        {t("settings.backups.restore.sheet.run")}
      </Button>
    </form>
  );
}

import type {
  Checkpoint,
  CheckpointDiff,
  FileRestore,
  RestoreResult,
} from "@novogent/api/schemas/checkpoints";
import { messageClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, RotateCcw } from "lucide-react";
import { createContext, useContext, useId, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

/** What a chat knows about its file snapshots, for the change cards in its replies. */
export interface Snapshots {
  botId: string;
  topic: string | null;
  /** Whether the chat's session takes snapshots; null until Hermes answered. */
  enabled: boolean | null;
  /** The snapshot each finished reply's changes go back to, by the reply's entry id. */
  byReply: ReadonlyMap<string, Checkpoint>;
  /** A reply is being written, so every file cannot be restored yet. */
  running: boolean;
}

export const SnapshotsContext = createContext<Snapshots | null>(null);

/** The query keys a restore changes: the chat's snapshots and its restores. */
export const snapshotKeys = () => [orpc.checkpoints.list.key(), orpc.checkpoints.restores.key()];

/**
 * Under a reply's change card: the way to read and restore its changes, or why they cannot be
 * restored from here. `bare`, under a reply without a card, it shows only when a snapshot holds
 * the files as they were before the reply.
 */
export function ChangeRestore({ replyId, bare = false }: { replyId: string; bare?: boolean }) {
  const { t } = useTranslation();
  const snapshots = useContext(SnapshotsContext);
  const [open, setOpen] = useState(false);
  if (!snapshots || snapshots.enabled === null) return null;
  const checkpoint = snapshots.byReply.get(replyId);
  if (!snapshots.enabled || !checkpoint)
    return bare ? null : (
      <p data-restore="unavailable" className="mt-3 text-footnote text-pretty text-ink-2">
        {t(snapshots.enabled ? "chat.restore.notKept" : "chat.restore.off")}
      </p>
    );
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        className={bare ? "self-start" : "mt-3"}
        data-restore="open"
        onClick={() => setOpen(true)}
      >
        <History aria-hidden />
        {t(bare ? "chat.restore.reviewReply" : "chat.restore.review")}
      </Button>
      <RestoreSheet
        open={open}
        onOpenChange={setOpen}
        snapshots={snapshots}
        checkpoint={checkpoint}
      />
    </>
  );
}

type Refusal = Extract<RestoreResult, { ok: false }>;

/** How a snapshot differs from the files now, file by file, with a restore for each and for all. */
function RestoreSheet({
  open,
  onOpenChange,
  snapshots,
  checkpoint,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  snapshots: Snapshots;
  checkpoint: Checkpoint;
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const chat = { botId: snapshots.botId, topic: snapshots.topic };
  const diff = useQuery({
    ...orpc.checkpoints.diff.queryOptions({ input: { ...chat, checkpoint: checkpoint.id } }),
    enabled: open,
    meta: { ownErrorState: true },
  });
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const restore = useMutation(
    orpc.checkpoints.restore.mutationOptions({
      onSettled: () =>
        Promise.all(snapshotKeys().map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
    }),
  );
  const run = async (file?: string) => {
    if (!diff.data?.ok || !diff.data.version) return;
    const version = diff.data.version;
    setRefusal(null);
    const result = await restore
      .mutateAsync({ ...chat, version, checkpoint: checkpoint.id, ...(file ? { file } : {}) })
      .catch(() => null);
    if (!result) {
      setRefusal({ ok: false, reason: "refused", detail: null });
      return;
    }
    if (!result.ok) {
      setRefusal(result);
      if (result.reason === "stale") await diff.refetch();
      return;
    }
    toast.success(
      file ? t("chat.restore.restoredFile", { file }) : t("chat.restore.restored"),
      result.kept.length
        ? { description: t("chat.restore.kept", { count: result.kept.length }) }
        : {},
    );
    onOpenChange(false);
  };
  const files = diff.data?.ok ? diff.data.files : [];
  const unsafe = diff.data?.ok && !diff.data.version;
  const gone = diff.data?.ok === false || refusal?.reason === "gone";
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="wide"
      title={t("chat.restore.title", { time: messageClock(checkpoint.at, i18n.language) })}
      description={t("chat.restore.description")}
      footer={
        files.length > 0 && !gone ? (
          <div className="flex flex-col gap-2">
            <Button
              variant="primary"
              size="lg"
              data-restore="all"
              disabled={unsafe || snapshots.running || restore.isPending}
              busy={restore.isPending && restore.variables?.file === undefined}
              onClick={() => void run()}
            >
              <RotateCcw aria-hidden />
              {t("chat.restore.all")}
            </Button>
            <p className="text-footnote text-pretty text-ink-2">
              {t(snapshots.running ? "chat.restore.busy" : "chat.restore.allNote")}
            </p>
          </div>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4" aria-busy={diff.isPending || undefined}>
        {refusal ? <RefusalNotice refusal={refusal} /> : null}
        {diff.isPending ? (
          <ListSkeleton label={t("chat.restore.loading")} rows={3} />
        ) : diff.isError ? (
          <LoadError message={t("chat.restore.failed")} onRetry={() => void diff.refetch()} />
        ) : gone ? (
          refusal?.reason === "gone" ? null : (
            <Notice>{t("chat.restore.gone")}</Notice>
          )
        ) : files.length === 0 ? (
          <Notice>{t("chat.restore.none")}</Notice>
        ) : (
          <>
            {files.map((file) => (
              <FileDifference
                key={file.path}
                file={file}
                busy={restore.isPending && restore.variables?.file === file.path}
                disabled={unsafe || restore.isPending}
                onRestore={() => void run(file.path)}
              />
            ))}
            {unsafe ? (
              <p className="text-footnote text-pretty text-ink-2">{t("chat.restore.unsafe")}</p>
            ) : null}
          </>
        )}
      </div>
    </Sheet>
  );
}

function RefusalNotice({ refusal }: { refusal: Refusal }) {
  const { t } = useTranslation();
  if (refusal.reason === "refused")
    return (
      <Notice tone="danger" data-restore-refused={refusal.reason}>
        {refusal.detail ? (
          <>
            {t("chat.restore.refused")}{" "}
            <span lang="en" className="break-words">
              {refusal.detail}
            </span>
          </>
        ) : (
          t("chat.restore.failed")
        )}
      </Notice>
    );
  return (
    <Notice tone="danger" data-restore-refused={refusal.reason}>
      {t(`chat.restore.${refusal.reason}`)}
    </Notice>
  );
}

type DiffFile = Extract<CheckpointDiff, { ok: true }>["files"][number];

const LINE_STYLE = {
  add: "bg-success-soft",
  remove: "bg-danger-soft",
  same: "",
  hunk: "text-ink-2",
} as const;
const LINE_MARK = { add: "+", remove: "−", same: " ", hunk: "" } as const;

/** One file's difference from the snapshot, with its restore. */
function FileDifference({
  file,
  busy,
  disabled,
  onRestore,
}: {
  file: DiffFile;
  busy: boolean;
  disabled: boolean;
  onRestore: () => void;
}) {
  const { t } = useTranslation();
  const named = useId();
  const cut = file.path.lastIndexOf("/");
  return (
    <section
      data-restore-file={file.path}
      aria-label={file.path}
      className="overflow-hidden rounded-xl ring-[0.5px] ring-line-strong ring-inset"
    >
      <div className="flex items-center gap-3 bg-fill-1 py-1.5 pe-1.5 ps-3">
        <p
          id={named}
          dir="ltr"
          title={file.path}
          className="min-w-0 flex-1 truncate text-start text-subhead"
        >
          {file.path.slice(cut + 1)}
          {cut > 0 ? <span className="text-ink-2"> {file.path.slice(0, cut)}</span> : null}
        </p>
        <span className="shrink-0 text-footnote text-ink-2 tabular-nums">
          <span aria-hidden>
            {t("chat.changes.lines", { added: file.added, removed: file.removed })}
          </span>
          <span className="sr-only">
            {t("chat.changes.linesSpoken", { added: file.added, removed: file.removed })}
          </span>
        </span>
        {file.created ? null : (
          <Button
            size="sm"
            variant="quiet"
            busy={busy}
            disabled={disabled}
            aria-describedby={named}
            onClick={onRestore}
          >
            {t("chat.restore.file")}
          </Button>
        )}
      </div>
      {file.lines.length > 0 ? (
        <pre
          dir="ltr"
          className="overflow-x-auto py-1 font-mono text-footnote leading-[1.6] whitespace-pre"
        >
          {file.lines.map((line, index) => (
            <span key={index} className={cn("block px-3", LINE_STYLE[line.kind])}>
              {line.kind === "add" || line.kind === "remove" ? (
                <span className="sr-only">
                  {t(line.kind === "add" ? "chat.restore.added" : "chat.restore.removed")}:{" "}
                </span>
              ) : null}
              <span aria-hidden className="inline-block w-3 select-none text-ink-2">
                {LINE_MARK[line.kind]}
              </span>
              {line.text}
            </span>
          ))}
        </pre>
      ) : null}
    </section>
  );
}

/** The chat's record of a restore, for everyone who opens it. */
export function RestoreLine({ restore }: { restore: FileRestore }) {
  const { t, i18n } = useTranslation();
  const name = restore.by ?? t("chat.restore.someone");
  const time = messageClock(restore.checkpointAt, i18n.language);
  return (
    <p data-restore-line className="flex justify-center px-3 text-center text-footnote text-ink-2">
      <span className="flex max-w-full min-w-0 items-center gap-2">
        <RotateCcw aria-hidden className="size-3.5 flex-none" />
        <span className="min-w-0 text-pretty">
          {restore.file
            ? t("chat.restore.lineFile", { name, file: restore.file, time })
            : t("chat.restore.line", { name, time })}
        </span>
      </span>
    </p>
  );
}

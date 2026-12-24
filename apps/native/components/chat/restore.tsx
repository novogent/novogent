import type { Checkpoint, CheckpointDiff, FileRestore } from "@novogent/api/schemas/checkpoints";
import { messageClock } from "@novogent/core";
import {
  type RestoreRefusal,
  type Snapshots,
  SnapshotsContext,
  useApi,
  useSnapshotRestore,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { CircleAlert, History, Info, RotateCcw } from "lucide-react-native";
import { useContext, useState } from "react";
import { ScrollView, View } from "react-native";

import { MONO } from "./markdown";
import { SpokenOnly } from "./spoken";

export { SnapshotsContext, type Snapshots };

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
      <Text size="footnote" tone="ink-2" className="mt-3">
        {t(snapshots.enabled ? "chat.restore.notKept" : "chat.restore.off")}
      </Text>
    );
  return (
    <View className={`self-start ${bare ? "" : "mt-3"}`}>
      <Button testID="restore-open" size="sm" icon={History} onPress={() => setOpen(true)}>
        {t(bare ? "chat.restore.reviewReply" : "chat.restore.review")}
      </Button>
      <RestoreSheet
        open={open}
        onOpenChange={setOpen}
        snapshots={snapshots}
        checkpoint={checkpoint}
      />
    </View>
  );
}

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
  const { tell } = useApi();
  const {
    diff,
    files,
    unsafe,
    gone,
    refusal,
    run: restore,
    pending,
    restoring,
  } = useSnapshotRestore(snapshots, checkpoint, open);
  const run = async (file?: string) => {
    const done = await restore(file);
    if (!done) return;
    const words = file ? t("chat.restore.restoredFile", { file }) : t("chat.restore.restored");
    tell({
      tone: "success",
      text: done.kept ? `${words} ${t("chat.restore.kept", { count: done.kept })}` : words,
    });
    onOpenChange(false);
  };
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={t("chat.restore.title", { time: messageClock(checkpoint.at, i18n.language) })}
      footer={
        files.length > 0 && !gone ? (
          <View className="gap-2">
            <Button
              testID="restore-all"
              variant="primary"
              size="lg"
              icon={RotateCcw}
              disabled={unsafe || snapshots.running || pending}
              busy={restoring === null}
              onPress={() => void run()}
            >
              {t("chat.restore.all")}
            </Button>
            <Text size="footnote" tone="ink-2">
              {t(snapshots.running ? "chat.restore.busy" : "chat.restore.allNote")}
            </Text>
          </View>
        ) : undefined
      }
    >
      <View className="gap-4 px-5">
        <Text size="subhead" tone="ink-2">
          {t("chat.restore.description")}
        </Text>
        {refusal ? <RefusalNotice refusal={refusal} /> : null}
        {diff.isPending ? (
          <ListSkeleton />
        ) : diff.isError ? (
          <LoadError message={t("chat.restore.failed")} onRetry={() => void diff.refetch()} />
        ) : gone ? (
          refusal?.reason === "gone" ? null : (
            <Notice icon={Info}>{t("chat.restore.gone")}</Notice>
          )
        ) : files.length === 0 ? (
          <Notice icon={Info}>{t("chat.restore.none")}</Notice>
        ) : (
          <>
            {files.map((file) => (
              <FileDifference
                key={file.path}
                file={file}
                busy={restoring === file.path}
                disabled={unsafe || pending}
                onRestore={() => void run(file.path)}
              />
            ))}
            {unsafe ? (
              <Text size="footnote" tone="ink-2">
                {t("chat.restore.unsafe")}
              </Text>
            ) : null}
          </>
        )}
      </View>
    </Sheet>
  );
}

function RefusalNotice({ refusal }: { refusal: RestoreRefusal }) {
  const { t } = useTranslation();
  return (
    <Notice tone="danger" icon={CircleAlert}>
      {refusal.reason !== "refused"
        ? t(`chat.restore.${refusal.reason}`)
        : refusal.detail
          ? `${t("chat.restore.refused")} ${refusal.detail}`
          : t("chat.restore.failed")}
    </Notice>
  );
}

type DiffFile = Extract<CheckpointDiff, { ok: true }>["files"][number];

const LINE_STYLE = {
  add: "bg-success-soft",
  remove: "bg-danger-soft",
  same: "",
  hunk: "opacity-70",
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
  const cut = file.path.lastIndexOf("/");
  const counts = { added: file.added, removed: file.removed };
  return (
    <View className="overflow-hidden rounded-xl border border-line-strong">
      <View className="flex-row items-center gap-2 bg-fill-1 py-1.5 ps-3 pe-1.5">
        <View className="flex-1">
          <Text size="subhead" numberOfLines={2}>
            {file.path.slice(cut + 1)}
          </Text>
          {cut > 0 ? (
            <Text size="caption" tone="ink-2" numberOfLines={1} ellipsizeMode="head">
              {file.path.slice(0, cut)}
            </Text>
          ) : null}
        </View>
        <Text
          size="footnote"
          tone="ink-2"
          accessibilityLabel={t("chat.changes.linesSpoken", counts)}
          className="tabular-nums"
        >
          {t("chat.changes.lines", counts)}
        </Text>
        {file.created ? null : (
          <Button
            size="sm"
            variant="quiet"
            busy={busy}
            disabled={disabled}
            accessibilityHint={file.path}
            onPress={onRestore}
          >
            {t("chat.restore.file")}
          </Button>
        )}
      </View>
      {file.lines.length > 0 ? (
        <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ minWidth: "100%" }}>
          <View className="grow py-1">
            {file.lines.map((line, index) => (
              <View key={index} className={`flex-row px-3 ${LINE_STYLE[line.kind]}`}>
                {line.kind === "add" || line.kind === "remove" ? (
                  <SpokenOnly>
                    {t(line.kind === "add" ? "chat.restore.added" : "chat.restore.removed")}
                  </SpokenOnly>
                ) : null}
                <Text size="footnote" tone="ink-2" style={MONO} accessible={false} className="w-3">
                  {LINE_MARK[line.kind]}
                </Text>
                <Text size="footnote" style={MONO}>
                  {line.text || " "}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

/** The chat's record of a restore, for everyone who opens it. */
export function RestoreLine({ restore }: { restore: FileRestore }) {
  const { t, i18n } = useTranslation();
  const name = restore.by ?? t("chat.restore.someone");
  const time = messageClock(restore.checkpointAt, i18n.language);
  return (
    <View className="flex-row items-center justify-center gap-2 px-3">
      <Icon icon={RotateCcw} size={14} tone="ink-2" />
      <Text size="footnote" tone="ink-2" className="shrink">
        {restore.file
          ? t("chat.restore.lineFile", { name, file: restore.file, time })
          : t("chat.restore.line", { name, time })}
      </Text>
    </View>
  );
}

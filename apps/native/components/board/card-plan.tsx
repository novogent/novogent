import type { CardView } from "@novogent/api/schemas/board";
import type { Bot } from "@novogent/api/schemas/bots";
import { dayKey, isImageType, wallClock } from "@novogent/core";
import {
  instantOf,
  type Moment,
  startable,
  tomorrowMorning,
  useApi,
  useCardFiles,
  useCardPriority,
  useMoveCard,
  useWaits,
  useWhen,
  waitableCards,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { SentFileView } from "@/components/files/sent-file";
import { outgoingFile, removeTemporary } from "@/lib/temporary-files";
import { LocalFile, useUploadClient } from "@/lib/upload";

import { PickFiles } from "./pick-files";
import { AddWait, MomentFields, PriorityChoice } from "./plan-fields";

/** How soon a task is started and when, each changed in place. */
export function Plan({ card }: { card: CardView }) {
  const { t } = useTranslation();
  const when = useWhen();
  const { priority, set } = useCardPriority(card);
  const { move, pending } = useMoveCard();
  const [editing, setEditing] = useState(false);
  const parked = card.status === "scheduled";
  return (
    <View className="gap-2.5">
      <PriorityChoice surface="ground" value={priority} onChange={set} />
      {startable(card) ? (
        <View className="flex-row flex-wrap items-center gap-2 rounded-2xl bg-elevated px-4 py-3">
          <View className="min-w-40 flex-1">
            <Text size="caption" tone="ink-2">
              {t("board.putOff.label")}
            </Text>
            <Text testID="card-until" size="subhead">
              {card.until
                ? t("board.putOff.until", { time: when.ahead(card.until) })
                : t(parked ? "board.putOff.waitsForMove" : "board.putOff.none")}
            </Text>
          </View>
          {parked ? (
            <Button
              testID="start-now"
              variant="quiet"
              size="sm"
              disabled={pending}
              onPress={() => move(card, "ready")}
            >
              {t("board.putOff.startNow")}
            </Button>
          ) : null}
          <Button
            testID="put-off-card"
            size="sm"
            disabled={pending}
            onPress={() => setEditing(true)}
          >
            {t(card.until ? "board.putOff.change" : "board.putOff.set")}
          </Button>
        </View>
      ) : null}
      {editing ? (
        <PutOffSheet
          until={card.until}
          onClose={() => setEditing(false)}
          onPick={(until) => {
            setEditing(false);
            move(card, "scheduled", { until });
          }}
        />
      ) : null}
    </View>
  );
}

function PutOffSheet({
  until,
  onClose,
  onPick,
}: {
  until: number | null;
  onClose: () => void;
  onPick: (until: number) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState<Moment>(() => {
    if (!until || until <= Date.now()) return tomorrowMorning();
    const { h, mi } = wallClock(until);
    return { day: dayKey(until), minutes: h * 60 + mi };
  });
  const [late, setLate] = useState(false);
  return (
    <Sheet
      open
      onClose={onClose}
      title={t("board.putOff.title")}
      footer={
        <Button
          testID="save-put-off"
          variant="primary"
          size="lg"
          onPress={() => {
            const at = instantOf(value);
            if (at > Date.now()) onPick(at);
            else setLate(true);
          }}
        >
          {t("board.putOff.save")}
        </Button>
      }
    >
      <View className="gap-2.5 px-5">
        <MomentFields
          value={value}
          onChange={(next) => {
            setLate(false);
            setValue(next);
          }}
        />
        <Text
          size="footnote"
          tone={late ? "danger" : "ink-2"}
          {...(late ? { accessibilityRole: "alert" as const } : {})}
        >
          {t(late ? "board.putOff.past" : "board.putOff.hint")}
        </Text>
      </View>
    </Sheet>
  );
}

/** Adds one more task to wait for, from the ones the board holds that are not done. */
export function AddCardWait({ card }: { card: CardView }) {
  const waits = useWaits(card);
  const { orpc } = useApi();
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  if (!waits.editable || card.status === "running") return null;
  const except = new Set([card.id, ...card.links.map((link) => link.id)]);
  return (
    <AddWait cards={waitableCards(board.data, except)} onAdd={waits.add} disabled={waits.pending} />
  );
}

type Keep = NonNullable<NonNullable<Parameters<typeof useCardFiles>[1]>["keep"]>;

/** Holds a removed file on the phone until its undo; the cache folder is emptied at the next start. */
const keepOnPhone: Keep = async (got, { name, mime }) => {
  const file = outgoingFile(name);
  await file.write(new Uint8Array(await got.arrayBuffer()));
  return new LocalFile(file.uri, name, mime, 0, file.size);
};

const dropFromPhone = (file: File) => {
  if (file instanceof LocalFile) removeTemporary(file.uri);
};

/** The files of a task, a person's and a Bot's, opened in the app's own viewers, added and removed. */
export function CardFiles({ card, bots }: { card: CardView; bots: Bot[] }) {
  const { t } = useTranslation();
  const { open, busy, adding, read, remove, add } = useCardFiles(card, {
    sender: useUploadClient(),
    keep: keepOnPhone,
    drop: dropFromPhone,
  });
  return (
    <View className="gap-2">
      {card.files.length > 0 ? (
        <View className="flex-row flex-wrap gap-3">
          {card.files.map((file) => {
            const by = bots.find((each) => each.id === file.botId)?.name ?? file.by;
            return (
              <View key={file.id} testID={`card-file-${file.name}`} className="max-w-full gap-1">
                <View className="flex-row items-start">
                  <SentFileView
                    file={{
                      name: file.name,
                      size: file.size,
                      picture: isImageType(file.mime),
                      key: ["card-file", card.id, file.id],
                      read: (signal) => read(file, signal),
                    }}
                  />
                  {open ? (
                    <IconButton
                      testID={`remove-file-${file.name}`}
                      icon={X}
                      disabled={busy}
                      label={t("files.sent.remove", { name: file.name })}
                      onPress={() => remove(file)}
                    />
                  ) : null}
                </View>
                {by ? (
                  <Text size="caption" tone="ink-2" numberOfLines={1}>
                    {t("board.files.by", { name: by })}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : (
        <Text size="footnote" tone="ink-2">
          {t("board.files.none")}
        </Text>
      )}
      {open ? (
        <View className="items-start">
          <PickFiles label={t("board.files.add")} busy={adding} disabled={busy} onPick={add} />
        </View>
      ) : null}
    </View>
  );
}

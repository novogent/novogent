import type { CardPriority } from "@novogent/api/schemas/board";
import type { Bot } from "@novogent/api/schemas/bots";
import {
  instantOf,
  type Moment,
  tomorrowMorning,
  useApi,
  useCreateCard,
  useTakeFiles,
  type Waitable,
  waitableCards,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Select } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { useBotOptions } from "@/components/bot-options";
import { PickedFiles, usePickedFiles } from "@/components/files/picked-files";
import { removeTemporary } from "@/lib/temporary-files";
import { useUploadClient } from "@/lib/upload";

import { PickFiles } from "./pick-files";
import { AddWait, MomentFields, PriorityChoice } from "./plan-fields";

/**
 * A new task: what it is, what to do, its files, which Bot does it, how soon, after which tasks and
 * whether the Bot keeps going until it is done. A task for a Bot starts as soon as Hermes's
 * dispatcher hands it over; one with files waits until they are all there. `onAdded` gets its id.
 */
export function NewCardSheet({
  bots,
  onClose,
  onAdded,
}: {
  bots: Bot[];
  onClose: () => void;
  onAdded: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [botId, setBotId] = useState<string>(bots[0]?.id ?? "");
  const botOptions = useBotOptions(bots);
  const [goalMode, setGoalMode] = useState(false);
  const [priority, setPriority] = useState<CardPriority>("normal");
  const [moment, setMoment] = useState<Moment | null>(null);
  const [waits, setWaits] = useState<Waitable[]>([]);
  const [missing, setMissing] = useState(false);
  const [late, setLate] = useState(false);
  const picked = usePickedFiles();
  const takeFiles = useTakeFiles();
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  const { pending, create } = useCreateCard((id) => {
    for (const { file } of picked.files) removeTemporary(file.uri);
    onAdded(id);
  }, useUploadClient());

  const submit = () => {
    if (pending) return;
    const until = moment ? instantOf(moment) : undefined;
    const past = until !== undefined && !(until > Date.now());
    setMissing(!title.trim());
    setLate(past);
    if (title.trim() && !past)
      create({
        title,
        body,
        botId,
        goalMode,
        priority,
        waits,
        files: picked.files.map(({ file }) => file),
        ...(until === undefined ? {} : { until }),
      });
  };
  const except = new Set(waits.map(({ id }) => id));

  return (
    <Sheet
      open
      onClose={() => {
        if (!pending) onClose();
      }}
      title={t("board.newCard.title")}
      footer={
        <Button testID="create-card" variant="primary" size="lg" busy={pending} onPress={submit}>
          {t("board.newCard.create")}
        </Button>
      }
    >
      <View className="gap-5 px-5">
        <Field
          testID="card-title"
          label={t("board.newCard.name")}
          placeholder={t("board.newCard.namePlaceholder")}
          error={missing && !title.trim() ? t("board.newCard.nameRequired") : undefined}
          value={title}
          onChangeText={setTitle}
          maxLength={200}
        />
        <View className="gap-1.5">
          <Field
            testID="card-body"
            label={t("board.newCard.details")}
            hint={t("board.newCard.detailsHint")}
            value={body}
            onChangeText={setBody}
            maxLength={10_000}
            multiline
          />
          <PickedFiles files={picked.files} onRemove={picked.remove} />
          <View className="items-start">
            <PickFiles
              label={t("board.files.add")}
              disabled={pending}
              onPick={(files) => {
                const taken = new Set<File>(takeFiles(files, picked.files.length));
                picked.add(files.filter((file) => taken.has(file)));
              }}
            />
          </View>
        </View>
        <Select
          testID="card-bot"
          label={t("board.newCard.bot")}
          value={botId}
          options={[...botOptions, { value: "", label: t("board.newCard.nobody") }]}
          onChange={setBotId}
        />
        <View className="gap-1.5">
          <Text size="subhead" strong>
            {t("board.priority.label")}
          </Text>
          <PriorityChoice value={priority} onChange={setPriority} />
        </View>
        <View className="gap-1.5">
          <Text size="subhead" strong>
            {t("board.card.waitsOn")}
          </Text>
          {waits.length > 0 ? (
            <View className="rounded-xl bg-fill-1 p-1">
              {waits.map((card) => (
                <View key={card.id} className="min-h-11 flex-row items-center gap-2 ps-2.5">
                  <Text size="footnote" numberOfLines={2} className="flex-1">
                    {card.title}
                  </Text>
                  <IconButton
                    icon={X}
                    label={t("board.waits.remove", { title: card.title })}
                    onPress={() => setWaits((all) => all.filter(({ id }) => id !== card.id))}
                  />
                </View>
              ))}
            </View>
          ) : (
            <Text size="footnote" tone="ink-2">
              {t("board.waits.none")}
            </Text>
          )}
          <AddWait
            cards={waitableCards(board.data, except)}
            onAdd={(card) => setWaits((all) => [...all, card])}
          />
        </View>
        <Choice
          title={t("board.putOff.title")}
          hint={t(late ? "board.putOff.past" : "board.putOff.hint")}
          wrong={late}
          control={
            <Switch
              testID="put-off"
              checked={moment !== null}
              onCheckedChange={(on) => {
                setLate(false);
                setMoment(on ? tomorrowMorning() : null);
              }}
              label={t("board.putOff.title")}
            />
          }
        >
          {moment ? (
            <MomentFields
              value={moment}
              onChange={(next) => {
                setLate(false);
                setMoment(next);
              }}
            />
          ) : null}
        </Choice>
        <Choice
          title={t("board.newCard.goal")}
          hint={t("board.newCard.goalHint")}
          control={
            <Switch
              testID="goal-mode"
              checked={goalMode}
              onCheckedChange={setGoalMode}
              label={t("board.newCard.goal")}
            />
          }
        />
      </View>
    </Sheet>
  );
}

/** A switch with its words and, while it is on, the fields it opens. */
function Choice({
  title,
  hint,
  wrong = false,
  control,
  children,
}: {
  title: string;
  hint: string;
  wrong?: boolean;
  control: ReactNode;
  children?: ReactNode;
}) {
  return (
    <View className="gap-3 rounded-2xl bg-fill-1 px-4 py-3">
      <View className="flex-row items-center gap-4">
        <View className="flex-1">
          <Text size="subhead" strong>
            {title}
          </Text>
          <Text
            size="footnote"
            tone={wrong ? "danger" : "ink-2"}
            {...(wrong ? { accessibilityRole: "alert" as const } : {})}
          >
            {hint}
          </Text>
        </View>
        {control}
      </View>
      {children}
    </View>
  );
}

import { fileCategory } from "@novogent/api/schemas/file-kinds";
import { dayKey, draftZone, fileSize } from "@novogent/core";
import { type Given, useGiveTask } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { ArrowUpRight, X } from "lucide-react-native";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ScrollView, View } from "react-native";

import { PickFiles } from "@/components/board/pick-files";
import { BotFace } from "@/components/bot-face";
import { DateField } from "@/components/date-field";
import { FILE_ICONS } from "@/components/files/icons";
import { useBotMachines } from "@/components/roster/machines";
import { ClockChoice } from "@/components/routines/clock-choice";
import { Choices } from "@/components/routines/controls";
import { useShell } from "@/components/shell/shell-context";
import { TimeField } from "@/components/time-field";
import { go } from "@/lib/go";
import { removeTemporary } from "@/lib/temporary-files";
import { LocalFile, useUploadClient } from "@/lib/upload";

/** Lets go of the copies this phone holds of the files. */
const forget = (files: readonly File[]) => {
  for (const file of files) if (file instanceof LocalFile) removeTemporary(file.uri);
};

/**
 * Give a task: what should be done, in the person's own words, who does it and when. The main Bot
 * comes first and is picked, to hand the task to the team or Bot that fits. Now puts a task on the
 * board for that Bot; a chosen time sets up a routine that runs once then, and a repeat one that
 * runs again and again. Then the Bot that took it shows, with the way to what was made and to
 * giving another.
 */
export function GiveTaskSheet({
  open,
  onClose,
  botId,
}: {
  open: boolean;
  onClose: () => void;
  /** The Bot it opens for; the person may still pick another. */
  botId: string | null;
}) {
  // The form lives from one opening until its sheet has left, so each starts empty and a send still
  // on its way is let go instead of answering the next opening.
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  if (!shown) return null;
  return <GiveTask open={open} close={onClose} onGone={() => setShown(false)} botId={botId} />;
}

function GiveTask({
  open,
  close,
  onGone,
  botId: asked,
}: {
  open: boolean;
  close: () => void;
  onGone: () => void;
  botId: string | null;
}) {
  const { t, i18n } = useTranslation();
  const { roster } = useShell();
  const give = useGiveTask({
    asked,
    roster,
    machines: useBotMachines(),
    sender: useUploadClient(),
  });
  const { options, botId, whoNote, needsTarget, nameOf, attached } = give;
  const { when, draft, setDraftPart, scheduled, late, busy, failed, given } = give;
  const left = useEffectEvent(() => forget(attached.map(({ file }) => file)));
  useEffect(() => () => left(), []);
  // Where the sheet leads once it has left; a page opened before that would stand behind it.
  const next = useRef<(() => void) | null>(null);
  const seeGiven = (made: Given) => {
    next.current = () =>
      go(
        made.kind === "card"
          ? `/board/${made.cardId}`
          : `/bots/${made.botId}/routines/${made.routineId}`,
      );
    close();
  };
  const again = () => {
    forget(attached.map(({ file }) => file));
    give.reset();
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      onGone={() => {
        const lead = next.current;
        next.current = null;
        onGone();
        lead?.();
      }}
      title={t("shell.give.title")}
      footer={
        given ? (
          <View className="gap-2">
            <Button testID="give-see" size="lg" onPress={() => seeGiven(given)}>
              {given.kind === "card" ? t("shell.give.seeBoard") : t("shell.give.seeRoutine")}
            </Button>
            <Button testID="give-again" variant="primary" size="lg" onPress={again}>
              {t("shell.give.again")}
            </Button>
          </View>
        ) : (
          <View>
            {failed ? (
              <Text
                testID="give-failed"
                size="footnote"
                tone="danger"
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                className="pb-2.5 text-center"
              >
                {failed}
              </Text>
            ) : null}
            <Button
              testID="give-send"
              variant="primary"
              size="lg"
              icon={ArrowUpRight}
              busy={busy}
              disabled={needsTarget}
              onPress={give.submit}
            >
              {t("shell.give.send")}
            </Button>
          </View>
        )
      }
    >
      {given ? (
        <View
          testID={`give-sent-${given.kind}`}
          accessibilityLiveRegion="polite"
          className="items-center px-5 pt-4 pb-2"
        >
          {given.botId ? (
            <BotFace
              botId={given.botId}
              hue={hueForBot(
                options.find(({ row }) => row.id === given.botId)?.row.bot ?? { id: given.botId },
              )}
              size={72}
              state="done"
            />
          ) : null}
          <Text size="headline" accessibilityRole="header" className="mt-3.5 text-center">
            {given.botId
              ? t("shell.give.took", { name: nameOf(given.botId) })
              : t("board.newCard.added")}
          </Text>
          <Text size="footnote" tone="ink-2" className="mt-1 max-w-75 text-center">
            {give.doneLine(given)}
          </Text>
        </View>
      ) : (
        <View className="gap-5">
          <View className="gap-2 px-5">
            <Field
              testID="give-what"
              label={t("shell.give.what")}
              placeholder={t("shell.give.whatHint")}
              value={give.text}
              onChangeText={give.setText}
              maxLength={10_000}
              multiline
              error={give.wordless ? t("shell.give.needWords") : undefined}
            />
            {attached.map(({ key, file }) => (
              <View
                key={key}
                testID={`give-file-${file.name}`}
                className="min-h-11 flex-row items-center gap-2 rounded-full bg-fill-1 ps-3.5"
              >
                <Icon icon={FILE_ICONS[fileCategory(file.name)]} size={16} tone="ink-2" />
                <Text size="footnote" numberOfLines={1} className="flex-1">
                  {file.name}
                </Text>
                <Text size="caption" tone="ink-3" className="tabular-nums">
                  {fileSize(file.size, i18n.language)}
                </Text>
                <IconButton
                  icon={X}
                  label={t("shell.give.detach", { name: file.name })}
                  disabled={busy}
                  onPress={() => {
                    give.detach(key);
                    forget([file]);
                  }}
                />
              </View>
            ))}
            <View className="items-start">
              <PickFiles
                testID="give-attach"
                label={t("shell.give.attach")}
                disabled={busy}
                onPick={give.attach}
              />
            </View>
          </View>

          {needsTarget ? (
            <Text
              size="footnote"
              tone="danger"
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              className="px-5"
            >
              {t("shell.give.needBot")}
            </Text>
          ) : null}
          {options.length > 0 ? (
            <View className="gap-2">
              <Text size="subhead" strong className="px-5">
                {t("shell.give.who")}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                accessibilityRole="radiogroup"
                accessibilityLabel={t("shell.give.who")}
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}
              >
                {options.map(({ row, chooses }) => {
                  const picked = botId === row.id;
                  const name = chooses
                    ? t("shell.give.chooses", { name: nameOf(row.id) })
                    : nameOf(row.id);
                  return (
                    <Pressable
                      key={row.id}
                      testID={`give-who-${row.id}`}
                      accessibilityRole="radio"
                      accessibilityLabel={name}
                      accessibilityState={{ checked: picked }}
                      onPress={() => give.pick(row.id)}
                      className={`min-h-11 flex-row items-center gap-2 rounded-full ps-1.5 pe-3.5 ${
                        picked ? "bg-accent" : "bg-fill-1"
                      }`}
                    >
                      <BotFace botId={row.id} hue={hueForBot(row.bot)} size={32} state={row.face} />
                      <Text size="subhead" strong tone={picked ? "accent-ink" : "ink"}>
                        {name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {whoNote ? (
                <Text
                  size="footnote"
                  tone="ink-2"
                  accessibilityLiveRegion="polite"
                  className="px-5"
                >
                  {whoNote}
                </Text>
              ) : null}
            </View>
          ) : null}

          {botId ? (
            <View className="gap-2 px-5">
              <Text size="subhead" strong>
                {t("shell.give.when")}
              </Text>
              <Segmented
                legend={t("shell.give.when")}
                value={when}
                onChange={give.pickWhen}
                options={[
                  { value: "now", label: t("shell.give.now") },
                  { value: "once", label: t("shell.give.once") },
                  { value: "repeat", label: t("shell.give.repeat") },
                ]}
              />
              {when !== "now" && draft ? (
                <View testID="give-at" className="flex-row flex-wrap items-center gap-2">
                  {when === "once" ? (
                    <DateField
                      testID="give-day"
                      label={t("shell.give.day")}
                      value={draft.onceDate}
                      min={dayKey(Date.now(), draftZone(draft))}
                      onChange={(onceDate) => setDraftPart({ onceDate })}
                    />
                  ) : (
                    <Choices
                      label={t("shell.give.often")}
                      value={give.often}
                      onChange={give.setOften}
                      options={(["daily", "weekdays", "weekly"] as const).map((value) => ({
                        value,
                        label: t(`shell.give.${value}`),
                      }))}
                    />
                  )}
                  <TimeField
                    testID="give-time"
                    label={t("shell.give.at")}
                    minutes={draft.hour * 60 + draft.minute}
                    onChange={(minutes) =>
                      setDraftPart({ hour: Math.floor(minutes / 60), minute: minutes % 60 })
                    }
                  />
                </View>
              ) : null}
              {scheduled ? (
                <ClockChoice draft={scheduled} onChange={(zone) => setDraftPart({ zone })} />
              ) : null}
              <Text
                testID="give-when-note"
                size="footnote"
                tone={late ? "danger" : "ink-2"}
                accessibilityRole={late ? "alert" : undefined}
                accessibilityLiveRegion="polite"
              >
                {give.whenNote}
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </Sheet>
  );
}

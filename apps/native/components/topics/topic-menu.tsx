import { TOPIC_TITLE_MAX } from "@novogent/api/schemas/topic-id";
import type { Topic } from "@novogent/api/schemas/topics";
import { usePinOrder, useTopicName } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Pencil,
  Pin,
  PinOff,
  Shapes,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { TopicIcons } from "./icon-sheet";
import { useKeeps, useTopicActions } from "./use-topics";

type Part = "menu" | "name" | "icon" | "delete";

/**
 * What a topic's menu offers: a pinned one's place among the pinned, which is everyone's own, and
 * for whoever keeps the topic its name, icon, pin, archive with an undo, and delete after one
 * question, since nothing brings a deleted topic back.
 */
export function TopicMenu({
  botId,
  topic,
  start = "menu",
  onClose,
  onArchive,
}: {
  botId: string;
  topic: Topic;
  /** The part that opens first, for a control that names one thing alone. */
  start?: Part;
  onClose: () => void;
  /** Called as the topic is archived, for a sheet that would cover the undo. */
  onArchive?: () => void;
}) {
  const { t } = useTranslation();
  const name = useTopicName()(topic);
  const actions = useTopicActions(botId);
  const keeps = useKeeps()(topic);
  const { pins, place } = usePinOrder(botId);
  const [part, setPart] = useState<Part>(start);
  const [title, setTitle] = useState(topic.title ?? "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const finish = async (work: Promise<string | null>) => {
    setBusy(true);
    setProblem(undefined);
    const failed = await work;
    if (!failed) return onClose();
    setBusy(false);
    setProblem(failed);
  };
  const rename = () => {
    const clean = title.trim();
    if (!clean || clean === topic.title) return onClose();
    void finish(actions.rename(topic, clean));
  };
  const choose = (icon: string | null) => {
    onClose();
    if (icon !== (topic.icon?.name ?? null)) void actions.setIcon(topic, icon);
  };

  const at = topic.pinned ? pins.indexOf(topic.id) : -1;
  const move = (to: string | undefined) => () => {
    if (to === undefined) return;
    onClose();
    place(topic.id, to);
  };
  const moves =
    at >= 0 && pins.length > 1
      ? [
          <Row
            key="up"
            testID="topic-up"
            leading={<Tile icon={ArrowUp} />}
            title={t("topics.moveUp")}
            disabled={at === 0}
            onPress={move(pins[at - 1])}
          />,
          <Row
            key="down"
            testID="topic-down"
            leading={<Tile icon={ArrowDown} />}
            title={t("topics.moveDown")}
            disabled={at === pins.length - 1}
            onPress={move(pins[at + 1])}
          />,
        ]
      : null;

  return (
    <Sheet
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      title={
        part === "delete"
          ? t("topics.delete.title", { name })
          : part === "icon"
            ? t("topics.iconFor", { name })
            : name
      }
      fills={part === "icon"}
      action={
        part === "icon" && topic.icon ? (
          <Button variant="quiet" testID="no-topic-icon" onPress={() => choose(null)}>
            {t("topics.noIcon")}
          </Button>
        ) : undefined
      }
      footer={
        part === "name" ? (
          <Button variant="primary" size="lg" busy={busy} onPress={rename}>
            {t("sections.save")}
          </Button>
        ) : part === "delete" ? (
          <View className="gap-2">
            <Button
              testID="topic-delete-confirm"
              variant="danger"
              size="lg"
              busy={busy}
              onPress={() => void finish(actions.remove(topic))}
            >
              {t("topics.delete.confirm")}
            </Button>
            <Button size="lg" disabled={busy} onPress={onClose}>
              {t("topics.delete.cancel")}
            </Button>
          </View>
        ) : undefined
      }
    >
      {part === "icon" ? (
        <TopicIcons topic={topic} onChoose={choose} />
      ) : (
        <View className="px-4">
          {part === "name" ? (
            <Field
              testID="topic-title"
              label={t("topics.renameLabel", { name })}
              value={title}
              onChangeText={setTitle}
              onSubmitEditing={rename}
              maxLength={TOPIC_TITLE_MAX}
              error={problem}
              autoFocus
              returnKeyType="done"
            />
          ) : part === "delete" ? (
            <View className="gap-2 px-1">
              <Text size="subhead" tone="ink-2">
                {t(topic.audience ? "topics.delete.bodyShared" : "topics.delete.body")}
              </Text>
              {problem ? (
                <Text size="footnote" tone="danger" accessibilityRole="alert">
                  {problem}
                </Text>
              ) : null}
            </View>
          ) : keeps ? (
            <ListGroup>
              <Row
                testID="topic-rename"
                leading={<Tile icon={Pencil} />}
                title={t("topics.rename")}
                onPress={() => setPart("name")}
              />
              <Row
                testID="topic-icon"
                leading={<Tile icon={Shapes} />}
                title={t("topics.icon")}
                onPress={() => setPart("icon")}
              />
              <Row
                testID="topic-pin"
                leading={<Tile icon={topic.pinned ? PinOff : Pin} />}
                title={t(topic.pinned ? "topics.unpin" : "topics.pin")}
                onPress={() => {
                  onClose();
                  void actions.pin(topic);
                }}
              />
              {moves}
              <Row
                testID="topic-archive"
                leading={<Tile icon={Archive} />}
                title={t("topics.archive")}
                onPress={() => {
                  onClose();
                  onArchive?.();
                  void actions.archive(topic, true);
                }}
              />
              <Row
                testID="topic-delete"
                leading={<Tile icon={Trash2} />}
                title={t("topics.delete.action")}
                danger
                onPress={() => setPart("delete")}
              />
            </ListGroup>
          ) : moves ? (
            <ListGroup>{moves}</ListGroup>
          ) : (
            <Text size="subhead" tone="ink-2" className="px-1">
              {t("topics.shared", { count: topic.audience?.people.length ?? 0 })}
            </Text>
          )}
        </View>
      )}
    </Sheet>
  );
}

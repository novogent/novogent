import type { Topic } from "@novogent/api/schemas/topics";
import { useApi, useRefreshTopics } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { ORPCError } from "@orpc/client";
import { Archive, Pencil, Pin, PinOff, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useShell } from "@/components/shell/shell-context";
import { swap } from "@/lib/go";
import { useSession } from "@/lib/session";

import { useTopicName } from "./use-start-topic";

/**
 * What whoever keeps a topic can do with it: name it, pin it, archive it with an undo, or delete it
 * after one question, since nothing brings a deleted topic back.
 */
export function TopicMenu({
  botId,
  topic,
  onClose,
}: {
  botId: string;
  topic: Topic;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const { person } = useSession();
  const { selectedId } = useShell();
  const refresh = useRefreshTopics();
  const name = useTopicName()(topic);
  const [part, setPart] = useState<"menu" | "name" | "delete">("menu");
  const [title, setTitle] = useState(topic.title ?? "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const keeps = !topic.audience || topic.audience.host === person.id;

  const failed = () => tell({ tone: "error", text: t("topics.failed") });
  /** The page of a topic that goes makes room for the Bot's main chat. */
  const leave = () => {
    if (selectedId === botId) swap(`/bots/${botId}`);
  };
  const pin = () => {
    onClose();
    void client.topics
      .pin({ botId, topic: topic.id, pinned: !topic.pinned })
      .then(() => void refresh(botId), failed);
  };
  const archive = (archived: boolean) =>
    client.topics.archive({ botId, topic: topic.id, archived }).then(() => {
      void refresh(botId);
      if (!archived) return;
      leave();
      tell({
        text: t("topics.archivedToast", { name }),
        action: { label: t("topics.undo"), onPress: () => void archive(false) },
      });
    }, failed);
  const rename = async () => {
    const clean = title.trim();
    if (!clean || clean === topic.title) return onClose();
    setBusy(true);
    try {
      await client.topics.rename({ botId, topic: topic.id, title: clean });
      void refresh(botId);
      onClose();
    } catch (error) {
      setBusy(false);
      setProblem(
        error instanceof ORPCError && error.code === "TITLE_TAKEN"
          ? t("topics.titleTaken", { title: clean })
          : t("topics.failed"),
      );
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await client.topics.remove({ botId, topic: topic.id });
      onClose();
      leave();
      void refresh(botId);
      tell({ text: t("topics.delete.done", { name }) });
    } catch (error) {
      setBusy(false);
      setProblem(
        t(
          error instanceof ORPCError && error.code === "CHAT_BUSY"
            ? "topics.delete.busy"
            : "topics.delete.failed",
        ),
      );
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={part === "delete" ? t("topics.delete.title", { name }) : name}
      footer={
        part === "name" ? (
          <Button variant="primary" size="lg" busy={busy} onPress={() => void rename()}>
            {t("sections.save")}
          </Button>
        ) : part === "delete" ? (
          <View className="gap-2">
            <Button
              testID="topic-delete-confirm"
              variant="danger"
              size="lg"
              busy={busy}
              onPress={() => void remove()}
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
      <View className="px-4">
        {part === "name" ? (
          <Field
            label={t("topics.rename")}
            value={title}
            onChangeText={setTitle}
            onSubmitEditing={() => void rename()}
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
              testID="topic-pin"
              leading={<Tile icon={topic.pinned ? PinOff : Pin} />}
              title={t(topic.pinned ? "topics.unpin" : "topics.pin")}
              onPress={pin}
            />
            <Row
              testID="topic-archive"
              leading={<Tile icon={Archive} />}
              title={t("topics.archive")}
              onPress={() => {
                onClose();
                void archive(true);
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
        ) : (
          <Text size="subhead" tone="ink-2" className="px-1">
            {t("topics.shared", { count: topic.audience?.people.length ?? 0 })}
          </Text>
        )}
      </View>
    </Sheet>
  );
}

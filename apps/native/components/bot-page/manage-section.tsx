import type { Bot } from "@novogent/api/schemas/bots";
import { botButtonName } from "@novogent/core";
import { mayDeleteBot, useApi, useBotCopy, useDeleteBot } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useMutation } from "@tanstack/react-query";
import { shareAsync } from "expo-sharing";
import { Copy, Download, Share2 } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { ArrivalSheet } from "@/components/bot-editor/arrival-review";
import { ShareTemplateSheet } from "@/components/bot-editor/share-template";
import { BotFace } from "@/components/bot-face";
import { HomeChoice, homeOf, useHomeChoice } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";
import { backTo, go } from "@/lib/go";
import { saveAnswerFile } from "@/lib/answer-file";
import { useSession } from "@/lib/session";
import { givenFile } from "@/lib/temporary-files";

/** Brings the Bot's file to this phone and hands it to the share sheet, where the person keeps it. */
function useExport(bot: Bot) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const session = useSession();
  return useMutation({
    mutationFn: async () => {
      const file = await givenFile(`${bot.profileName}.tar.gz`, (into) =>
        saveAnswerFile(session, { path: "/botAdmin/export", input: { botId: bot.id } }, into),
      );
      await shareAsync(file.uri, { dialogTitle: file.name, mimeType: "application/gzip" });
    },
    onError: () => tell({ tone: "error", text: t("botEditor.exportFailed", { name: bot.name }) }),
  });
}

/**
 * What a person does with the Bot as a whole, at the foot of its page: a file of the Bot to keep
 * (its keys and sign-ins stay here), the Bot as a template to share, a copy under a new name and,
 * for Bots outside the default profile of each computer, Delete, which cannot be undone.
 */
export function ManageSection({ bot, takenNames }: { bot: Bot; takenNames: readonly string[] }) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const { roster } = useShell();
  const ink = String(useCSSVariable("--color-ink"));
  const source = roster.rows.find((row) => row.id === bot.id)?.bot;
  const [copyHome, setCopyHome] = useState<string | null>(null);
  const choice = useHomeChoice(copyHome ?? (source ? homeOf(source) : "primary"));
  const copy = useBotCopy({
    bot,
    source,
    takenNames,
    choice,
    copied: (name) =>
      tell({
        tone: "success",
        text: `${t("botEditor.duplicated", { name })}\n${t("botEditor.duplicatedNote")}`,
      }),
    open: (botId) => go(`/bots/${botId}`),
  });
  const exported = useExport(bot);
  const canDelete = mayDeleteBot(bot);
  const [sharing, setSharing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const name = botButtonName(bot.name);
  const spinner = <ActivityIndicator size="small" color={ink} />;

  return (
    <View testID="manage" className="gap-4">
      <ListGroup
        title={t("botPage.manage.title")}
        footer={
          canDelete
            ? undefined
            : t(bot.isDefault ? "botEditor.mainBotStays" : "botEditor.defaultBotStays")
        }
      >
        <Row
          testID="bot-export"
          leading={<Tile icon={Download} />}
          title={name ? t("botEditor.export", { name }) : t("botEditor.exportBot")}
          subtitle={t("botEditor.exportedNote")}
          trailing={exported.isPending ? spinner : undefined}
          disabled={exported.isPending}
          onPress={() => exported.mutate()}
        />
        <Row
          testID="bot-share-template"
          leading={<Tile icon={Share2} />}
          title={t("botEditor.share.action")}
          opens
          onPress={() => setSharing(true)}
        />
        {roster.status === "ready" && !copy.sourceReady ? (
          <View className="px-4 py-3">
            <LoadError
              message={copy.sourceProblem ?? t("botPage.loadError")}
              onRetry={roster.retry}
            />
          </View>
        ) : choice.visible ? (
          <View className="px-4 py-3">
            <HomeChoice
              id="duplicate-home"
              label={t("botEditor.copyTo")}
              choice={choice}
              onChange={setCopyHome}
              disabled={copy.busy}
            />
          </View>
        ) : null}
        <Row
          testID="bot-duplicate"
          leading={<Tile icon={Copy} />}
          title={name ? t("botEditor.duplicate", { name }) : t("botEditor.duplicateBot")}
          trailing={copy.busy ? spinner : undefined}
          disabled={!copy.ready}
          onPress={copy.start}
        />
      </ListGroup>
      {canDelete ? (
        <ListGroup>
          <Row
            testID="bot-delete"
            title={t("botEditor.delete")}
            danger
            onPress={() => setConfirming(true)}
          />
        </ListGroup>
      ) : null}

      <ArrivalSheet
        name={bot.name}
        arrival={copy.arrival}
        onClose={copy.closeArrival}
        onAccept={copy.accept}
      />
      <ShareTemplateSheet open={sharing} onOpenChange={setSharing} bot={bot} />
      {canDelete ? <DeleteSheet open={confirming} onOpenChange={setConfirming} bot={bot} /> : null}
    </View>
  );
}

/** Asks once before a Bot is deleted, naming what goes with it; it cannot be undone. */
function DeleteSheet({
  open,
  onOpenChange,
  bot,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bot: Bot;
}) {
  const { t } = useTranslation();
  const { deleting, remove } = useDeleteBot(bot, () => {
    onOpenChange(false);
    backTo("/");
  });
  const name = botButtonName(bot.name);
  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!deleting) onOpenChange(false);
      }}
      title={t("botEditor.deleteTitle", { name: bot.name })}
      footer={
        <View className="gap-2">
          <Button
            testID="confirm-delete"
            variant="danger"
            size="lg"
            busy={deleting}
            onPress={() => void remove()}
          >
            {deleting
              ? t("botEditor.deleting")
              : name
                ? t("botEditor.deleteConfirm", { name })
                : t("botEditor.deleteConfirmBot")}
          </Button>
          <Button variant="quiet" size="lg" disabled={deleting} onPress={() => onOpenChange(false)}>
            {t("botEditor.cancel")}
          </Button>
        </View>
      }
    >
      <View className="items-center gap-4 px-5">
        <BotFace
          botId={bot.id}
          hue={hueForBot(bot)}
          size={64}
          state={deleting ? "working" : "idle"}
        />
        <Text size="subhead" tone="ink-2" className="text-center">
          {t("botEditor.deleteBody")}
        </Text>
        <Text size="subhead" tone="ink-2" className="text-center">
          {t("botEditor.successorLeadHint")}
        </Text>
      </View>
    </Sheet>
  );
}

import type { Bot } from "@novogent/api/schemas/bots";
import type { HandedOver as HandedFiles } from "@novogent/api/schemas/files";
import { errorCode, fileSize } from "@novogent/core";
import { useApi, useFileBots, useFileTime, useSayBot } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { IconButton } from "@novogent/ui-native/components/button";
import { useQuery } from "@tanstack/react-query";
import { CircleAlert, Share } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { useWorkTitle, WorkSwitch } from "@/components/board/work-switch";
import { useChatFileDownload } from "@/components/chat/chat-file";
import { useShell } from "@/components/shell/shell-context";
import { TabPage } from "@/components/shell/tab-page";
import { back, go } from "@/lib/go";

import { FileTile } from "./entries";
import { MoreButton, useFirst } from "./long-list";

type HandedFile = HandedFiles["files"][number];

/**
 * A file a Bot handed over in its chat: the file with the Bot's face at its corner, who sent it,
 * when and its size, and the share sheet. One kept in the working folder opens there.
 */
export function HandedRow({ file, bot }: { file: HandedFile; bot: Bot | undefined }) {
  const { t, i18n } = useTranslation();
  const sayBot = useSayBot();
  const fileTime = useFileTime();
  const download = useChatFileDownload(file.botId);
  const { folderPath } = file;
  const meta = [
    t("files.handedOver.by", { bot: sayBot(bot?.name, file.botId) }),
    file.at === null ? null : fileTime(file.at),
    fileSize(file.size, i18n.language),
  ]
    .filter(Boolean)
    .join(" · ");
  const save = () => download.mutate({ door: "deliverable", path: file.path, name: file.name });
  return (
    <View className="flex-row items-center">
      <Pressable
        testID={`handed-${file.name}`}
        accessibilityRole="button"
        accessibilityLabel={`${file.name}, ${meta}`}
        onPress={() =>
          folderPath ? go(`/files/view?path=${encodeURIComponent(folderPath)}`) : save()
        }
        className="min-h-16 flex-1 flex-row items-center gap-3 py-2 ps-3.5 active:bg-fill-2"
      >
        <FileTile name={file.name} folder={false} size="lg" bot={bot} />
        <View className="flex-1">
          <Text size="subhead" strong numberOfLines={2} ellipsizeMode="middle">
            {file.name}
          </Text>
          <Text size="footnote" tone="ink-3" numberOfLines={2}>
            {meta}
          </Text>
        </View>
      </Pressable>
      <View className="size-control-md me-1.5 items-center justify-center">
        {download.isPending ? (
          <ActivityIndicator accessibilityLabel={t("common.loading")} />
        ) : (
          <IconButton
            icon={Share}
            label={t("phone.files.shareNamed", { name: file.name })}
            onPress={save}
          />
        )}
      </View>
    </View>
  );
}

/**
 * The files Bots handed over in their chats, newest first. As the Files `section` itself it is all
 * that somebody who is no owner sees of the files.
 */
export function HandedOver({ section = false }: { section?: boolean }) {
  const { t } = useTranslation();
  const { wide } = useShell();
  const title = useWorkTitle(t("files.title"));
  const { orpc } = useApi();
  const bots = useFileBots();
  const handed = useQuery({
    ...orpc.files.handedOver.queryOptions(),
    meta: { ownErrorState: true },
  });
  const [all, setAll] = useState(false);
  const { shown, more } = useFirst(handed.data?.files ?? [], all);

  const Frame = section ? TabPage : Page;

  return (
    <Frame
      {...(section ? { pushed: true } : {})}
      title={section ? title : t("files.handedOver.title")}
      intro={t(section ? "files.handedOver.sectionIntro" : "files.handedOver.intro")}
      onBack={() => back(section ? "/" : "/files")}
      lead={section && !wide ? <WorkSwitch /> : undefined}
    >
      {handed.isPending ? (
        <ListSkeleton rows={4} />
      ) : handed.isError ? (
        <LoadError
          message={
            errorCode(handed.error) === "FORBIDDEN"
              ? t("phone.files.ownerOnly")
              : t("files.handedOver.loadError")
          }
          onRetry={() => void handed.refetch()}
        />
      ) : (
        <>
          {handed.data.partial ? (
            <Notice icon={CircleAlert}>{t("files.handedOver.partial")}</Notice>
          ) : null}
          {handed.data.files.length === 0 ? (
            <EmptyState title={t("files.handedOver.empty")} />
          ) : (
            <>
              <ListGroup>
                {shown.map((file) => (
                  <HandedRow
                    key={`${file.botId}:${file.path}`}
                    file={file}
                    bot={bots.get(file.botId)}
                  />
                ))}
              </ListGroup>
              {more ? <MoreButton onPress={() => setAll(true)} /> : null}
            </>
          )}
        </>
      )}
    </Frame>
  );
}

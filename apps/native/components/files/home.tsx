import type { Bot } from "@novogent/api/schemas/bots";
import { BOTS_FOLDER, type FolderEntry } from "@novogent/api/schemas/files";
import { errorCode } from "@novogent/core";
import {
  type BotPlaces,
  RECENT_SHOWN,
  useFilesOverview,
  useFileTime,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Card, ListGroup } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Folder, FolderPlus } from "lucide-react-native";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";

import { FaceRow } from "@/components/group/faces";
import { go } from "@/lib/go";

import { type EntryHandlers, EntryRow } from "./entries";
import { HandedRow } from "./handed-over";

/** How many files handed over show before "See all". */
const HANDED_SHOWN = 3;
/** How many Bots' faces the Bots card stacks before a count of the rest. */
const FACES = 3;

/** A part of the overview under its title, with the way to all of it at the title's end. */
function Section({
  title,
  all,
  testID,
  onAll,
  children,
}: {
  title: string;
  all: string;
  testID: string;
  onAll: () => void;
  children: ReactNode;
}) {
  return (
    <View className="gap-1.5">
      <View className="flex-row flex-wrap items-center justify-between gap-x-3">
        <Text size="title" accessibilityRole="header" className="shrink px-1">
          {title}
        </Text>
        <Button
          size="sm"
          variant="quiet"
          testID={testID}
          accessibilityLabel={`${title}: ${all}`}
          onPress={onAll}
        >
          {all}
        </Button>
      </View>
      {children}
    </View>
  );
}

function Quiet({ children }: { children: string }) {
  return (
    <Card>
      <Text size="subhead" tone="ink-2" className="px-4 py-3">
        {children}
      </Text>
    </Card>
  );
}

/** A folder, or an action beside the folders, as a tile of the row. */
function PlaceTile({
  testID,
  art,
  name,
  line,
  onPress,
}: {
  testID: string;
  art: ReactNode;
  name: string;
  line?: string | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityLabel={[name, line].filter(Boolean).join(", ")}
      onPress={onPress}
      className="min-h-26 w-33 justify-between gap-2 rounded-2xl bg-elevated p-3.5 shadow-card"
    >
      {art}
      <View>
        <Text size="subhead" strong numberOfLines={2}>
          {name}
        </Text>
        {line ? (
          <Text size="caption" tone="ink-3" numberOfLines={2}>
            {line}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The Bots' own folders as one tile: the first faces stacked, then how many folders they keep. */
function BotsTile({ bots }: { bots: readonly Bot[] }) {
  const { t } = useTranslation();
  const shown = bots.slice(0, FACES);
  const rest = bots.length - shown.length;
  return (
    <PlaceTile
      testID="place-bots"
      name={t("files.places.bots")}
      line={t("files.overview.botFolders", { count: bots.length })}
      onPress={() => go(`/files?path=${BOTS_FOLDER}`)}
      art={
        <View className="flex-row items-center">
          {shown.length ? (
            <FaceRow size={28} faces={shown.map((bot) => ({ id: bot.id, hue: hueForBot(bot) }))} />
          ) : (
            <Icon icon={Folder} size={26} />
          )}
          {rest > 0 ? (
            <View className="ms-1 h-7 min-w-7 items-center justify-center rounded-full bg-fill-2 px-1.5">
              <Text size="caption" strong maxFontSizeMultiplier={1.2}>
                +{rest}
              </Text>
            </View>
          ) : null}
        </View>
      }
    />
  );
}

/** A folder as a tile: how many items it holds, or when it changed where they were not counted. */
function FolderTile({ entry }: { entry: FolderEntry }) {
  const { t } = useTranslation();
  const fileTime = useFileTime();
  const line =
    entry.items !== null
      ? t("files.items", { count: entry.items })
      : entry.at !== null
        ? t("files.changed", { when: fileTime(entry.at) })
        : null;
  return (
    <PlaceTile
      testID={`folder-${entry.name}`}
      name={entry.name}
      line={line}
      onPress={() => go(`/files?path=${encodeURIComponent(entry.path)}`)}
      art={<Icon icon={Folder} size={26} />}
    />
  );
}

/**
 * The Files page before a folder is open: the folders as a row of tiles (the Bots' own folders
 * first), what Bots handed over lately and the files changed lately.
 */
export function FilesOverview({
  bots,
  places,
  folderLabel,
  handlers,
  onNewFolder,
}: {
  bots: ReadonlyMap<string, Bot>;
  places: BotPlaces;
  folderLabel: (path: string) => string;
  handlers: EntryHandlers;
  onNewFolder: () => void;
}) {
  const { t } = useTranslation();
  const { root, recent, handed, folders, bots: botTiles } = useFilesOverview(places);

  if (root.isError) {
    const code = errorCode(root.error);
    return (
      <LoadError
        message={
          code === "FORBIDDEN"
            ? t("phone.files.ownerOnly")
            : code === "SERVICE_UNAVAILABLE"
              ? t("files.noFolder")
              : t("files.loadError")
        }
        onRetry={() => void root.refetch()}
      />
    );
  }

  return (
    <>
      <Section
        title={t("files.places.folders")}
        all={t("files.places.all")}
        testID="place-all"
        onAll={() => go("/files?all=true&sort=name")}
      >
        {root.isPending ? (
          <ListSkeleton rows={1} />
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-4"
            contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingBottom: 6 }}
          >
            {bots.size ? <BotsTile bots={botTiles} /> : null}
            {folders.map((entry) => (
              <FolderTile key={entry.path} entry={entry} />
            ))}
            <PlaceTile
              testID="new-folder"
              name={t("files.newFolder")}
              onPress={onNewFolder}
              art={<Icon icon={FolderPlus} size={26} tone="ink-2" />}
            />
          </ScrollView>
        )}
      </Section>
      <Section
        title={t("files.places.handedOver")}
        all={t("files.seeAll")}
        testID="place-handed-over"
        onAll={() => go("/files/handed-over")}
      >
        {handed.isPending ? (
          <ListSkeleton rows={HANDED_SHOWN} />
        ) : handed.isError ? (
          <LoadError
            message={t("files.handedOver.loadError")}
            onRetry={() => void handed.refetch()}
          />
        ) : handed.data.files.length === 0 ? (
          <Quiet>{t("files.handedOver.empty")}</Quiet>
        ) : (
          <ListGroup>
            {handed.data.files.slice(0, HANDED_SHOWN).map((file) => (
              <HandedRow
                key={`${file.botId}:${file.path}`}
                file={file}
                bot={bots.get(file.botId)}
              />
            ))}
          </ListGroup>
        )}
      </Section>
      <Section
        title={t("files.places.recent")}
        all={t("files.seeAll")}
        testID="place-recent"
        onAll={() => go("/files?all=true")}
      >
        {recent.isPending ? (
          <ListSkeleton rows={RECENT_SHOWN} />
        ) : recent.isError ? (
          <LoadError message={t("files.loadError")} onRetry={() => void recent.refetch()} />
        ) : recent.data.entries.length === 0 ? (
          <Quiet>{t("files.found.none")}</Quiet>
        ) : (
          <ListGroup>
            {recent.data.entries.map((entry) => (
              <EntryRow
                key={entry.path}
                entry={entry}
                showFolder
                bots={bots}
                folderLabel={folderLabel}
                handlers={{ ...handlers, picked: null }}
              />
            ))}
          </ListGroup>
        )}
      </Section>
    </>
  );
}

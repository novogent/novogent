import type { AskFirstState, ChatInfo } from "@novogent/api/schemas/chat";
import type { ChatPin } from "@novogent/api/schemas/pins";
import type { OlderMessages, TimelineEntry } from "@novogent/core";
import { type PanelTab, useAccessStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { Activity, AlarmClock, Folder, Info, type LucideIcon, Pin } from "lucide-react-native";
import { type ReactNode, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useBotRights } from "@/components/bot-page/rights";
import { go, type Path } from "@/lib/go";

import { AppReader } from "./app-reader";
import { BotFiles } from "./bot-files";
import { ChatInfoList } from "./chat-info";
import type { PanelItem } from "./panel-file";
import { PanelReader } from "./panel-reader";
import type { PanelRun } from "./panel-run";
import { PinsList } from "./pins-list";
import type { PreviewChat } from "./preview-card";
import { RoutinesPanel } from "./routines-panel";
import { RunReader } from "./run-reader";
import { WorkPanel } from "./work-panel";

/** The panel's tabs on a phone, whose topics have their own sheet in `ChatBar`. */
const TABS = ["info", "work", "routines", "files", "pins"] as const;

const ICONS: Record<(typeof TABS)[number], LucideIcon> = {
  info: Info,
  work: Activity,
  routines: AlarmClock,
  files: Folder,
  pins: Pin,
};

interface PanelProps {
  /** The tab that is open, or null while the panel is closed. */
  tab: PanelTab | null;
  onTab: (tab: PanelTab) => void;
  onClose: () => void;
  botId: string;
  topic: string | null;
  name: string;
  busy: boolean;
  info: ChatInfo;
  askFirst: AskFirstState | null;
  onChangeModel?: (() => void) | undefined;
  onNewTopic?: (() => void) | undefined;
  pins: ChatPin[];
  pinsFailed: boolean;
  onShowPin: (rowId: number) => void;
  onUnpin: (pin: ChatPin) => void;
  entries: TimelineEntry[];
  /** Reads every message before the loaded ones; null once the chat is read to its start. */
  older: OlderMessages | null;
  /** The file or app the panel shows over its tab, if one is open. */
  file: PanelItem | null;
  onFile: (file: PanelItem | null) => void;
  /** The routine run the panel reads over its tab, if one is open. */
  run: PanelRun | null;
  onRun: (run: PanelRun | null) => void;
  /** The chat a run's pages and views draw in, as they do in the thread. */
  preview: PreviewChat;
  /** Grows when a turn ends. */
  version: number;
  /** What opens over the panel: a picture in the lightbox. */
  over: ReactNode;
}

/**
 * What the web shows beside a chat, as a sheet: the chat's info, what the Bot works on, its routines
 * and their runs, the Bot's own files and the pinned messages, one at a time. A file a chat names or
 * a tab lists, or an app a reply links, opens over the tab and goes back to it.
 */
export function ChatDrawer(props: PanelProps) {
  const { t } = useTranslation();
  const { tab, onClose, onFile, onRun, over } = props;
  // The tab stays drawn while the sheet leaves.
  const [last, setLast] = useState<PanelTab>(tab ?? "work");
  if (tab !== null && tab !== last) setLast(tab);
  const next = useRef<(() => void) | null>(null);
  /** Closes the panel, and does what was pressed in it once it has left. */
  const leave = (then: () => void) => {
    next.current = then;
    onClose();
  };
  return (
    <Sheet
      open={tab !== null}
      onClose={onClose}
      onGone={() => {
        onFile(null);
        onRun(null);
        const then = next.current;
        next.current = null;
        then?.();
      }}
      title={t("chat.panel.label")}
      fills
    >
      <PanelTabs {...props} tab={last} leave={leave} />
      {over}
    </Sheet>
  );
}

function PanelTabs({
  tab: asked,
  onTab,
  botId,
  topic,
  name,
  busy,
  info,
  askFirst,
  onChangeModel,
  onNewTopic,
  pins,
  pinsFailed,
  onShowPin,
  onUnpin,
  entries,
  older,
  file,
  onFile,
  run,
  onRun,
  preview,
  version,
  leave,
}: PanelProps & { tab: PanelTab; leave: (then: () => void) => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { may } = useBotRights(botId);
  const company = useAccessStatus();
  // A tab the person's rights leave shut is not offered.
  const shown = TABS.filter(
    (each) => (each !== "files" || company.may("files")) && (each !== "routines" || may("assign")),
  );
  const tab = shown.find((each) => each === asked) ?? "info";
  // The folder the Files tab shows, relative to the Bot's own.
  const [folder, setFolder] = useState("");
  const backLabel = t("chat.panel.back", { tab: t(`chat.panel.${tab}`) });
  const back = () => {
    onFile(null);
    onRun(null);
  };
  const toPage = (path: Path) => leave(() => go(path));
  const reading = file !== null || run !== null;
  return (
    <View className="flex-1 gap-2">
      <View accessibilityRole="tablist" className="flex-row justify-between gap-1 px-4">
        {shown.map((each) => {
          const open = tab === each;
          return (
            <Pressable
              key={each}
              testID={`panel-${each}`}
              accessibilityRole="tab"
              accessibilityLabel={t(`chat.panel.${each}`)}
              accessibilityState={{ selected: open }}
              onPress={() => {
                back();
                onTab(each);
              }}
              className={`min-h-11 min-w-11 flex-row items-center justify-center gap-2 rounded-full ${
                open ? "bg-fill-2 px-4" : ""
              }`}
            >
              <Icon icon={ICONS[each]} tone={open ? "ink" : "ink-2"} />
              {open ? (
                <Text size="footnote" strong numberOfLines={1} className="shrink">
                  {t(`chat.panel.${each}`)}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {run ? (
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 12 }}>
          <RunReader
            run={run}
            preview={preview}
            backLabel={backLabel}
            onBack={back}
            onLeave={toPage}
          />
        </ScrollView>
      ) : file?.kind === "app" ? (
        <AppReader
          key={`${file.name}/${file.page}`}
          app={file}
          backLabel={backLabel}
          onBack={back}
          onLeave={toPage}
        />
      ) : file ? (
        <PanelReader
          botId={botId}
          file={file}
          backLabel={backLabel}
          onBack={back}
          onLeave={toPage}
        />
      ) : null}
      {/* The tab stays under an open file, so its place remains. */}
      <ScrollView
        style={reading ? { display: "none" } : { flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 12 }}
      >
        {tab === "info" ? (
          <ChatInfoList
            botId={botId}
            topic={topic}
            busy={busy}
            name={name}
            info={info}
            askFirst={askFirst}
            onChangeModel={onChangeModel ? () => leave(onChangeModel) : undefined}
            onNewTopic={onNewTopic ? () => leave(onNewTopic) : undefined}
          />
        ) : tab === "routines" ? (
          <RoutinesPanel botId={botId} name={name} onRun={onRun} />
        ) : tab === "files" ? (
          <BotFiles
            botId={botId}
            name={name}
            folder={folder}
            onFolder={setFolder}
            onFile={onFile}
            version={version}
          />
        ) : tab === "pins" ? (
          <PinsList
            name={name}
            pins={pins}
            failed={pinsFailed}
            onShow={(rowId) => leave(() => onShowPin(rowId))}
            onUnpin={onUnpin}
          />
        ) : (
          <WorkPanel
            botId={botId}
            name={name}
            entries={entries}
            older={older}
            hidden={reading}
            onFile={onFile}
            onLeave={toPage}
          />
        )}
      </ScrollView>
    </View>
  );
}

import { type OlderMessages, siteOf, type TimelineEntry, workingOn } from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Row } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { Icon } from "@novogent/ui-native/components/icon";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, FilePen, FileText, Monitor } from "lucide-react-native";
import { type ReactNode, useMemo } from "react";
import { View } from "react-native";

import { ComputerPreview } from "@/components/computer/preview";
import { PAGE_VIEWER } from "@/components/computer/screen-stream";
import { openLink } from "@/lib/browser";
import { useSession } from "@/lib/session";

import type { PanelFile } from "./panel-file";

/**
 * What the Bot works on: its computer's screen while it is on, the last web page its browser opened
 * and the files it changed or handed over in this chat, newest first. A file opens in the panel's
 * reader.
 */
export function WorkPanel({
  botId,
  name,
  entries,
  older,
  hidden,
  onFile,
  onLeave,
}: {
  botId: string;
  name: string;
  entries: TimelineEntry[];
  /** Reads every message before the loaded ones; null once the chat is read to its start. */
  older: OlderMessages | null;
  /** The panel reads a file over this tab, so the screen is not watched meanwhile. */
  hidden: boolean;
  onFile: (file: PanelFile) => void;
  /** Closes the panel and goes to a page. */
  onLeave: (path: `/${string}`) => void;
}) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const { workspace } = useSession();
  const working = useMemo(() => workingOn(entries), [entries]);
  const status = useQuery({
    ...orpc.computer.status.queryOptions({ input: { botId, viewer: PAGE_VIEWER } }),
    meta: { ownErrorState: true },
    refetchInterval: 5000,
    enabled: !hidden,
  });
  const screen = status.data;
  const { page } = working;
  return (
    <View className="gap-5 pb-4">
      <Part title={t("chat.workingOn.screen")}>
        {screen?.availability === "available" && screen.running ? (
          <View className="px-4">
            <ComputerPreview
              botId={botId}
              name={name}
              status={screen}
              tag={t(screen.control === "bot" ? "computer.live.live" : "computer.state.you")}
              onOpen={() => onLeave(`/bots/${botId}/computer?watch=true`)}
            />
          </View>
        ) : (
          <Row
            testID="work-computer"
            title={t(
              screen?.availability === "available"
                ? "chat.workingOn.screenOff"
                : "chat.workingOn.noScreen",
              { name },
            )}
            leading={<Icon icon={Monitor} tone="ink-2" />}
            opens
            onPress={() => onLeave(`/bots/${botId}/computer`)}
          />
        )}
      </Part>
      <Part title={t("chat.workingOn.page")}>
        {page ? (
          <Row
            testID="work-page"
            title={siteOf(page) ?? page}
            leading={<Icon icon={ExternalLink} tone="ink-2" />}
            onPress={() => void openLink(page, workspace.origin)}
          />
        ) : (
          <Nothing>
            {t(older ? "chat.workingOn.noPageLately" : "chat.workingOn.noPage", { name })}
          </Nothing>
        )}
      </Part>
      <Part title={t("chat.workingOn.files")}>
        {working.files.length === 0 ? (
          <Nothing>
            {t(older ? "chat.workingOn.noFilesLately" : "chat.workingOn.noFiles", { name })}
          </Nothing>
        ) : (
          working.files.map((each) => {
            const { folderPath } = each;
            const file: PanelFile | null = folderPath
              ? { kind: "folder", path: folderPath }
              : each.changed
                ? null
                : // Handed over from outside the working folder: read through the reply's door.
                  {
                    kind: "chat",
                    door: "deliverable",
                    path: each.path,
                    name: each.name,
                    size: null,
                  };
            return (
              <Row
                key={each.path}
                testID={`work-file-${each.name}`}
                title={each.name}
                detail={t(each.changed ? "chat.workingOn.changed" : "chat.workingOn.handed")}
                leading={<Icon icon={each.changed ? FilePen : FileText} tone="ink-2" />}
                onPress={file ? () => onFile(file) : undefined}
              />
            );
          })
        )}
      </Part>
      {older && (!page || working.files.length === 0) ? (
        <View className="items-start px-4">
          <Button testID="work-earlier" busy={older.busy} onPress={older.load}>
            {t("chat.workingOn.lookEarlier")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-5 pb-1.5">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Nothing({ children }: { children: string }) {
  return (
    <Text size="footnote" tone="ink-2" className="px-5">
      {children}
    </Text>
  );
}

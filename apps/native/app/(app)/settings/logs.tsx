import { isErrorLine, useApi, useServerLog } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Card } from "@novogent/ui-native/components/list";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Select } from "@novogent/ui-native/components/select";
import { EmptyState, ListSkeleton } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { RefreshCw } from "lucide-react-native";
import { useRef } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";

import { useBotOptions } from "@/components/bot-options";
import { MONO } from "@/components/chat/markdown";
import { HomeChoice } from "@/components/roster/home-choice";
import { modelSearch } from "@/components/settings/model-home";
import { OwnerOnly } from "@/components/settings/owner-only";
import { useServerHome } from "@/components/settings/server-health";
import { SettingsPage } from "@/components/settings/settings-page";

/**
 * The owner reads the newest lines of Hermes's logs, each Bot's, and of Novogent's own server where
 * its installation keeps one: the log, the Bot, the lowest level and words to look for narrow them.
 */
export default function LogsScreen() {
  const { home = "primary" } = modelSearch(useLocalSearchParams());
  return <MachineLogs key={home} home={home} />;
}

function MachineLogs({ home }: { home: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { orpc } = useApi();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const selection = useServerHome(home);
  const view = useServerLog(selection);
  const { log } = view;
  const bots = useBotOptions(selection.bots);
  return (
    <SettingsPage
      title={t("settings.logs.title")}
      intro={t("settings.logs.intro")}
      actions={
        access.data?.superadmin && view.available ? (
          <IconButton
            testID="logs-refresh"
            icon={RefreshCw}
            variant="raised"
            label={t("settings.logs.refresh")}
            disabled={log.isFetching}
            onPress={view.refresh}
          />
        ) : undefined
      }
    >
      <OwnerOnly access={access} status={access}>
        {() => (
          <>
            <HomeChoice
              id="logs-home"
              choice={selection.choice}
              onChange={(next) => router.setParams({ home: next === "primary" ? undefined : next })}
            />
            {view.available ? (
              <>
                <Card>
                  <View className="gap-4 p-4">
                    <Select
                      testID="log-source"
                      label={t("settings.logs.source")}
                      value={view.source}
                      options={view.sources}
                      onChange={view.setSource}
                    />
                    {view.ofHermes ? (
                      <Select
                        testID="log-bot"
                        label={t("settings.logs.bot")}
                        value={view.botId}
                        options={bots}
                        onChange={view.setBot}
                      />
                    ) : null}
                    {view.ofHermes ? (
                      <Segmented
                        legend={t("settings.logs.level")}
                        value={view.level}
                        options={view.levels}
                        onChange={view.setLevel}
                      />
                    ) : null}
                    <Field
                      testID="log-search"
                      label={t("settings.logs.search")}
                      hint={t("settings.logs.searchHint")}
                      value={view.typed}
                      maxLength={200}
                      onChangeText={view.setTyped}
                      returnKeyType="search"
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                </Card>
                {view.failed ? (
                  <EmptyState title={t("settings.logs.failed")} />
                ) : !log.data ? (
                  <ListSkeleton rows={4} />
                ) : log.data.lines === null ? (
                  <EmptyState title={t("settings.logs.noServerLog")} />
                ) : log.data.lines.length === 0 ? (
                  <EmptyState title={t("settings.logs.empty")} />
                ) : (
                  <LogLines lines={log.data.lines} />
                )}
              </>
            ) : null}
          </>
        )}
      </OwnerOnly>
    </SettingsPage>
  );
}

/** The lines in their own scrolling box, opened at the newest; an error line is marked. */
function LogLines({ lines }: { lines: string[] }) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const box = useRef<ScrollView>(null);
  return (
    <Card>
      <ScrollView
        ref={box}
        testID="log-lines"
        nestedScrollEnabled
        accessibilityLabel={t("settings.logs.lines")}
        style={{ maxHeight: height * 0.7 }}
        contentContainerClassName="px-3 py-2"
        onContentSizeChange={() => box.current?.scrollToEnd({ animated: false })}
      >
        {lines.map((line, index) => (
          <Text
            // Lines repeat word for word, so their place is part of their key.
            key={`${index}:${line}`}
            size="caption"
            tone={isErrorLine(line) ? "danger" : "ink"}
            selectable
            style={MONO}
          >
            {line}
          </Text>
        ))}
      </ScrollView>
    </Card>
  );
}

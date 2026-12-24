import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Menu, type MenuAction } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import {
  FolderPlus,
  Menu as MenuIcon,
  Plus,
  Search,
  UserRoundPlus,
  UsersRound,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useShell } from "@/components/shell/shell-context";
import { TAB_ROOM } from "@/components/shell/tab-bar";
import { UpdateButton } from "@/components/update/button";
import { SecurityUpdateNotice } from "@/components/update/security";
import { go } from "@/lib/go";

import { ListFilter, RosterBody, Suggestion, TodayWork, useToday } from "./body";
import { useSectionActions } from "./list";

/** What a new thing in the list can be: a Bot, a group chat or a section. */
function NewButton() {
  const { t } = useTranslation();
  const { roster, groups } = useShell();
  const sections = useSectionActions();
  const [open, setOpen] = useState(false);
  const talks = roster.rows.filter((row) => row.can.message).length;
  const actions: MenuAction[] = [];
  if (roster.canMake)
    actions.push({
      label: t("shell.newBot"),
      icon: UserRoundPlus,
      onPress: () => go("/bots/new"),
    });
  if (talks > 1 && groups.status !== "unavailable")
    actions.push({
      label: t("groups.newGroup"),
      icon: UsersRound,
      onPress: () => go("/groups/new"),
    });
  if (roster.canSort)
    actions.push({
      label: t("shell.newSection"),
      icon: FolderPlus,
      onPress: () => sections.startNew(),
    });
  if (actions.length === 0) return null;
  return (
    <>
      <IconButton
        testID="new"
        icon={Plus}
        label={t("shell.newMenu")}
        variant="raised"
        onPress={() => setOpen(true)}
      />
      <Menu
        open={open}
        onClose={() => setOpen(false)}
        title={t("shell.newMenu")}
        actions={actions}
      />
    </>
  );
}

/** The list of Bots: the phone's home, and on an iPad the column beside an open chat. */
export function RosterPane() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { wide, openMenu, search, roster } = useShell();
  const today = useToday();
  const [pulled, setPulled] = useState(false);
  return (
    <ScrollView
      testID="roster"
      className="flex-1 bg-bg"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom + (wide ? 24 : TAB_ROOM + 24),
      }}
      refreshControl={
        <RefreshControl
          refreshing={pulled}
          onRefresh={() => {
            setPulled(true);
            roster.retry();
            setTimeout(() => setPulled(false), 700);
          }}
          progressViewOffset={insets.top}
        />
      }
    >
      <View className="w-full max-w-2xl gap-4 self-center">
        <View className="min-h-13 flex-row items-center justify-between px-4">
          {wide ? (
            <Text size="headline" accessibilityRole="header">
              {t("bots.title")}
            </Text>
          ) : (
            <IconButton
              testID="menu"
              icon={MenuIcon}
              label={t("shell.menu.open")}
              variant="raised"
              onPress={openMenu}
            />
          )}
          <View className="flex-row gap-2">
            {wide ? null : (
              <IconButton
                testID="search"
                icon={Search}
                label={t("palette.open")}
                variant="raised"
                onPress={search}
              />
            )}
            <UpdateButton />
            <NewButton />
          </View>
        </View>
        {wide ? null : (
          <View className="px-5">
            <Text size="footnote" tone="ink-2">
              {today}
            </Text>
            <Text size="large" accessibilityRole="header">
              {t("bots.title")}
            </Text>
          </View>
        )}
        <View className="gap-4 px-4">
          <SecurityUpdateNotice />
          <TodayWork />
        </View>
        <ListFilter />
        <View className="gap-4 px-4">
          <RosterBody />
          <Suggestion />
        </View>
      </View>
    </ScrollView>
  );
}

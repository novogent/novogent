import {
  knownMenu,
  MORE_TITLES,
  moreSections,
  railAppAt,
  railAppPage,
  type RailEntry,
  railLayout,
  railPageAt,
} from "@novogent/core";
import { useHeadcount, useRailMenu, useWaiting } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { useGlobalSearchParams, usePathname } from "expo-router";
import {
  ChevronDown,
  ChevronsUpDown,
  ChevronUp,
  Ellipsis,
  type LucideIcon,
  MessagesSquare,
  PanelTop,
  Search,
  Settings,
} from "lucide-react-native";
import { type ReactNode, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { WorkspaceMark } from "@/components/marks";
import { SecurityUpdateRow } from "@/components/update/security";
import { backTo, go, type Path } from "@/lib/go";
import { useSession } from "@/lib/session";

import { AccountSheet } from "./account-sheet";
import { CountPill } from "./count";
import { MENU_LACKS, PAGE_ICONS } from "./page-icons";
import { useShell } from "./shell-context";

/** One row of the menu: its icon, its name while the menu is open, and what waits there. */
function Item({
  icon,
  art,
  name,
  current = false,
  count = 0,
  folded,
  under = false,
  spoken,
  end,
  onPress,
  testID,
}: {
  icon?: LucideIcon;
  /** A drawn icon in the place of `icon`. */
  art?: (color: string) => ReactNode;
  name: string;
  current?: boolean;
  count?: number;
  folded: boolean;
  /** A page of the app above it. */
  under?: boolean;
  /** What the count says in words. */
  spoken?: string;
  end?: ReactNode;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityLabel={[name, count > 0 ? spoken : null].filter(Boolean).join(", ")}
      accessibilityState={{ selected: current }}
      onPress={onPress}
      className={`min-h-11 flex-row items-center gap-3 rounded-full ${folded ? "size-11 justify-center self-center" : "px-3"} ${under ? "ps-11" : ""} ${under && current ? "bg-fill-2" : ""}`}
    >
      {art ? (
        art(current ? "--color-highlight" : "--color-ink-2")
      ) : icon ? (
        <Icon icon={icon} size={19} tone={current ? "highlight" : "ink-2"} />
      ) : null}
      {folded ? (
        <View className="absolute end-0 top-0">
          <CountPill count={count} />
        </View>
      ) : (
        <>
          <Text
            size="subhead"
            tone={current ? "ink" : under ? "ink-2" : "ink"}
            strong={current}
            numberOfLines={2}
            className="flex-1"
          >
            {name}
          </Text>
          <CountPill count={count} />
          {end}
        </>
      )}
    </Pressable>
  );
}

const Line = () => <View className="mx-2 my-2 h-px bg-line" />;

/**
 * The menu, on the frame's black: the workspace and the person, search, the chats, the pages in the
 * person's order, every other page under More, and Settings. The phone opens it over a page; an
 * iPad keeps it beside the page, folded to its icons until there is room for their names.
 */
export function MenuList({ folded = false, onLeave }: { folded?: boolean; onLeave?: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const { view } = useGlobalSearchParams<{ view?: string }>();
  const shell = useShell();
  const menu = useRailMenu(MENU_LACKS);
  const { count: waiting } = useWaiting(shell);
  const [more, setMore] = useState(false);
  const [account, setAccount] = useState(false);
  const app = railAppAt(path);
  const here = app
    ? `/apps/${app.name}`
    : path === "/company/views" && view
      ? `/company/views?view=${encodeURIComponent(view)}`
      : railPageAt(path);
  const layout = useMemo(
    () => knownMenu(menu.layout, new Set(menu.entries.map((entry) => entry.id))),
    [menu.layout, menu.entries],
  );
  const shown = railLayout(menu.entries, layout, Infinity, app?.name ?? null, folded);
  const unread = shell.roster.unreadCount + shell.groups.unread.size;
  const chats = path === "/" || /^\/(bots\/(?!new$|from-link$)[^/]+|groups\/)/.test(path);

  const open = (to: Path, below = false) => {
    onLeave?.();
    if (below) backTo(to);
    else go(to);
  };

  const row = (entry: RailEntry) => {
    const name =
      entry.kind === "app"
        ? entry.app.title
        : entry.kind === "view"
          ? entry.view.title
          : t(entry.label);
    const pages = entry.kind === "app" && app?.name === entry.app.name ? entry.app.pages : [];
    const page = app && entry.kind === "app" ? railAppPage(entry.app.pages, app.page) : null;
    return (
      <View key={entry.id}>
        <Item
          testID={`menu-${entry.id}`}
          icon={entry.kind === "page" ? PAGE_ICONS[entry.id] : PanelTop}
          art={
            entry.kind === "app"
              ? (color) => <AppIcon mask={entry.app.iconMask} size={19} color={color} />
              : undefined
          }
          name={name}
          current={here === entry.to}
          count={entry.id === "waiting" ? waiting : 0}
          spoken={t("shell.badge.waiting", { count: waiting })}
          folded={folded}
          onPress={() => open(entry.to as Path)}
        />
        {folded
          ? null
          : pages.map((each) => (
              <Item
                key={each.path}
                name={each.title}
                under
                current={page === each.path}
                folded={false}
                onPress={() => open(`${entry.to}/${each.path}` as Path)}
              />
            ))}
      </View>
    );
  };

  return (
    <View
      style={{ paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) }}
      className={`flex-1 ${folded ? "px-1.5" : "px-3"}`}
    >
      <Head folded={folded} onPress={() => setAccount(true)} />
      <Line />
      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        <Item
          testID="menu-search"
          icon={Search}
          name={t("palette.open")}
          folded={folded}
          onPress={() => {
            onLeave?.();
            shell.search();
          }}
        />
        <Item
          testID="menu-chats"
          icon={MessagesSquare}
          name={t("shell.rail.chats")}
          current={chats}
          count={unread}
          spoken={t("shell.badge.unread", { count: unread })}
          folded={folded}
          onPress={() => open("/", true)}
        />
        {shown.groups.map(({ index, title, rows }) => (
          <View key={index}>
            {title ? (
              <Text size="footnote" tone="ink-2" strong className="px-3 pt-4 pb-1">
                {title}
              </Text>
            ) : null}
            {rows.map(({ entry }) => row(entry))}
          </View>
        ))}
        {shown.more.length > 0 ? (
          <Item
            testID="menu-more"
            icon={Ellipsis}
            name={t("shell.rail.more")}
            folded={folded}
            end={<Icon icon={more ? ChevronUp : ChevronDown} size={16} tone="ink-3" />}
            onPress={() => setMore((was) => !was)}
          />
        ) : null}
        {more
          ? moreSections(shown.more).map((section) => (
              <View key={section.id}>
                {folded ? (
                  <Line />
                ) : (
                  <Text size="footnote" tone="ink-2" strong className="px-3 pt-3 pb-1">
                    {t(MORE_TITLES[section.id])}
                  </Text>
                )}
                {section.entries.map(row)}
              </View>
            ))
          : null}
      </ScrollView>
      <Line />
      <SecurityUpdateRow folded={folded} onOpen={() => open("/settings/server")} />
      <Item
        testID="menu-settings"
        icon={Settings}
        name={t("settings.title")}
        current={path.startsWith("/settings")}
        folded={folded}
        onPress={() => open("/settings")}
      />
      <AccountSheet
        open={account}
        onClose={() => setAccount(false)}
        onLeave={() => {
          setAccount(false);
          onLeave?.();
        }}
      />
    </View>
  );
}

/** The open workspace and who works in it; its press shows the workspaces and the person. */
function Head({ folded, onPress }: { folded: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const { orpc } = useSession();
  const look = useQuery({
    ...orpc.company.appearance.queryOptions(),
    meta: { ownErrorState: true },
  }).data;
  const headcount = useHeadcount();
  const name = look?.name ?? t("shell.company");
  return (
    <Pressable
      testID="menu-account"
      accessibilityLabel={t("shell.companies.button", {
        name: [name, headcount].filter(Boolean).join(" "),
      })}
      onPress={onPress}
      className={`min-h-14 flex-row items-center gap-3 rounded-xl ${folded ? "justify-center" : "px-2"}`}
    >
      <WorkspaceMark look={look ?? null} size={40} />
      {folded ? null : (
        <>
          <View className="flex-1">
            <Text size="title" numberOfLines={1}>
              {name}
            </Text>
            {headcount ? (
              <Text size="caption" tone="ink-2" numberOfLines={1}>
                {headcount}
              </Text>
            ) : null}
          </View>
          <Icon icon={ChevronsUpDown} tone="ink-2" />
        </>
      )}
    </Pressable>
  );
}

import {
  type RosterFilter,
  speechLanguageOf,
  useAppearance,
  useGroups,
  useRoster,
  useRosterLayout,
} from "@novogent/core";
import {
  type Naming,
  useCompanyLive,
  useCompanyZone,
  useWaitingRequests,
} from "@novogent/core/queries";
import { type Language, useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useGlobalSearchParams, usePathname } from "expo-router";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { View } from "react-native";
import { ScopedTheme } from "uniwind";

import { BotLooks } from "@/components/bot-face";
import { IncomingCallLayer } from "@/components/call/incoming";
import { GiveTaskSheet } from "@/components/give-task/give-task-sheet";
import { PageProofsLayer } from "@/components/page-proofs/layer";
import { SearchSheet } from "@/components/palette/search-sheet";
import { RosterPane } from "@/components/roster/pane";
import { SideSheet, useSidePull } from "@/components/side-sheet";
import { useInFront, useOnline, useRoomy, useWide } from "@/lib/device";
import { useAccountAppearance, useReaderZone } from "@/lib/preferences";
import { NotificationsLayer } from "@/lib/push-layer";
import { touched } from "@/lib/push-presence";
import { useSession } from "@/lib/session";
import { useWorkProgress } from "@/lib/work-progress";

import { MenuList } from "./menu";
import { ShellContext, type ShellState } from "./shell-context";

/** The Bot or group whose pages are open, by the page's address. */
const placeOf = (path: string, kind: "bots" | "groups") => {
  const id = new RegExp(`^/${kind}/([^/]+)`).exec(path)?.[1];
  return id && id !== "new" && id !== "from-link" ? id : null;
};

/**
 * The signed-in app around its pages: the live roster and groups every screen reads, the person's
 * choices, and the sheets that open over any page. An iPad keeps the menu and, on the chat pages,
 * the list of Bots beside the page, which stays the same element at any width, so turning the iPad
 * loses nothing that is open in it.
 */
export function Shell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { client, storage } = useSession();
  const path = usePathname();
  const { topic } = useGlobalSearchParams<{ topic?: string }>();
  const front = useInFront();
  const online = useOnline();
  const wide = useWide();
  const roomy = useRoomy();
  const selectedId = placeOf(path, "bots");
  const selectedGroup = placeOf(path, "groups");
  const onChat = selectedId !== null && path === `/bots/${selectedId}` && !topic;
  const roster = useRoster({
    client,
    storage,
    viewing: front && onChat ? selectedId : null,
    online,
    keep: true,
  });
  const groups = useGroups({ client, viewing: front ? selectedGroup : null });
  const access = useWaitingRequests();
  const appearance = useAppearance({ client, storage, visible: front });
  useAccountAppearance(appearance);
  useReaderZone(appearance, front);
  useCompanyZone();
  useCompanyLive();
  useWorkProgress();
  const layout = useRosterLayout(roster, appearance);
  const [naming, setNaming] = useState<Naming | null>(null);
  const [listFilter, setListFilter] = useState<RosterFilter>("all");
  const [menu, setMenu] = useState(false);
  const [searching, setSearching] = useState(false);
  const [giving, setGiving] = useState(false);
  const [giveTo, setGiveTo] = useState<string | null>(null);
  const openMenu = useCallback(() => setMenu(true), []);
  const closeMenu = useCallback(() => setMenu(false), []);
  const menuPull = useSidePull();
  const search = useCallback(() => setSearching(true), []);
  const giveTask = useCallback((botId?: string) => {
    setGiveTo(botId ?? null);
    setGiving(true);
  }, []);
  const { speechLanguage } = appearance.appearance;
  const spoken = speechLanguageOf(speechLanguage, i18n.language as Language);

  const looks = useMemo(
    () =>
      new Map(
        roster.rows.map(({ id, bot }) => [
          id,
          { avatar: bot.avatar, image: bot.image, hue: hueForBot(bot) },
        ]),
      ),
    [roster.rows],
  );
  const shell = useMemo<ShellState>(
    () => ({
      roster,
      layout,
      groups,
      access,
      appearance,
      spoken,
      selectedId,
      selectedGroup,
      naming,
      setNaming,
      listFilter,
      setListFilter,
      wide,
      openMenu,
      closeMenu,
      menuPull,
      giveTask,
      search,
    }),
    [
      roster,
      layout,
      groups,
      access,
      appearance,
      spoken,
      selectedId,
      selectedGroup,
      naming,
      listFilter,
      wide,
      openMenu,
      closeMenu,
      menuPull,
      giveTask,
      search,
    ],
  );
  const chats = path === "/" || selectedId !== null || selectedGroup !== null;

  return (
    <ShellContext.Provider value={shell}>
      <BotLooks.Provider value={looks}>
        <View className="flex-1 flex-row bg-bg" onTouchStart={touched}>
          {wide ? (
            <ScopedTheme theme="dark">
              <View className={`bg-frame ${roomy ? "w-72" : "w-16"}`}>
                <MenuList folded={!roomy} />
              </View>
            </ScopedTheme>
          ) : null}
          {wide && chats ? (
            <View className="w-80 border-e border-line">
              <RosterPane />
            </View>
          ) : null}
          <View key="page" className="flex-1">
            {children}
          </View>
        </View>
        {wide ? null : (
          <SideSheet open={menu} onClose={closeMenu} label={t("shell.menu.title")} pull={menuPull}>
            <MenuList onLeave={closeMenu} />
          </SideSheet>
        )}
        <SearchSheet open={searching} onClose={() => setSearching(false)} />
        <GiveTaskSheet open={giving} onClose={() => setGiving(false)} botId={giveTo} />
        <NotificationsLayer roster={roster} />
        <IncomingCallLayer />
        <PageProofsLayer />
      </BotLooks.Provider>
    </ShellContext.Provider>
  );
}

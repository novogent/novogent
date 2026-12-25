import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Page } from "@novogent/ui-native/components/page";
import { useNavigation } from "expo-router";
import { Menu, Search } from "lucide-react-native";
import { type ComponentProps, type ReactNode, useEffect } from "react";

import { SideEdge } from "@/components/side-sheet";

import { useShell } from "./shell-context";
import { TAB_ROOM, TabBar } from "./tab-bar";

/** Opens the phone's menu from the start of a tab page's bar. */
export function MenuButton() {
  const { t } = useTranslation();
  const { openMenu } = useShell();
  return (
    <IconButton
      testID="menu"
      icon={Menu}
      label={t("shell.menu.open")}
      variant="raised"
      onPress={openMenu}
    />
  );
}

/**
 * A phone's page that has the menu's button: a pull from its start edge opens the menu too. On a
 * pushed page iOS would go back from that edge, and the menu's button stands in Back's place.
 */
export function MenuEdge({ pushed = false, children }: { pushed?: boolean; children: ReactNode }) {
  const { openMenu, closeMenu, menuPull } = useShell();
  const navigation = useNavigation();
  useEffect(() => {
    if (!pushed) return;
    navigation.setOptions({ gestureEnabled: false });
    return () => navigation.setOptions({ gestureEnabled: true });
  }, [navigation, pushed]);
  return (
    <SideEdge pull={menuPull} onOpen={openMenu} onClose={closeMenu}>
      {children}
    </SideEdge>
  );
}

/** Opens the search over everything, at the end of a tab page's bar. */
export function SearchButton() {
  const { t } = useTranslation();
  const { search } = useShell();
  return (
    <IconButton
      testID="search"
      icon={Search}
      label={t("palette.open")}
      variant="raised"
      onPress={search}
    />
  );
}

/**
 * A page the phone's tabs reach: its bar opens the menu in place of Back and ends with search, then
 * the page's own actions, and its end clears the tabs. On an iPad, whose menu and search stand
 * beside every page, it is a plain page.
 */
export function TabPage({
  search,
  actions,
  onBack,
  below = 0,
  pushed = false,
  ...page
}: ComponentProps<typeof Page> & {
  /** The page's own search in place of the one over everything, or null for none. */
  search?: ReactNode;
  /** The page is a screen beside the tabs, not one of theirs, so it draws the tabs itself. */
  pushed?: boolean;
}) {
  const { wide } = useShell();
  if (wide) return <Page {...page} onBack={onBack} actions={actions} below={below} />;
  return (
    <MenuEdge pushed={pushed}>
      <Page
        {...page}
        start={<MenuButton />}
        actions={
          <>
            {search === undefined ? <SearchButton /> : search}
            {actions}
          </>
        }
        below={TAB_ROOM + below}
      />
      {pushed ? <TabBar pushed /> : null}
    </MenuEdge>
  );
}

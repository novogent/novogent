import {
  type BotScreen,
  type PalettePage,
  type PaletteTarget,
  parseLanguage,
  parseTheme,
  type Theme,
} from "@novogent/core";
import { useStopBot } from "@novogent/core/queries";
import { languages, useTranslation } from "@novogent/i18n";
import {
  AlarmClock,
  AlarmClockPlus,
  BookMarked,
  Building2,
  HardDrive,
  History,
  House,
  Info,
  KeyRound,
  Languages,
  LayoutGrid,
  ListFilter,
  LogOut,
  type LucideIcon,
  Moon,
  NotebookPen,
  Plus,
  ScrollText,
  Server,
  Settings,
  Smartphone,
  Sparkles,
  Square,
  Sun,
  UserRound,
  UserRoundPlus,
  Users,
} from "lucide-react-native";
import { Uniwind, useUniwind } from "uniwind";

import { useShell } from "@/components/shell/shell-context";
import { backTo, go, type Path } from "@/lib/go";
import { speak } from "@/lib/preferences";
import { useSession } from "@/lib/session";

const PAGES: Record<PalettePage, { to: Path; icon: LucideIcon }> = {
  home: { to: "/", icon: House },
  bots: { to: "/bots", icon: LayoutGrid },
  routines: { to: "/routines", icon: AlarmClock },
  settings: { to: "/settings", icon: Settings },
  models: { to: "/settings/models", icon: Sparkles },
  localModels: { to: "/settings/local-models", icon: HardDrive },
  server: { to: "/settings/server", icon: Server },
  about: { to: "/settings/about", icon: Info },
  invitations: { to: "/invitations", icon: Users },
  company: { to: "/company", icon: Building2 },
  policy: { to: "/company/policy", icon: ScrollText },
  rules: { to: "/company/rules", icon: NotebookPen },
  changes: { to: "/settings/changes", icon: History },
};

const SCREENS: Record<BotScreen, { to: string; icon: LucideIcon }> = {
  about: { to: "about", icon: UserRound },
  routines: { to: "routines", icon: AlarmClock },
  newRoutine: { to: "routines?new=true", icon: AlarmClockPlus },
  memory: { to: "memory", icon: BookMarked },
  abilities: { to: "abilities", icon: Sparkles },
  connections: { to: "connections", icon: LayoutGrid },
  passwords: { to: "passwords", icon: KeyRound },
};

const THEMES: Record<Theme, LucideIcon> = { system: Smartphone, light: Sun, dark: Moon };

/** The icon of a row that draws no Bot's face. */
export function paletteIcon(target: PaletteTarget): LucideIcon {
  switch (target.kind) {
    case "page":
      return PAGES[target.page].icon;
    case "botScreen":
      return SCREENS[target.screen].icon;
    case "theme":
      return THEMES[target.theme];
    case "stop":
      return Square;
    case "newBot":
      return UserRoundPlus;
    case "editMenu":
      return ListFilter;
    case "signOut":
      return LogOut;
    case "language":
      return Languages;
    default:
      return Plus;
  }
}

/** The page a row opens, or null for one that does something where the person is. */
export function paletteAddress(target: PaletteTarget): Path | null {
  switch (target.kind) {
    case "page":
      return PAGES[target.page].to;
    case "chat": {
      const search = new URLSearchParams();
      if (target.topic) search.set("topic", target.topic);
      if (target.seek) search.set("seek", target.seek);
      const query = search.toString();
      return `/bots/${target.botId}${query ? `?${query}` : ""}`;
    }
    case "botScreen":
      return `/bots/${target.botId}/${SCREENS[target.screen].to}`;
    case "routine":
      return `/bots/${target.botId}/routines/${encodeURIComponent(target.routineId)}`;
    case "newBot":
      return "/bots/new";
    default:
      return null;
  }
}

/** Opens a row's page; the tabs' own pages are gone back to rather than laid over the open one. */
export const openPalettePage = (to: Path) =>
  to === "/" || to === "/company" ? backTo(to) : go(to);

/** The theme and the language as the app shows them now. */
export function usePreferences(): { theme: Theme; language: string } {
  const { theme, hasAdaptiveThemes } = useUniwind();
  const { i18n } = useTranslation();
  return { theme: hasAdaptiveThemes ? "system" : parseTheme(theme), language: i18n.language };
}

/** Does what a row without a page says. */
export function useRunTarget({ editMenu }: { editMenu: () => void }) {
  const { roster, giveTask } = useShell();
  const { signOut } = useSession();
  const stop = useStopBot(roster.rows);
  return (target: PaletteTarget): void => {
    switch (target.kind) {
      case "giveTask":
        return giveTask();
      case "editMenu":
        return editMenu();
      case "stop":
        return stop(target.botId);
      case "theme":
        return Uniwind.setTheme(target.theme);
      case "language": {
        const language = parseLanguage(target.language, languages);
        if (language) void speak(language);
        return;
      }
      case "signOut":
        return void signOut();
    }
  };
}

import {
  RAIL_PAGES,
  type BotScreen,
  type PaletteFilter,
  type PalettePage,
  type PaletteTarget,
  type TextSize,
  type Theme,
} from "@novogent/core";
import { usePaletteEntries as useSharedEntries } from "@novogent/core/queries";
import {
  AlarmClock,
  AlarmClockPlus,
  ArrowLeftRight,
  BookMarked,
  Eye,
  FileCheck,
  HardDrive,
  HandHelping,
  History,
  House,
  KeyRound,
  Keyboard,
  Languages,
  LayoutGrid,
  ListFilter,
  LogOut,
  Mail,
  MessagesSquare,
  Monitor,
  Moon,
  NotebookPen,
  Plus,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Type,
  UserRound,
  UserRoundPlus,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";

import { useBotMachines } from "@/components/roster/machines";
import { SETTINGS_SECTIONS } from "@/components/settings/sections";
import { PAGE_ICONS as MENU_ICONS } from "@/components/shell/page-icons";
import { useShell } from "@/components/shell/shell-context";

type OtherPage = Exclude<PalettePage, `${"menu" | "section"}.${string}`>;

const OTHER_ICONS: Record<OtherPage, LucideIcon> = {
  home: House,
  settings: Settings,
  people: Users,
  handedOver: FileCheck,
  bringOver: MessagesSquare,
  colleagues: HandHelping,
  transfer: ArrowLeftRight,
  writing: NotebookPen,
  mailAddresses: Mail,
  localModels: HardDrive,
  logs: ScrollText,
  changes: History,
};

/** A page keeps the icon the menu or the settings list gives it. */
const PAGE_ICONS = new Map<string, LucideIcon>([
  ...RAIL_PAGES.map(({ id }) => [`menu.${id}`, MENU_ICONS[id]] as const),
  ...SETTINGS_SECTIONS.map(({ id, icon }) => [`section.${id}`, icon] as const),
  ...Object.entries(OTHER_ICONS),
]);

const SCREEN_ICONS: Record<BotScreen, LucideIcon> = {
  about: UserRound,
  following: Eye,
  routines: AlarmClock,
  newRoutine: AlarmClockPlus,
  memory: BookMarked,
  abilities: Sparkles,
  connections: LayoutGrid,
  passwords: KeyRound,
  mail: Mail,
  meetings: Video,
  conversations: MessagesSquare,
};

const THEME_ICONS: Record<Theme, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };

/** The icon of a row that draws no Bot's face. */
export function paletteIcon(target: PaletteTarget): LucideIcon {
  switch (target.kind) {
    case "page":
      return PAGE_ICONS.get(target.page) ?? Settings;
    case "setting":
      return SlidersHorizontal;
    case "botScreen":
      return SCREEN_ICONS[target.screen];
    case "theme":
      return THEME_ICONS[target.theme];
    case "stop":
      return Square;
    case "newBot":
      return UserRoundPlus;
    case "editMenu":
      return ListFilter;
    case "shortcuts":
      return Keyboard;
    case "signOut":
      return LogOut;
    case "textSize":
      return Type;
    case "language":
      return Languages;
    default:
      return Plus;
  }
}

/** The palette's entries for `query`, from the open roster. */
export function usePaletteEntries(options: {
  open: boolean;
  query: string;
  filter: PaletteFilter;
  theme: Theme;
  textSize: TextSize;
  language: string;
  keyboard: boolean;
}) {
  const { roster, selectedId } = useShell();
  const machines = useBotMachines();
  return useSharedEntries({ ...options, roster, selectedId, machines });
}

import type { BotScreen, PalettePage, PaletteTarget, TextSize, Theme } from "@novogent/core";
import { usePaletteEntries as useSharedEntries } from "@novogent/core/queries";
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
  Keyboard,
  Languages,
  LayoutGrid,
  ListFilter,
  LogOut,
  Monitor,
  Moon,
  NotebookPen,
  Plus,
  ScrollText,
  Server,
  Settings,
  Sparkles,
  Square,
  Sun,
  Type,
  UserRound,
  UserRoundPlus,
  Users,
  type LucideIcon,
} from "lucide-react";

import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";

const PAGE_ICONS: Record<PalettePage, LucideIcon> = {
  home: House,
  bots: LayoutGrid,
  routines: AlarmClock,
  settings: Settings,
  models: Sparkles,
  localModels: HardDrive,
  server: Server,
  about: Info,
  invitations: Users,
  company: Building2,
  policy: ScrollText,
  rules: NotebookPen,
  changes: History,
};

const SCREEN_ICONS: Record<BotScreen, LucideIcon> = {
  about: UserRound,
  routines: AlarmClock,
  newRoutine: AlarmClockPlus,
  memory: BookMarked,
  abilities: Sparkles,
  connections: LayoutGrid,
  passwords: KeyRound,
};

const THEME_ICONS: Record<Theme, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };

/** The icon of a row that draws no Bot's face. */
export function paletteIcon(target: PaletteTarget): LucideIcon {
  switch (target.kind) {
    case "page":
      return PAGE_ICONS[target.page];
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
  theme: Theme;
  textSize: TextSize;
  language: string;
  keyboard: boolean;
}) {
  const { roster, selectedId } = useShell();
  const machines = useBotMachines();
  return useSharedEntries({ ...options, roster, selectedId, machines });
}

import type { MenuPage } from "@novogent/api/schemas/menu";
import {
  Activity,
  BookOpen,
  CalendarClock,
  ChartPie,
  ClipboardList,
  Database,
  FolderOpen,
  GalleryVerticalEnd,
  Gauge,
  Gavel,
  Goal,
  Inbox,
  LayoutGrid,
  Network,
  NotebookPen,
  NotebookText,
  PanelTop,
  PanelsTopLeft,
  ScrollText,
  Shapes,
  SquareKanban,
  type LucideIcon,
} from "lucide-react-native";

/** What each page of the menu is drawn with. */
export const PAGE_ICONS: Record<MenuPage, LucideIcon> = {
  waiting: Inbox,
  bots: LayoutGrid,
  board: SquareKanban,
  routines: CalendarClock,
  files: FolderOpen,
  workspace: PanelsTopLeft,
  decisions: Gavel,
  goals: Goal,
  organization: Network,
  reports: NotebookText,
  budget: ChartPie,
  policy: ScrollText,
  rules: NotebookPen,
  memory: BookOpen,
  data: Database,
  views: PanelTop,
  apps: Shapes,
  plan: ClipboardList,
  templates: GalleryVerticalEnd,
  usage: Gauge,
  activity: Activity,
};

/** Pages of the menu the phone app does not have yet. */
export const MENU_LACKS: readonly MenuPage[] = ["activity"];

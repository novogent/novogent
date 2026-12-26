import { type AppPage, type AppPageKind, PAGE_TITLES } from "@novogent/core";
import { panelApp, useApi, useNamesOfBots, usePanelFile } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlarmClock,
  Archive,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Blocks,
  Bot,
  Brain,
  Database,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Cpu,
  Eye,
  FileText,
  Folder,
  Globe,
  HandHelping,
  HardDrive,
  History,
  House,
  Inbox,
  Info,
  KeyRound,
  LayoutGrid,
  LayoutTemplate,
  Link2,
  ListChecks,
  Mail,
  MessageCircle,
  MessagesSquare,
  Monitor,
  Network,
  NotebookPen,
  Plus,
  Scale,
  ScrollText,
  Send,
  Server,
  Settings,
  Shield,
  SquareKanban,
  Store,
  Target,
  Trash2,
  Users,
  UserRound,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react-native";
import type { ReactNode } from "react";
import { I18nManager, View } from "react-native";

import { AppIcon } from "@/components/app-icon";
import { useShell } from "@/components/shell/shell-context";
import { go, type Path } from "@/lib/go";

import { useGround } from "./ground";

const ICONS: Record<AppPageKind, LucideIcon> = {
  home: House,
  waiting: Inbox,
  bots: Bot,
  "bots-new": Plus,
  "bots-from-link": Link2,
  "bring-over": MessagesSquare,
  colleagues: HandHelping,
  settings: Settings,
  "settings-setup": ListChecks,
  "settings-company": Building2,
  "settings-notifications": Bell,
  "settings-notifications-device": Bell,
  "settings-remote-access": Globe,
  "settings-backups": Archive,
  "settings-logs": ScrollText,
  "settings-profile": UserRound,
  "settings-writing": NotebookPen,
  "settings-mail": Mail,
  "settings-models": Cpu,
  "settings-local-models": HardDrive,
  "settings-memory": Brain,
  "settings-notifications-bots": Bell,
  "settings-security": Shield,
  "settings-server": Server,
  "settings-transfer": ArrowLeftRight,
  "settings-about": Info,
  "settings-changes": History,
  "settings-deleted": Trash2,
  company: Building2,
  "company-budget": Wallet,
  "company-usage": BarChart3,
  "company-activity": Activity,
  "company-policy": ScrollText,
  "company-rules": NotebookPen,
  "company-goals": Target,
  "company-organization": Network,
  "company-decisions": Scale,
  "company-decision": Scale,
  "company-reports": FileText,
  "company-report": FileText,
  "company-scorecard": BarChart3,
  "company-memory": Brain,
  "company-data": Database,
  "company-memory-team": Brain,
  "company-views": LayoutTemplate,
  "company-apps": Blocks,
  app: Blocks,
  "company-plan": ClipboardList,
  "company-templates": Store,
  board: SquareKanban,
  "board-card": SquareKanban,
  files: Folder,
  file: FileText,
  "files-handed-over": Inbox,
  "file-handed": Inbox,
  routines: AlarmClock,
  "routines-ready": AlarmClock,
  people: Users,
  "groups-new": Plus,
  group: MessagesSquare,
  bot: MessageCircle,
  "bot-about": UserRound,
  "bot-abilities": Wrench,
  "bot-actions": History,
  "bot-computer": Monitor,
  "bot-connections": LayoutGrid,
  "bot-conversations": MessagesSquare,
  "bot-conversation": MessagesSquare,
  "bot-following": Eye,
  "bot-mail": Mail,
  "bot-meetings": NotebookPen,
  "bot-meeting": NotebookPen,
  "bot-memory": Brain,
  "bot-messaging": Send,
  "bot-passwords": KeyRound,
  "bot-routines": AlarmClock,
  "bot-routine": AlarmClock,
  "bot-rules": NotebookPen,
  "bot-settings": Settings,
};

/** Opens the page inside Novogent, a company app over the chat where the chat can show it. */
function useOpen(page: AppPage) {
  const beside = usePanelFile();
  return () => {
    const app = beside && panelApp(page);
    if (app) beside(app);
    else go(page.path as Path);
  };
}

/** The app a card names, once the list that the menu keeps warm holds it. */
function useLinkedApp(page: AppPage) {
  const { orpc } = useApi();
  const name = panelApp(page)?.name;
  const apps = useQuery({
    ...orpc.apps.list.queryOptions(),
    enabled: name !== undefined,
    meta: { ownErrorState: true },
  });
  return name === undefined ? undefined : apps.data?.find((app) => app.name === name);
}

const Onward = ({ size = 16 }: { size?: number }) => (
  <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={size} />
);

/** A button that opens a page of the app, as a chat's event line ends. */
export function PageButton({ page, children }: { page: AppPage; children: string }) {
  const open = useOpen(page);
  return (
    <Pressable
      testID={`page-link-${page.kind}`}
      accessibilityRole="link"
      accessibilityLabel={children}
      onPress={open}
      className="min-h-control-md flex-row items-center justify-center gap-0.5 rounded-full px-3 py-2"
    >
      <Text size="subhead" strong className="shrink">
        {children}
      </Text>
      <Onward />
    </Pressable>
  );
}

/** A link in a reply to a page of the app; it is words, so it stands inside a line of them. */
export function PageLink({ page, children }: { page: AppPage; children: ReactNode }) {
  const open = useOpen(page);
  return (
    <Text accessibilityRole="link" onPress={open} className={useGround().link}>
      {children}
    </Text>
  );
}

/**
 * A paragraph that is one link to a page of the app, as a card that opens it: the page's name
 * in the person's language (with the Bot's name for a Bot's page), and the words the Bot linked.
 */
export function PageCard({
  page,
  label,
  children,
}: {
  page: AppPage;
  /** The link's own words, as plain text. */
  label: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const botName = useNamesOfBots(useShell().roster.rows);
  const open = useOpen(page);
  const app = useLinkedApp(page);
  const bot = page.botId ? botName(page.botId) : null;
  // A Bot page's own title names the Bot ("What Ada remembers"); the others get it in front.
  const named = app?.title ?? t(PAGE_TITLES[page.kind], { name: bot ?? "" });
  const name = bot && !named.includes(bot) ? `${bot} · ${named}` : named;
  // Link words that only repeat the page's name add nothing under it.
  const repeats = label.trim().toLocaleLowerCase() === name.toLocaleLowerCase();
  return (
    <Pressable
      testID={`page-card-${page.kind}`}
      accessibilityRole="link"
      accessibilityLabel={repeats ? name : `${name}, ${label}`}
      onPress={open}
      className="min-h-14 flex-row items-center gap-3 rounded-xl bg-fill-1 px-3 py-2"
    >
      <View className="size-8 items-center justify-center rounded-md bg-accent-soft">
        {app ? (
          <AppIcon mask={app.iconMask} size={16} color="--color-ink" />
        ) : (
          <Icon icon={ICONS[page.kind]} size={16} />
        )}
      </View>
      <View className="shrink grow">
        <Text size="subhead" strong numberOfLines={2}>
          {name}
        </Text>
        {repeats ? null : (
          <Text size="footnote" tone="ink-2" numberOfLines={2}>
            {children}
          </Text>
        )}
      </View>
      <Onward />
    </Pressable>
  );
}

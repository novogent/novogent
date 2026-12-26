import { type AppPage, type AppPageKind, PAGE_TITLES } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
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
} from "lucide-react";
import type { MouseEvent, ReactNode } from "react";

import { AppIcon } from "@/components/apps/app-icon";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

import { openBeside, panelApp, usePanelFile } from "./panel-file";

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

/**
 * Opens the page inside Novogent, a company app in the chat's panel where there is one; a modified
 * click keeps the link's own behaviour (a new tab).
 */
function useOpen(page: AppPage) {
  const router = useRouter();
  const beside = usePanelFile();
  return (event: MouseEvent<HTMLAnchorElement>) => {
    const app = beside && panelApp(page);
    if (app) return openBeside(event, beside, app);
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    router.history.push(page.path);
  };
}

/** The app a card names, once the list that the menu keeps warm holds it. */
function useLinkedApp(page: AppPage) {
  const name = panelApp(page)?.name;
  const apps = useQuery({
    ...orpc.apps.list.queryOptions(),
    enabled: name !== undefined,
    meta: { ownErrorState: true },
  });
  return name === undefined ? undefined : apps.data?.find((app) => app.name === name);
}

/** A button-styled link that opens a page of the app, as a chat's event line ends. */
export function PageButton({ page, children }: { page: AppPage; children: ReactNode }) {
  const open = useOpen(page);
  return (
    <a
      href={page.path}
      onClick={open}
      data-page-link={page.kind}
      className={cn(buttonVariants({ variant: "accent" }), "gap-0.5 px-3 no-underline")}
    >
      {children}
      <ChevronRight aria-hidden />
    </a>
  );
}

/** A link in a reply to a page of the app. */
export function PageLink({ page, children }: { page: AppPage; children: ReactNode }) {
  const open = useOpen(page);
  return (
    <a
      href={page.path}
      onClick={open}
      data-page-link={page.kind}
      className="text-accent underline decoration-[color-mix(in_oklab,var(--ng-accent)_35%,transparent)] underline-offset-3 hover:decoration-accent"
    >
      {children}
    </a>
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
  const botName = useBotNames();
  const open = useOpen(page);
  const Icon = ICONS[page.kind];
  const app = useLinkedApp(page);
  const bot = page.botId ? botName(page.botId) : null;
  // A Bot page's own title names the Bot ("What Ada remembers"); the others get it in front.
  const named = app?.title ?? t(PAGE_TITLES[page.kind], { name: bot ?? "" });
  const name = bot && !named.includes(bot) ? `${bot} · ${named}` : named;
  return (
    <a
      href={page.path}
      onClick={open}
      data-page-card={page.kind}
      className="pressable flex min-h-14 max-w-full items-center gap-3 rounded-xl bg-fill-1 py-2 pe-2 ps-3 no-underline"
    >
      <span className="grid size-8 flex-none place-items-center rounded-md bg-accent-soft text-accent">
        {app ? (
          <AppIcon mask={app.iconMask} className="size-4" />
        ) : (
          <Icon aria-hidden className="size-4" strokeWidth={2} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-subhead font-medium text-ink">{name}</span>
        {/* Link words that only repeat the page's name add nothing under it. */}
        {label.trim().toLocaleLowerCase() === name.toLocaleLowerCase() ? null : (
          <span className="block truncate text-footnote text-ink-2">{children}</span>
        )}
      </span>
      <span className="inline-flex flex-none items-center gap-0.5 px-2 text-subhead font-medium text-accent">
        {t("chat.pages.open")}
        <ChevronRight aria-hidden className="size-4" />
      </span>
    </a>
  );
}

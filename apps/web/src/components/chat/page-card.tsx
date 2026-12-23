import type { AppPage, AppPageKind } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import {
  AlarmClock,
  Archive,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Blocks,
  Bot,
  Brain,
  Building2,
  ChevronRight,
  ClipboardList,
  Cpu,
  FileText,
  Folder,
  Globe,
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
  UserPlus,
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

const PAGES = {
  home: { title: "chat.pages.home", Icon: House },
  waiting: { title: "shell.forYou.title", Icon: Inbox },
  bots: { title: "bots.title", Icon: Bot },
  "bots-new": { title: "botEditor.newTitle", Icon: Plus },
  "bots-from-link": { title: "botEditor.fromLink.title", Icon: Link2 },
  settings: { title: "settings.title", Icon: Settings },
  "settings-setup": { title: "settings.sections.setup", Icon: ListChecks },
  "settings-company": { title: "settings.company.title", Icon: Building2 },
  "settings-notifications": { title: "notifications.settings.title", Icon: Bell },
  "settings-notifications-device": { title: "chat.pages.device", Icon: Bell },
  "settings-remote-access": { title: "settings.remoteAccess.title", Icon: Globe },
  "settings-backups": { title: "settings.backups.title", Icon: Archive },
  "settings-logs": { title: "settings.logs.title", Icon: ScrollText },
  "settings-profile": { title: "settings.account.title", Icon: UserRound },
  "settings-models": { title: "models.title", Icon: Cpu },
  "settings-local-models": { title: "localModels.title", Icon: HardDrive },
  "settings-memory": { title: "memory.setup.title", Icon: Brain },
  "settings-notifications-bots": { title: "notifications.settings.botsTitle", Icon: Bell },
  "settings-security": { title: "security.title", Icon: Shield },
  "settings-server": { title: "settings.server.title", Icon: Server },
  "settings-transfer": { title: "transfer.title", Icon: ArrowLeftRight },
  "settings-about": { title: "settings.about.title", Icon: Info },
  "settings-changes": { title: "company.changes.title", Icon: History },
  company: { title: "company.title", Icon: Building2 },
  "company-budget": { title: "company.budget.title", Icon: Wallet },
  "company-usage": { title: "company.usage.title", Icon: BarChart3 },
  "company-policy": { title: "company.policy.title", Icon: ScrollText },
  "company-rules": { title: "rules.title", Icon: NotebookPen },
  "company-goals": { title: "company.goals.title", Icon: Target },
  "company-organization": { title: "company.organization.title", Icon: Network },
  "company-decisions": { title: "company.decisions.title", Icon: Scale },
  "company-decision": { title: "chat.pages.decision", Icon: Scale },
  "company-reports": { title: "company.reports.title", Icon: FileText },
  "company-report": { title: "company.reports.kind.report", Icon: FileText },
  "company-scorecard": { title: "company.reports.scorecard.title", Icon: BarChart3 },
  "company-memory": { title: "memory.company.title", Icon: Brain },
  "company-memory-team": { title: "memory.team.plain", Icon: Brain },
  "company-views": { title: "views.title", Icon: LayoutTemplate },
  "company-apps": { title: "apps.title", Icon: Blocks },
  app: { title: "chat.pages.app", Icon: Blocks },
  "company-plan": { title: "plan.title", Icon: ClipboardList },
  "company-templates": { title: "plan.templates.title", Icon: Store },
  board: { title: "board.title", Icon: SquareKanban },
  "board-card": { title: "chat.pages.task", Icon: SquareKanban },
  files: { title: "files.title", Icon: Folder },
  file: { title: "chat.pages.file", Icon: FileText },
  "files-handed-over": { title: "files.handedOver.title", Icon: Inbox },
  routines: { title: "routines.title", Icon: AlarmClock },
  invitations: { title: "invitations.title", Icon: UserPlus },
  "groups-new": { title: "groups.newTitle", Icon: Plus },
  group: { title: "chat.pages.group", Icon: MessagesSquare },
  bot: { title: "chat.pages.bot", Icon: MessageCircle },
  "bot-about": { title: "chat.pages.botAbout", Icon: UserRound },
  "bot-abilities": { title: "abilities.title", Icon: Wrench },
  "bot-actions": { title: "actions.title", Icon: History },
  "bot-computer": { title: "computer.title", Icon: Monitor },
  "bot-connections": { title: "connections.title", Icon: LayoutGrid },
  "bot-memory": { title: "memory.title", Icon: Brain },
  "bot-messaging": { title: "messaging.title", Icon: Send },
  "bot-passwords": { title: "passwords.title", Icon: KeyRound },
  "bot-routines": { title: "routines.title", Icon: AlarmClock },
  "bot-routine": { title: "chat.pages.routine", Icon: AlarmClock },
  "bot-rules": { title: "rules.title", Icon: NotebookPen },
  "bot-settings": { title: "settings.title", Icon: Settings },
} as const satisfies Record<AppPageKind, { title: string; Icon: LucideIcon }>;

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
  const { title, Icon } = PAGES[page.kind];
  const app = useLinkedApp(page);
  const bot = page.botId ? botName(page.botId) : null;
  // A Bot page's own title names the Bot ("What Ada remembers"); the others get it in front.
  const named = app?.title ?? t(title, { name: bot ?? "" });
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

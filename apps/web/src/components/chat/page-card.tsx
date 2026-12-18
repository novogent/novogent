import type { AppPage, AppPageKind } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useRouter } from "@tanstack/react-router";
import {
  AlarmClock,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Blocks,
  Bot,
  Brain,
  Building2,
  ChevronRight,
  Cpu,
  FileText,
  Folder,
  HardDrive,
  History,
  Inbox,
  Info,
  KeyRound,
  LayoutTemplate,
  MessageCircle,
  MessagesSquare,
  Monitor,
  Network,
  Plus,
  Scale,
  ScrollText,
  Send,
  Server,
  Settings,
  Shield,
  SquareKanban,
  Target,
  UserPlus,
  UserRound,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { MouseEvent, ReactNode } from "react";

import { useBotNames } from "@/lib/use-bot-names";

const PAGES = {
  bots: { title: "bots.title", Icon: Bot },
  "bots-new": { title: "botEditor.newTitle", Icon: Plus },
  settings: { title: "settings.title", Icon: Settings },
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
  "company-goals": { title: "company.goals.title", Icon: Target },
  "company-organization": { title: "company.organization.title", Icon: Network },
  "company-decisions": { title: "company.decisions.title", Icon: Scale },
  "company-reports": { title: "company.reports.title", Icon: FileText },
  "company-memory": { title: "memory.company.title", Icon: Brain },
  "company-views": { title: "views.title", Icon: LayoutTemplate },
  board: { title: "board.title", Icon: SquareKanban },
  files: { title: "files.title", Icon: Folder },
  "files-handed-over": { title: "files.handedOver.title", Icon: Inbox },
  routines: { title: "routines.title", Icon: AlarmClock },
  invitations: { title: "invitations.title", Icon: UserPlus },
  "groups-new": { title: "groups.newTitle", Icon: Plus },
  group: { title: "chat.pages.group", Icon: MessagesSquare },
  bot: { title: "chat.pages.bot", Icon: MessageCircle },
  "bot-about": { title: "chat.pages.botAbout", Icon: UserRound },
  "bot-abilities": { title: "abilities.title", Icon: Wrench },
  "bot-apps": { title: "apps.title", Icon: Blocks },
  "bot-computer": { title: "computer.title", Icon: Monitor },
  "bot-memory": { title: "memory.title", Icon: Brain },
  "bot-messaging": { title: "messaging.title", Icon: Send },
  "bot-passwords": { title: "passwords.title", Icon: KeyRound },
  "bot-routines": { title: "routines.title", Icon: AlarmClock },
} as const satisfies Record<AppPageKind, { title: string; Icon: LucideIcon }>;

/** Opens the page inside the app; a modified click keeps the link's own behaviour (a new tab). */
function useOpen(path: string) {
  const router = useRouter();
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    router.history.push(path);
  };
}

/** A button-styled link that opens a page of the app, as a chat's event line ends. */
export function PageButton({ page, children }: { page: AppPage; children: ReactNode }) {
  const open = useOpen(page.path);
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
  const open = useOpen(page.path);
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
  const open = useOpen(page.path);
  const { title, Icon } = PAGES[page.kind];
  const bot = page.botId ? botName(page.botId) : null;
  // A Bot page's own title names the Bot ("What Ada remembers"); the others get it in front.
  const named = t(title, { name: bot ?? "" });
  const name = bot && !named.includes(bot) ? `${bot} · ${named}` : named;
  return (
    <a
      href={page.path}
      onClick={open}
      data-page-card={page.kind}
      className="pressable flex min-h-14 max-w-full items-center gap-3 rounded-xl bg-fill-1 py-2 pr-2 pl-3 no-underline"
    >
      <span className="grid size-8 flex-none place-items-center rounded-md bg-accent-soft text-accent">
        <Icon aria-hidden className="size-4" strokeWidth={2} />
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

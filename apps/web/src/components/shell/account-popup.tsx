import { keyHint } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@novogent/ui/components/popover";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  LogOut,
  PanelsTopLeft,
  Plus,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { CompanyLogoMark } from "@/components/company/appearance";
import { useMemberTitle } from "@/components/company/headcount";
import type { DeferredPopupProps } from "@/components/deferred-popup";
import { applePlatform } from "@/components/palette/state";
import { PersonMark } from "@/components/person-mark";
import { LanguageChoice, TextSizeChoice, ThemeChoice } from "@/components/settings/look";
import { useTheme } from "@/components/theme-provider";
import { authClient } from "@/lib/auth-client";
import {
  addCompany,
  manageWorkspaces,
  openCompanyWindow,
  switchCompany,
  type DesktopCompany,
} from "@/lib/desktop";
import { leaveSession } from "@/lib/sign-out";
import { orpc } from "@/utils/orpc";

import { CountPill } from "./chats-badge";

type PanelProps = { companies: DesktopCompany[] | null; close: () => void };

/** A sheet can use the full phone width even when the drawer only covers part of it. */
export function AccountPopup({
  drawer,
  companies,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & Pick<PanelProps, "companies"> & { drawer: boolean }) {
  const { t } = useTranslation();
  const { resolvedTheme } = useTheme();
  const panel = <AccountPanel companies={companies} close={() => onOpenChange(false)} />;
  if (drawer)
    return (
      <>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          {...trigger}
          onClick={() => onOpenChange(true)}
        />
        <div className={resolvedTheme === "light" ? "scheme-light" : "scheme-dark"}>
          <Sheet open={open} onOpenChange={onOpenChange} title={t("shell.rail.account")}>
            {panel}
          </Sheet>
        </div>
      </>
    );
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger {...trigger} />
      <PopoverContent
        side="right"
        align="start"
        sideOffset={10}
        aria-label={t("shell.rail.account")}
        className="w-92 overscroll-contain rounded-3xl bg-bg p-2.5 ring-1 ring-line"
      >
        {panel}
      </PopoverContent>
    </Popover>
  );
}

const action =
  "pressable flex min-h-11 items-center justify-center gap-2 rounded-full bg-fill-1 px-2 text-subhead font-medium text-ink hover:bg-fill-2";
const row =
  "pressable flex min-h-11 items-center gap-3 rounded-xl px-2.5 text-start hover:bg-fill-2";

/** Personal choices follow the account. Switching workspaces also switches the signed-in session. */
function AccountPanel({ companies, close }: PanelProps) {
  const { t } = useTranslation();
  const user = authClient.useSession().data?.user;
  const title = useMemberTitle(user?.id);
  const name = user?.name || user?.email || t("settings.profile.title");
  return (
    <div data-account-card="" className="@container flex flex-col gap-2.5">
      <nav aria-label={t("shell.rail.account")} className="card p-2">
        <Link
          to="/settings/profile"
          data-account="profile"
          onClick={close}
          className={cn(row, "py-2")}
        >
          <PersonMark
            name={name}
            picture={user?.image ?? null}
            className="size-12 bg-fill-2 text-title text-ink"
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate font-heading text-title font-medium">{name}</span>
              {title ? (
                <span className="max-w-[42%] truncate rounded-full bg-fill-1 px-2 py-0.5 text-caption text-ink-2">
                  {title}
                </span>
              ) : null}
            </span>
            {user?.name && user.email ? (
              <span className="block truncate text-footnote text-ink-2">{user.email}</span>
            ) : null}
            <span className="sr-only">{t("settings.profile.title")}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-ink-2" aria-hidden />
        </Link>
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          <Link to="/settings" onClick={close} className={action}>
            <Settings aria-hidden className="size-4.5 shrink-0" />
            {t("settings.title")}
          </Link>
          <Link to="/settings/security" onClick={close} className={action}>
            <ShieldCheck aria-hidden className="size-4.5 shrink-0" />
            {t("settings.sections.security")}
          </Link>
        </div>
      </nav>
      {companies ? <Workspaces companies={companies} close={close} /> : null}
      <section
        aria-label={t("settings.appearance.title")}
        className="card @container flex flex-col gap-3 p-3"
      >
        <div className="flex flex-col gap-1.5">
          <span aria-hidden className="px-1 text-footnote font-medium text-ink-2">
            {t("settings.appearance.theme")}
          </span>
          <ThemeChoice withIcons />
        </div>
        <div className="flex flex-col gap-1.5">
          <span aria-hidden className="px-1 text-footnote font-medium text-ink-2">
            {t("settings.appearance.textSize")}
          </span>
          <TextSizeChoice full />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="account-language" className="px-1 text-subhead font-medium">
            {t("settings.language.title")}
          </label>
          <div className="w-40 max-w-full">
            <LanguageChoice id="account-language" full />
          </div>
        </div>
      </section>
      <SignOut />
    </div>
  );
}

/** Only the desktop has a list of sessions. One workspace needs no list of itself. */
function Workspaces({ companies, close }: { companies: DesktopCompany[]; close: () => void }) {
  const { t } = useTranslation();
  const access = useQuery({
    ...orpc.access.status.queryOptions(),
    enabled: !!manageWorkspaces,
    meta: { ownErrorState: true },
  });
  const show = switchCompany;
  const beside = openCompanyWindow;
  const add = addCompany;
  const manage = manageWorkspaces;
  if (!show || !beside || !add || !companies.some((company) => company.current)) return null;
  const multiple = companies.length > 1;
  return (
    <section className="card p-1.5" aria-label={t("shell.companies.title")}>
      {multiple ? (
        <>
          <h2 className="px-2.5 pt-1.5 pb-1 text-footnote font-medium text-ink-2">
            {t("shell.companies.title")}
          </h2>
          <ul className="max-h-44 overflow-y-auto overscroll-contain">
            {companies.map((company, index) => {
              const key = index < 9 ? `mod+${index + 1}` : null;
              const status =
                company.waiting > 0
                  ? t("shell.companies.waiting", { count: company.waiting })
                  : t("shell.companies.clear");
              return (
                <li key={company.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    className={cn(
                      row,
                      "min-w-0 flex-1 gap-2.5 py-1.5",
                      company.current && "bg-fill-1",
                    )}
                    data-company={company.label}
                    aria-current={company.current || undefined}
                    aria-keyshortcuts={
                      key ? `${applePlatform ? "Meta" : "Control"}+${index + 1}` : undefined
                    }
                    onClick={() => {
                      close();
                      if (!company.current) show(company.id);
                    }}
                  >
                    <CompanyLogoMark look={company} className="size-8 text-subhead font-semibold" />
                    <span className="min-w-0 flex-1 truncate text-subhead font-medium">
                      {company.label}
                    </span>
                    <span className="sr-only">{status}</span>
                    {company.waiting > 0 ? (
                      <CountPill count={company.waiting} title={status} />
                    ) : null}
                    {company.current ? (
                      <Check aria-hidden className="size-4.5 shrink-0" strokeWidth={2.25} />
                    ) : key ? (
                      <kbd
                        aria-hidden
                        className="shrink-0 font-sans text-footnote text-ink-2 tabular-nums"
                      >
                        {keyHint(key, applePlatform)}
                      </kbd>
                    ) : null}
                  </button>
                  {!company.current ? (
                    <IconButton
                      variant="quiet"
                      label={t("shell.companies.newWindow", { name: company.label })}
                      data-company-window={company.label}
                      onClick={() => {
                        close();
                        beside(company.id);
                      }}
                    >
                      <ArrowUpRight aria-hidden />
                    </IconButton>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      <div className={cn("flex items-center gap-1", multiple && "mt-1 pt-1 hairline-t")}>
        <button
          type="button"
          className={cn(row, "min-w-0 flex-1 gap-2 text-subhead font-medium")}
          data-action="add-company"
          onClick={() => {
            close();
            add();
          }}
        >
          <Plus className="size-4.5 shrink-0" aria-hidden />
          {t("shell.companies.add")}
        </button>
        {manage && access.data?.superadmin ? (
          <IconButton
            variant="soft"
            label={t("settings.workspaces.title")}
            data-action="manage-workspaces"
            onClick={() => {
              close();
              manage();
            }}
          >
            <PanelsTopLeft aria-hidden />
          </IconButton>
        ) : null}
      </div>
    </section>
  );
}

function SignOut() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signOut = async () => {
    // Signed out, this browser stops getting the person's notifications.
    const result = await leaveSession();
    if (!result || result.error) {
      toast.error(t("settings.signOutFailed"));
      return;
    }
    queryClient.clear();
    await navigate({ to: "/login", replace: true });
  };
  return (
    <button
      type="button"
      data-action="sign-out"
      onClick={() => void signOut()}
      className={cn(
        row,
        "w-full justify-center gap-2 text-subhead font-medium text-ink-2 hover:text-ink",
      )}
    >
      <LogOut aria-hidden className="size-4.5" />
      <span className="truncate">{t("settings.signOut")}</span>
    </button>
  );
}

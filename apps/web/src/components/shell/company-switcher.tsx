import { keyHint } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { ChevronsUpDown, PanelsTopLeft, Plus } from "lucide-react";
import type { ReactNode } from "react";

import { CompanyLogoMark, useCompanyLook } from "@/components/company/appearance";
import { useHeadcount } from "@/components/company/headcount";
import { NovogentMark } from "@/components/novogent-mark";
import { applePlatform } from "@/components/palette/state";
import {
  addCompany,
  manageWorkspaces,
  openCompanyWindow,
  switchCompany,
  useDesktopCompanies,
  type DesktopCompany,
} from "@/lib/desktop";

import { orpc } from "@/utils/orpc";

import { CountPill } from "./chats-badge";
import { useRailPlace } from "./rail-item";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "./menu";

/** The first letter or digit of how the app names a company, for its tile. */
const initialOf = (label: string) => (/[\p{L}\p{N}]/u.exec(label)?.[0] ?? "?").toLocaleUpperCase();

/**
 * The company at the top of the page rail and of the phone's menu: its tile, its name and who works
 * there; on the folded rail the tile alone, which its tooltip names. In the desktop app it is the
 * company switcher; in a browser, where each company is an address and a tab of its own, it only
 * names the company, by the name its owner gave it.
 */
export function CompanyHead({ drawer }: { drawer: boolean }) {
  const { t } = useTranslation();
  const look = useCompanyLook();
  const headcount = useHeadcount();
  const folded = useRailPlace() === "folded";
  if (switchCompany)
    return <CompanySwitcher drawer={drawer} folded={folded} headcount={headcount} />;
  const name = look?.name ?? t("shell.company");
  return (
    <div
      title={folded ? name : undefined}
      className={cn(ROW, drawer ? "h-14 gap-3" : "h-13 gap-2.5", folded && "justify-center px-0")}
    >
      {look ? (
        <CompanyLogoMark
          look={look}
          className={TILE[drawer ? "drawer" : "frame"]}
          empty={<NovogentMark className="size-5" />}
        />
      ) : (
        <span aria-hidden className={cn(TILE[drawer ? "drawer" : "frame"], "bg-fill-3")} />
      )}
      {folded ? (
        <span className="sr-only">{name}</span>
      ) : (
        <RowWords name={name} headcount={headcount} drawer={drawer} />
      )}
    </div>
  );
}

const ROW = "flex w-full flex-none items-center rounded-xl px-2 text-start";
const TILE = { frame: "size-9 rounded-lg", drawer: "size-10 rounded-lg" } as const;

/**
 * The company's name over who works there, as the rail's head writes them. `spoken` is read in the
 * name's place, so a button around the words is named by all it shows.
 */
function RowWords({
  name,
  spoken,
  headcount,
  drawer,
  children,
}: {
  name: string;
  spoken?: string;
  headcount: string | null;
  drawer: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        {spoken ? <span className="sr-only">{spoken}</span> : null}
        <span
          aria-hidden={spoken ? true : undefined}
          className={cn(
            "truncate font-heading font-medium leading-5",
            drawer ? "text-body" : "text-subhead compact:text-title",
          )}
        >
          {name}
        </span>
        {headcount ? (
          <span className="truncate text-caption text-ink/60 compact:text-footnote">
            {headcount}
          </span>
        ) : null}
      </span>
      {children}
    </>
  );
}

/**
 * The company this window shows, and every other company the desktop app holds with how many of
 * its Bots need the person: picking one shows it in this window's place, "Open in a new window"
 * shows one beside this window instead, and the last row adds a company.
 */
function CompanySwitcher({
  drawer,
  folded,
  headcount,
}: {
  drawer: boolean;
  folded: boolean;
  headcount: string | null;
}) {
  const { t } = useTranslation();
  const companies = useDesktopCompanies();
  const current = companies?.find((company) => company.current);
  const access = useQuery({
    ...orpc.access.status.queryOptions(),
    enabled: !!manageWorkspaces,
    meta: { ownErrorState: true },
  });
  // Local, so the callbacks below keep the narrowing.
  const show = switchCompany;
  const beside = openCompanyWindow;
  const add = addCompany;
  if (!companies || !current || !show || !beside || !add) return null;
  const others = companies.filter((company) => !company.current);
  const elsewhere = companies.reduce(
    (sum, company) => (company.current ? sum : sum + company.waiting),
    0,
  );
  const label =
    elsewhere > 0
      ? t("shell.companies.buttonWaiting", { name: current.label, count: elsewhere })
      : t("shell.companies.button", { name: current.label });

  return (
    <Menu>
      <MenuTrigger
        data-menu="company-switcher"
        aria-label={folded ? label : undefined}
        title={folded ? label : undefined}
        className={cn(
          ROW,
          "pressable hover:bg-fill-2 data-popup-open:bg-fill-2",
          drawer ? "h-14 gap-3" : "h-13 gap-2.5",
          folded && "justify-center px-0",
        )}
      >
        <span className="relative flex-none">
          <CompanyLogoMark
            look={current}
            className={cn(TILE[drawer ? "drawer" : "frame"], "text-subhead font-semibold")}
            empty={initialOf(current.label)}
          />
          {elsewhere > 0 ? (
            <CountPill count={elsewhere} className="absolute -end-1.5 -top-1.5" />
          ) : null}
        </span>
        {folded ? null : (
          <RowWords name={current.label} spoken={label} headcount={headcount} drawer={drawer}>
            <ChevronsUpDown
              aria-hidden
              strokeWidth={1.8}
              className={cn("flex-none text-ink/60", drawer ? "size-4.5" : "size-4")}
            />
          </RowWords>
        )}
      </MenuTrigger>
      <MenuContent side={drawer ? "bottom" : "right"} align="start">
        <MenuRadioGroup
          value={current.id}
          onValueChange={(id: unknown) => {
            if (typeof id === "string" && id !== current.id) show(id);
          }}
        >
          <MenuLabel>{t("shell.companies.title")}</MenuLabel>
          {companies.map((company, index) => {
            // The Window menu's keys: one per company once there are two, up to nine.
            const key = companies.length > 1 && index < 9 ? `mod+${index + 1}` : null;
            return (
              <MenuRadioItem
                key={company.id}
                value={company.id}
                data-company={company.label}
                aria-keyshortcuts={
                  key ? `${applePlatform ? "Meta" : "Control"}+${index + 1}` : undefined
                }
                className="py-1.5 pe-3"
              >
                <span className="flex items-center gap-3">
                  <CompanyTile company={company} size="lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{company.label}</span>
                    <span className="block truncate text-footnote text-ink-2">
                      {company.waiting > 0
                        ? t("shell.companies.waiting", { count: company.waiting })
                        : t("shell.companies.clear")}
                    </span>
                  </span>
                  {company.current ? (
                    // Room for the check the chosen row shows here.
                    <span className="w-5 flex-none" />
                  ) : key ? (
                    <kbd
                      aria-hidden
                      className="flex-none font-sans text-footnote text-ink-3 tabular-nums"
                    >
                      {keyHint(key, applePlatform)}
                    </kbd>
                  ) : null}
                </span>
              </MenuRadioItem>
            );
          })}
        </MenuRadioGroup>
        <MenuSeparator />
        {others.length > 0 ? (
          <MenuSub>
            <MenuSubTrigger data-action="open-window">
              {t("shell.companies.newWindow")}
            </MenuSubTrigger>
            <MenuSubContent>
              {others.map((company) => (
                <MenuItem
                  key={company.id}
                  data-company-window={company.label}
                  onClick={() => beside(company.id)}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <CompanyTile company={company} size="md" />
                    <span className="truncate">{company.label}</span>
                  </span>
                </MenuItem>
              ))}
            </MenuSubContent>
          </MenuSub>
        ) : null}
        {manageWorkspaces && access.data?.superadmin ? (
          <MenuItem
            data-action="manage-workspaces"
            icon={<PanelsTopLeft aria-hidden />}
            onClick={manageWorkspaces}
          >
            {t("settings.workspaces.title")}
          </MenuItem>
        ) : null}
        <MenuItem data-action="add-company" icon={<Plus aria-hidden />} onClick={add}>
          {t("shell.companies.add")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/** A company's tile in the switcher's list: its logo on its colour, else its initial. */
function CompanyTile({ company, size }: { company: DesktopCompany; size: "md" | "lg" }) {
  return (
    <CompanyLogoMark
      look={company}
      className={cn(
        "font-semibold",
        size === "md" ? "size-7 text-footnote" : "size-8 text-subhead",
      )}
      empty={initialOf(company.label)}
    />
  );
}

/** The window's name in the desktop title strip: the app's, with the company's once there are two. */
export function useWindowName(): string {
  const { t } = useTranslation();
  const companies = useDesktopCompanies();
  const current = companies?.find((company) => company.current);
  return current && companies && companies.length > 1
    ? t("shell.companies.windowTitle", { app: t("app.name"), name: current.label })
    : t("app.name");
}

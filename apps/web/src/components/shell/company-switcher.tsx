import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronsUpDown } from "lucide-react";

import { CompanyLogoMark, useCompanyLook } from "@/components/company/appearance";
import { useHeadcount } from "@/components/company/headcount";
import { deferPopup } from "@/components/deferred-popup";
import { NovogentMark } from "@/components/novogent-mark";
import { useDesktopCompanies } from "@/lib/desktop";

import { CountPill } from "./chats-badge";
import { useRailPlace } from "./rail-item";

const AccountCard = deferPopup("dialog", () =>
  import("./account-popup").then((module) => module.AccountPopup),
);

/** Keep the workspace visible even when the rail folds or the desktop list is still loading. */
export function CompanyHead({ drawer }: { drawer: boolean }) {
  const { t } = useTranslation();
  const look = useCompanyLook();
  const headcount = useHeadcount();
  const folded = useRailPlace() === "folded";
  const companies = useDesktopCompanies();
  const current = companies?.find((company) => company.current);
  const mark = current ?? look;
  const name = current?.label ?? look?.name ?? t("shell.company");
  const elsewhere =
    companies?.reduce((sum, company) => (company.current ? sum : sum + company.waiting), 0) ?? 0;
  const visible = !folded && headcount ? `${name} ${headcount}` : name;
  const label = elsewhere
    ? t("shell.companies.buttonWaiting", { name: visible, count: elsewhere })
    : t("shell.companies.button", { name: visible });
  const tile = drawer ? "size-10 rounded-lg" : "size-9 rounded-lg";
  const picture = mark ? (
    <CompanyLogoMark
      look={mark}
      className={cn(tile, "text-subhead font-semibold")}
      empty={current ? undefined : <NovogentMark className="size-5" />}
    />
  ) : (
    <span aria-hidden className={cn("block bg-fill-3", tile)} />
  );
  // The sheet covers the button and the folded rail shows no name, so there the panel says it. The
  // list of workspaces marks the current one itself.
  const named = drawer || (folded && (companies?.length ?? 0) < 2);

  return (
    <AccountCard
      drawer={drawer}
      companies={companies}
      head={
        named ? (
          <span className="flex min-w-0 items-center gap-2.5">
            {picture}
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-heading text-title font-medium">{name}</span>{" "}
              {headcount ? (
                <span className="truncate font-sans text-footnote font-normal text-ink-2">
                  {headcount}
                </span>
              ) : null}
            </span>
          </span>
        ) : null
      }
      trigger={{
        "data-menu": "company-switcher",
        title: folded ? label : undefined,
        className: cn(
          "pressable flex w-full flex-none items-center rounded-xl px-2 text-start hover:bg-fill-2 data-popup-open:bg-fill-2",
          drawer ? "h-14 gap-3" : "h-13 gap-2.5",
          folded && "justify-center px-0",
        ),
        children: (
          <>
            {/* The name is one sentence for a reader; what the eye reads would repeat its parts. */}
            <span className="sr-only">{label}</span>
            <span aria-hidden className="relative flex-none">
              {picture}
              {elsewhere > 0 ? (
                <CountPill
                  count={elsewhere}
                  className="absolute -end-1.5 -top-1.5 ring-2 ring-frame"
                />
              ) : null}
            </span>
            {folded ? null : (
              <>
                <span aria-hidden className="flex min-w-0 flex-1 flex-col">
                  <span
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
                <ChevronsUpDown
                  aria-hidden
                  strokeWidth={1.8}
                  className={cn("flex-none text-ink/60", drawer ? "size-4.5" : "size-4")}
                />
              </>
            )}
          </>
        ),
      }}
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

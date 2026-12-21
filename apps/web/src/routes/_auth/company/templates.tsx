import type { CompanySummary } from "@novogent/api/schemas/plans";
import { useLanguage, useTranslation } from "@novogent/i18n";
import { mainActionClass, MainActionIcon } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, ChevronRight } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { PlanFigures, PlanParts } from "@/components/company/company-plan";
import { PLATE } from "@/components/company/decisions";
import { Page } from "@/components/page";
import { useWide } from "@/components/shell/browser";
import { EmptyState, ListSkeleton, Loaded, LoadError } from "@/components/states";
import { useMainBot } from "@/lib/use-main-bot";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/templates")({
  validateSearch: (search: Record<string, unknown>): { template?: string } => ({
    template:
      typeof search.template === "string" && search.template !== "" ? search.template : undefined,
  }),
  component: TemplatesScreen,
});

/** How many faces of the starting team a card shows. */
const FACES = 5;

/**
 * The ready-made companies: who each fits, its team, goals and rules, read before anything is made.
 * Its one action writes to the main Bot, who asks what it needs and adapts it into the company's
 * plan. The wide frame shows the list beside the open one; a phone opens it as a page of its own.
 */
function TemplatesScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const wide = useWide();
  const { template } = Route.useSearch();
  const bot = useMainBot()?.name ?? t("settings.mainBot.fallback");
  const catalog = useQuery({
    ...orpc.templates.catalog.queryOptions({ input: { language } }),
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
  const companies = catalog.data?.companies ?? [];
  const named = companies.find(({ id }) => id === template);
  const open = wide ? (named ?? companies[0]) : named;

  if (!wide && open)
    return (
      <Page title={open.title} intro={open.promise} back={{ to: "/company/templates" }}>
        <Detail company={open} bot={bot} />
      </Page>
    );

  return (
    <Page
      title={t("plan.templates.title")}
      intro={t("plan.templates.intro", { bot })}
      width="wide"
      back={{ to: "/company" }}
    >
      <Loaded query={catalog} failed={t("plan.templates.loadError")} rows={3}>
        {() =>
          companies.length === 0 ? (
            <EmptyState id="templates-empty">{t("plan.templates.empty")}</EmptyState>
          ) : wide && open ? (
            <div className="grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-5 min-[1200px]:grid-cols-[20rem_minmax(0,1fr)]">
              <CompanyList companies={companies} current={open.id} />
              <div className="min-w-0 space-y-4">
                <div className="px-1">
                  <h2 className="font-heading text-title">{open.title}</h2>
                  <p className="text-subhead text-pretty text-ink-2">{open.promise}</p>
                </div>
                <Detail company={open} bot={bot} />
              </div>
            </div>
          ) : (
            <CompanyList companies={companies} current={null} />
          )
        }
      </Loaded>
    </Page>
  );
}

/** The ready-made companies as cards, each with the faces it starts with. */
function CompanyList({
  companies,
  current,
}: {
  companies: readonly CompanySummary[];
  current: string | null;
}) {
  const { t } = useTranslation();
  const wide = useWide();
  const main = useMainBot();
  return (
    <nav aria-label={t("plan.templates.title")}>
      <ul className="space-y-2.5">
        {companies.map(({ id, title, promise, bots }) => {
          const team = bots.filter((bot) => bot.start === "now");
          const later = bots.length - team.length;
          return (
            <li key={id}>
              <Link
                to="/company/templates"
                search={{ template: id }}
                replace={wide}
                data-company-template={id}
                aria-current={current === id ? "true" : undefined}
                className={cn(
                  "pressable flex flex-col gap-3 card p-4",
                  current === id
                    ? "outline-2 -outline-offset-2 outline-accent"
                    : "hover:bg-elevated-hover",
                )}
              >
                <span className="flex items-center gap-3">
                  <span aria-hidden className="flex min-w-0 flex-1 -space-x-1.5">
                    {main ? <BotFace botId={main.id} size={36} still /> : null}
                    {team.slice(0, main ? FACES - 1 : FACES).map((bot) => (
                      <BotFace
                        key={bot.id}
                        botId={bot.id}
                        hue={bot.hue}
                        size={36}
                        still
                        look={{ ...bot.look, color: null }}
                      />
                    ))}
                  </span>
                  {wide ? null : (
                    <ChevronRight aria-hidden className="size-4.5 shrink-0 text-ink-3" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block font-heading text-body font-medium compact:text-title">
                    {title}
                  </span>
                  <span className="block text-footnote text-pretty text-ink-2">{promise}</span>
                </span>
                <span className="text-footnote text-ink-2">
                  {[
                    team.length
                      ? t("plan.templates.team", { count: team.length })
                      : t("plan.templates.solo"),
                    later > 0 ? t("plan.templates.later", { count: later }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** One ready-made company: whom it fits and what it costs, the action, then its parts. */
function Detail({ company, bot }: { company: CompanySummary; bot: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const main = useMainBot();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const view = useQuery({
    ...orpc.templates.company.queryOptions({ input: { id: company.id, language } }),
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
  if (view.isError)
    return (
      <LoadError message={t("plan.templates.loadError")} onRetry={() => void view.refetch()} />
    );
  if (!view.data) return <ListSkeleton rows={5} />;
  return (
    <div data-template-detail={company.id} className="space-y-6">
      <section className={cn(PLATE, "space-y-5 rounded-3xl p-5 min-[900px]:p-6")}>
        <div className="space-y-1">
          <h3 className="text-footnote text-ink-2">{t("plan.templates.fits")}</h3>
          <p className="text-body text-pretty">{company.fits}</p>
        </div>
        <div className="space-y-2">
          <PlanFigures view={view.data} />
          <p className="text-footnote text-pretty text-ink-2">{t("plan.figuresNote")}</p>
        </div>
        <div className="space-y-3">
          {owner && main ? (
            <Link
              to="/bots/$botId"
              params={{ botId: main.id }}
              search={{
                text: t("plan.templates.request", { title: company.title, id: company.id }),
              }}
              data-action="use-template"
              className={mainActionClass}
            >
              {t("plan.templates.use", { bot })}
              <MainActionIcon>
                <ArrowUpRight />
              </MainActionIcon>
            </Link>
          ) : null}
          <p className="text-footnote text-pretty text-ink-2">
            {access.data && !owner
              ? t("plan.templates.ownerOnly")
              : t("plan.templates.useNote", { bot })}
          </p>
        </div>
      </section>
      <PlanParts view={view.data} />
    </div>
  );
}

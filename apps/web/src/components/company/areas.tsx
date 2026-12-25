import {
  useCompanyAreas as useAreas,
  type CompanyArea as SharedArea,
  type CompanyAreaPath,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  Blocks,
  Brain,
  Database,
  ChevronRight,
  ClipboardList,
  FileText,
  LayoutTemplate,
  Network,
  NotebookPen,
  Scale,
  ScrollText,
  Target,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { usePlanRow } from "@/components/company/company-plan";
import { useDecisionWords } from "@/components/company/decisions";
import { Section } from "@/components/page";
import { LinkRow, ListGroup, Tile } from "@/components/settings/list";
import { CountPill } from "@/components/shell/chats-badge";
import { useShell } from "@/components/shell/shell-context";
import { useBotNames } from "@/lib/use-bot-names";

/** The pages every client has, and the one only this app has so far. */
type AreaPath = CompanyAreaPath | "/company/activity";
type Area = Omit<SharedArea, "to"> & { to: AreaPath };

const ICONS: Record<AreaPath, ReactNode> = {
  "/company/activity": <Activity />,
  "/company/decisions": <Scale />,
  "/company/goals": <Target />,
  "/company/organization": <Network />,
  "/company/reports": <FileText />,
  "/company/budget": <Wallet />,
  "/company/policy": <ScrollText />,
  "/company/rules": <NotebookPen />,
  "/company/memory": <Brain />,
  "/company/data": <Database />,
  "/company/views": <LayoutTemplate />,
  "/company/apps": <Blocks />,
  "/company/plan": <ClipboardList />,
  "/company/templates": <ClipboardList />,
};

function useCompanyAreas(): Area[] {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const shared = useAreas({
    rows: useShell().roster.rows,
    botName: useBotNames(),
    decisionLine: (view) => [words.title(view), words.amount(view)].filter(Boolean).join(" · "),
    plan: usePlanRow(),
  });
  return [
    ...shared,
    {
      id: "company-activity",
      to: "/company/activity",
      title: t("activity.title"),
      line: t("activity.intro"),
    },
  ];
}

/** An area's line; while a Bot writes a review there, it shimmers as running work does. */
const lineOf = (area: Area, line: string | undefined): ReactNode =>
  area.writer ? <span className="text-shimmer">{line}</span> : line;

/** The company's pages on a phone, each a row with one line of where it stands. */
export function CompanyPages() {
  const { t } = useTranslation();
  const areas = useCompanyAreas();
  return (
    <ListGroup title={t("company.hub.manage")} size="lg">
      {areas.map((area) => (
        <LinkRow
          key={area.id}
          to={area.to}
          id={area.id}
          icon={<Tile>{ICONS[area.to]}</Tile>}
          title={area.title}
          subtitle={lineOf(area, area.line)}
          trailing={
            area.waiting ? (
              <>
                <CountPill
                  count={area.waiting.count}
                  className="h-5.5 min-w-5.5 px-1.75 font-medium"
                />
                <span className="sr-only">{area.waiting.label}</span>
              </>
            ) : null
          }
        />
      ))}
    </ListGroup>
  );
}

/**
 * Manage the company, in the wide frame: every page as a tile of one shape, three to a row at full
 * width, each with where it stands and the lime count of what waits there.
 */
export function CompanyAreaTiles() {
  const { t } = useTranslation();
  const areas = useCompanyAreas();
  return (
    <Section id="company-areas" title={t("company.hub.manage")}>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(18.75rem,1fr))] gap-2.5">
        {areas.map((area) => {
          const line = area.wide ? area.wide.line : area.line;
          return (
            <li key={area.id} className="min-w-0">
              <Link
                id={area.id}
                to={area.to}
                className="pressable flex min-h-19 items-center gap-3 card px-3.5 py-3 hover:bg-elevated-hover"
              >
                {area.writer ? (
                  <BotFace
                    botId={area.writer.botId}
                    hue={area.writer.hue}
                    size={40}
                    state="working"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="grid size-10 flex-none place-items-center rounded-lg bg-fill-1 [&_svg]:size-5"
                  >
                    {ICONS[area.to]}
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-heading text-body compact:text-title">
                    {area.title}
                  </span>
                  {line === undefined ? (
                    <span
                      aria-hidden
                      className="my-0.5 h-3.5 w-3/5 animate-pulse rounded bg-fill-2"
                    />
                  ) : (
                    <span className="truncate text-footnote text-ink-2 compact:text-subhead">
                      {lineOf(area, line)}
                    </span>
                  )}
                </span>
                {area.waiting ? (
                  <>
                    <CountPill
                      count={area.waiting.count}
                      className="h-5.5 min-w-5.5 px-1.75 font-medium"
                    />
                    <span className="sr-only">{area.waiting.label}</span>
                  </>
                ) : null}
                <span
                  aria-hidden
                  className="grid size-8 flex-none place-items-center rounded-full bg-fill-1"
                >
                  <ChevronRight className="size-4" strokeWidth={1.8} />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

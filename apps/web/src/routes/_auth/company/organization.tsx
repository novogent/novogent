import type { OrgMember } from "@novogent/api/schemas/organization";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { AccessList, AccessSheet, useAccessState } from "@/components/company/bot-access";
import { RecentChanges } from "@/components/company/changes";
import { ChartCanvas } from "@/components/company/chart-canvas";
import {
  HandOverSheet,
  MemberDetail,
  MemberSheet,
  PhoneChart,
  StateCounts,
  useCrew,
  WideChart,
  type ChartView,
} from "@/components/company/organization";
import { Page } from "@/components/page";
import { useTwoPanes, useWide } from "@/components/shell/browser";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { authClient } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/organization")({
  component: OrganizationScreen,
});

/** The changes the page shows: the chart's lines, hand-overs, owners and who works with which Bot. */
const CHART_SUBJECTS = [
  "member",
  "handover",
  "owner",
  "botAccess",
  "botLink",
  "botReach",
  "restoredAccess",
] as const;

/**
 * The organization (ADR-024): every person and Bot in one chart, each under the one it reports
 * to, with what each Bot is doing now. The wide frame draws it on a canvas the width of the page
 * that moves and zooms, so a company of any size and depth fits, and a member opens in a panel
 * floating over it; a phone folds it into one column and opens a member in a sheet. Everyone reads
 * it; the superadmin changes it.
 */
function OrganizationScreen() {
  const { t } = useTranslation();
  const wide = useWide();
  const twoPanes = useTwoPanes() && wide;
  const crew = useCrew();
  const { roster } = useShell();
  const session = authClient.useSession();
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const [picked, setPicked] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<OrgMember | null>(null);
  const [handing, setHanding] = useState<OrgMember | null>(null);
  const [granting, setGranting] = useState<OrgMember | null>(null);
  const access = useAccessState(chart.data?.canEdit === true);
  const userId = session.data?.user.id;

  const view = useMemo<ChartView | null>(
    () =>
      chart.data
        ? {
            chart: chart.data,
            bots: new Map((bots.data ?? []).map((bot) => [bot.id, bot])),
            rows: new Map(roster.rows.map((row) => [row.id, row])),
            self: userId ? `person:${userId}` : null,
            now: roster.now,
          }
        : null,
    [chart.data, bots.data, roster.rows, roster.now, userId],
  );
  // The member floats over the chart where both fit; narrower, a press opens a sheet.
  const floating = twoPanes;
  const current = view?.chart.members.find((member) => member.key === picked);
  const counts = view ? crew(view.chart.members) : null;

  const pick = (member: OrgMember) => {
    setPicked(member.key);
    if (!floating) setSheetOpen(true);
  };
  const change = (member: OrgMember) => {
    setSheetOpen(false);
    setEditing(member);
  };
  const handOver = (member: OrgMember) => {
    setSheetOpen(false);
    setHanding(member);
  };
  const grant = (member: OrgMember) => {
    setSheetOpen(false);
    setGranting(member);
  };
  const detail = (member: OrgMember, inSheet: boolean) =>
    view ? (
      <MemberDetail
        view={view}
        member={member}
        budget={budget.data}
        inSheet={inSheet}
        onChange={change}
        onHandOver={handOver}
        onAccess={grant}
      />
    ) : null;

  return (
    <Page
      title={t("company.organization.title")}
      intro={
        counts
          ? t(wide ? "company.organization.intro" : "company.organization.introShort", {
              crew: counts,
            })
          : undefined
      }
      back={{ to: "/company" }}
      width={wide ? "full" : "column"}
      aside={wide && view ? <StateCounts view={view} /> : undefined}
    >
      {chart.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={4} />
      ) : chart.isError || !view ? (
        <LoadError
          message={t("company.organization.loadError")}
          retry={t("common.retry")}
          onRetry={() => void chart.refetch()}
        />
      ) : (
        <div>
          {view.chart.botsRead ? null : (
            <Notice role="status" id="organization-bots-unread" className="mb-4">
              {t("company.organization.botsUnread")}
            </Notice>
          )}
          {wide ? (
            <div className="flex flex-col gap-5">
              <ChartCanvas
                label={t("company.organization.canvas.label")}
                reveal={floating && current ? `[data-member="${current.key}"]` : null}
                panel={
                  floating && current
                    ? {
                        label: t("company.organization.detail.label", { name: current.name }),
                        content: detail(current, false),
                        onClose: () => setPicked(null),
                      }
                    : null
                }
              >
                <WideChart
                  view={view}
                  picked={floating ? (current?.key ?? null) : undefined}
                  onPick={pick}
                  access={access.data}
                />
              </ChartCanvas>
              <p className="max-w-160 px-1 text-footnote text-pretty text-ink-2 compact:text-subhead">
                {t("company.organization.footer")}
              </p>
              {view.chart.canEdit ? (
                <>
                  <AccessList view={view} onOpen={grant} />
                  <RecentChanges
                    id="organization-changes"
                    title={t("company.organization.recentChanges")}
                    link={t("company.changes.title")}
                    subjects={CHART_SUBJECTS}
                    footLink={false}
                  />
                </>
              ) : null}
            </div>
          ) : (
            <>
              <PhoneChart view={view} onOpen={pick} />
              <p className="mx-1 mt-4 text-footnote text-pretty text-ink-2">
                {t("company.organization.footerShort")}
              </p>
              {view.chart.canEdit ? (
                <div className="mt-6">
                  <AccessList view={view} onOpen={grant} />
                </div>
              ) : null}
            </>
          )}
          {!floating && current ? (
            <Sheet
              open={sheetOpen}
              onOpenChange={setSheetOpen}
              title={current.name}
              description={current.title ?? t("company.organization.noTitle")}
            >
              {detail(current, true)}
            </Sheet>
          ) : null}
          {granting ? (
            <AccessSheet
              open
              onOpenChange={(open) => {
                if (!open) setGranting(null);
              }}
              view={view}
              member={granting}
            />
          ) : null}
          {editing ? (
            <MemberSheet
              open
              onOpenChange={(open) => {
                if (!open) setEditing(null);
              }}
              chart={view.chart}
              member={editing}
            />
          ) : null}
          {handing ? (
            <HandOverSheet
              open
              onOpenChange={(open) => {
                if (!open) setHanding(null);
              }}
              chart={view.chart}
              member={handing}
            />
          ) : null}
        </div>
      )}
    </Page>
  );
}

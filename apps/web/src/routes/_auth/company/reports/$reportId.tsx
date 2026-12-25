import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { Markdown } from "@/components/chat/markdown";
import { CompanyCardLink } from "@/components/company/card-link";
import {
  ReportAuthor,
  ReportsScreen,
  useReport,
  useReportsLive,
  useReportWords,
} from "@/components/company/reports";
import { SaveAs } from "@/components/files/save-as";
import { Page } from "@/components/page";
import { useWide } from "@/components/shell/browser";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { ReadAloudButton } from "@/components/voice/read-aloud";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/reports/$reportId")({
  component: ReportRoute,
});

/** Wide, the report opens beside the Reports list; on a phone, on a page of its own. */
function ReportRoute() {
  const { reportId } = Route.useParams();
  return useWide() ? <ReportsScreen reportId={reportId} /> : <ReportScreen reportId={reportId} />;
}

/** One report as its Bot wrote it, formatted, with reading it aloud in that Bot's voice. */
function ReportScreen({ reportId }: { reportId: string }) {
  const { t } = useTranslation();
  useReportsLive();
  const words = useReportWords();
  const { report, missing } = useReport(reportId);
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const view = report.data;
  const bot = bots.data?.find((each) => each.id === view?.botId);

  return (
    <Page
      title={view?.title ?? t("company.reports.title")}
      intro={view ? words.byline(view) : undefined}
      back={{ to: "/company/reports" }}
    >
      {report.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={4} />
      ) : missing ? (
        <EmptyState role="alert">{t("company.reports.notFound")}</EmptyState>
      ) : report.isError || !view ? (
        <LoadError
          message={t("company.reports.loadError")}
          retry={t("common.retry")}
          onRetry={() => void report.refetch()}
        />
      ) : (
        <article id="report-body" aria-label={view.title} className="card px-4 pt-4 pb-5">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <ReportAuthor botId={view.botId} bot={bot} name={words.botName(view.botId)} size={40} />
            <div className="flex items-center gap-1">
              <SaveAs look="icon" source={{ name: view.title, text: view.body }} />
              {bot ? (
                <ReadAloudButton
                  look="main"
                  botId={bot.id}
                  name={words.botName(view.botId)}
                  id={`report-${view.id}`}
                  text={view.body}
                />
              ) : null}
            </div>
          </div>
          <div className="mt-3 pt-3.5 text-body break-words hairline-t">
            <Markdown text={view.body} />
            {view.cardId ? (
              <div className="mt-4">
                <CompanyCardLink cardId={view.cardId} />
              </div>
            ) : null}
          </div>
        </article>
      )}
    </Page>
  );
}

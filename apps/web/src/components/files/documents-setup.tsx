import type { DocumentsState } from "@novogent/api/schemas/documents";
import { fileSize } from "@novogent/core";
import { useDocuments, useReadiness, useSetUpDocuments } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { CircleCheck, TriangleAlert } from "lucide-react";

import { Sheet } from "@/components/bot-page/sheet";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

type Running = Extract<DocumentsState["setup"], { state: "running" }>;

function SetupProgress({ setup }: { setup: Running }) {
  const { t } = useTranslation();
  const step = t(`files.documents.step.${setup.step}`);
  return (
    <div data-documents-setup={setup.step} className="rounded-xl bg-fill-1 px-4 py-3.5">
      <p aria-live="polite" className="text-subhead font-medium">
        {step}
      </p>
      <div
        role="progressbar"
        aria-label={t("files.documents.progress")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={setup.done === null ? undefined : Math.round(setup.done * 100)}
        aria-valuetext={step}
        className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-fill-2"
      >
        <div
          className="h-full origin-left rounded-full bg-accent transition-transform duration-500 ease-out rtl:origin-right"
          style={{ transform: `scaleX(${setup.done ?? 0.03})` }}
        />
      </div>
      <p className="mt-2.5 text-footnote text-ink-2">{t("files.documents.goesOn")}</p>
    </div>
  );
}

/** The way to the main Bot where Novogent has no program to bring to this server. */
function AskMainBot() {
  const { t } = useTranslation();
  const { main, mainName } = useReadiness();
  return (
    <Notice
      action={
        main ? (
          <Link
            to="/bots/$botId"
            params={{ botId: main.id }}
            search={{ text: t("files.documents.draft") }}
            data-action="ask-main-bot"
            className={buttonVariants({ size: "sm" })}
          >
            {t("files.documents.ask", { main: main.name })}
          </Link>
        ) : null
      }
    >
      {t("files.documents.byBot", { main: mainName })}
    </Notice>
  );
}

function SetupBody({ state }: { state: DocumentsState }) {
  const { t, i18n } = useTranslation();
  const start = useSetUpDocuments();
  const { word, drawing, setup, download } = state;
  if (setup.state === "running") return <SetupProgress setup={setup} />;
  const failed = setup.state === "failed";
  if (word && drawing && !failed)
    return (
      <Notice icon={<CircleCheck />} data-documents-setup="ready">
        {t("files.documents.ready")}
      </Notice>
    );
  const brings = !drawing && download !== null;
  return (
    <div className="flex flex-col gap-4">
      {failed ? (
        <Notice tone="danger" icon={<TriangleAlert />}>
          {t(`files.documents.problem.${setup.problem}`)}
        </Notice>
      ) : null}
      {brings || !word || failed ? (
        <>
          <p className="text-subhead text-pretty">
            {brings
              ? t("files.documents.size", { size: fileSize(download, i18n.language) })
              : t("files.documents.small")}
          </p>
          <Button
            variant="primary"
            data-action="start-documents"
            busy={start.isPending}
            onClick={() => start.mutate()}
            className="self-start"
          >
            {t(failed ? "files.documents.again" : "files.documents.start")}
          </Button>
        </>
      ) : null}
      {!drawing && download === null ? <AskMainBot /> : null}
    </div>
  );
}

/** What an owner sets up once for slides, Word and PDF files, and how far it is. */
export function DocumentsSetup({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const documents = useDocuments(open);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("files.documents.title")}
      description={t("files.documents.intro")}
    >
      {documents.data ? (
        <SetupBody state={documents.data} />
      ) : documents.isError ? (
        <LoadError
          message={t("errors.unknown")}
          retry={t("common.retry")}
          onRetry={() => void documents.refetch()}
        />
      ) : (
        <ListSkeleton label={t("common.loading")} rows={2} />
      )}
    </Sheet>
  );
}
